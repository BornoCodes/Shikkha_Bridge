import json
import os
import random
import re

import httpx
from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import AssignmentQuestion, StudyInput
from ..providers.study_model import generate
from ..study_materials.transcript_outline import _tokens, outline
from ..transcription.service import transcript_for


async def _gemini_structured_assignment(
    transcript: str, summary: str, title: str
) -> list[AssignmentQuestion] | None:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    model = os.getenv("GEMINI_STUDY_MODEL", "gemini-2.5-flash")
    origin = os.getenv(
        "GEMINI_API_ORIGIN", "https://generativelanguage.googleapis.com"
    ).rstrip("/")
    schema = {
        "type": "OBJECT",
        "required": ["questions"],
        "properties": {
            "questions": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "required": ["id", "type", "prompt", "marks", "explanation"],
                    "properties": {
                        "id": {"type": "STRING"},
                        "type": {"type": "STRING"},
                        "prompt": {"type": "STRING"},
                        "marks": {"type": "INTEGER"},
                        "options": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "correctIndex": {"type": "INTEGER"},
                        "expectedAnswer": {"type": "STRING"},
                        "keywords": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "explanation": {"type": "STRING"},
                    },
                },
            }
        },
    }
    instruction = (
        "Generate a 7-question educational assignment strictly based on what was taught in the video transcript and summary. "
        "Include EXACTLY: 2 'mcq' questions (marks: 2, 4 options, correctIndex 0-3), "
        "2 'true_false' questions (marks: 1, options ['True', 'False'], correctIndex 0 or 1), "
        "1 'short_answer' question (marks: 2, expectedAnswer, 3-6 keywords), "
        "1 'conceptual' question (marks: 3, expectedAnswer, 3-6 keywords), and "
        "1 'application' question (marks: 4, expectedAnswer, 3-6 keywords). "
        "Use ids q1..q7 and include a concise explanation for every question."
    )
    try:
        async with httpx.AsyncClient(timeout=55) as client:
            response = await client.post(
                f"{origin}/v1beta/models/{model}:generateContent",
                headers={"x-goog-api-key": key},
                json={
                    "systemInstruction": {"parts": [{"text": instruction}]},
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {
                                    "text": f"Lesson: {title}\n\nSummary:\n{summary[:6000]}\n\nTranscript:\n{transcript[:40000]}"
                                }
                            ],
                        }
                    ],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "responseSchema": schema,
                        "temperature": 0.35,
                        "maxOutputTokens": 8192,
                    },
                },
            )
            if not response.is_success:
                return None
            parts = response.json()["candidates"][0]["content"]["parts"]
            raw = "".join(
                part["text"] for part in parts if not part.get("thought") and "text" in part
            )
            parsed = json.loads(raw).get("questions", [])
            validated = TypeAdapter(list[AssignmentQuestion]).validate_python(parsed)
            return validated if len(validated) >= 5 else None
    except Exception:
        return None


def _offline_structured_assignment(
    text: str, summary: str, title: str
) -> list[AssignmentQuestion]:
    points = outline(text, title)
    clean_sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?।])\s+", re.sub(r"\[\d+(?:\.\d+)?s\]", " ", text))
        if len(s.strip().split()) >= 5
    ]
    fact_pool = [p.text for p in points] + [
        s for s in clean_sentences if s not in [p.text for p in points]
    ]
    if not fact_pool:
        fact_pool = [f"This session introduces the core concepts of {title or 'the lesson'}."]

    vocab = list(
        dict.fromkeys(
            tok for sent in fact_pool for tok in _tokens(sent) if len(tok) >= 4
        )
    )
    rng = random.Random(title + text[:200])

    questions: list[AssignmentQuestion] = []

    # 2 MCQs grounded in transcript facts
    generic_distractors = [
        "It is unrelated to the concepts taught in this session.",
        "The result never changes under different conditions.",
        "This process happens without any relationship to the main topic.",
        "None of the concepts discussed in this lesson apply here.",
    ]
    for idx in range(2):
        fact = fact_pool[idx % len(fact_pool)]
        fact_tokens = [t for t in _tokens(fact) if len(t) >= 4]
        chosen_term = fact_tokens[0] if fact_tokens else None
        if chosen_term and len(vocab) >= 4:
            pattern = r"(?<!\w)" + re.escape(chosen_term) + r"(?!\w)"
            match = re.search(pattern, fact, re.IGNORECASE)
            if match:
                blanked = fact[: match.start()] + "____" + fact[match.end() :]
                alts = [w for w in vocab if w.lower() != chosen_term.lower()][:3]
                opts = [match.group(0), *alts]
                while len(opts) < 4:
                    opts.append(f"Option {len(opts) + 1}")
                rng.shuffle(opts)
                questions.append(
                    AssignmentQuestion(
                        id=f"q{len(questions) + 1}",
                        type="mcq",
                        prompt=f"Based on the recorded session, which term best completes this statement? \"{blanked}\"",
                        marks=2,
                        options=opts,
                        correctIndex=opts.index(match.group(0)),
                        explanation=f"From the lesson: {fact}",
                    )
                )
                continue
        opts = [fact[:140], *generic_distractors[:3]]
        rng.shuffle(opts)
        questions.append(
            AssignmentQuestion(
                id=f"q{len(questions) + 1}",
                type="mcq",
                prompt=f"Which of the following statements accurately reflects what was taught in {title or 'this session'}?",
                marks=2,
                options=opts,
                correctIndex=opts.index(fact[:140]),
                explanation=f"Supported by the session transcript: {fact}",
            )
        )

    # 2 True/False questions (1 True from session, 1 False contradicting session)
    true_fact = fact_pool[min(2, len(fact_pool) - 1)]
    questions.append(
        AssignmentQuestion(
            id=f"q{len(questions) + 1}",
            type="true_false",
            prompt=f"True or False: {true_fact}",
            marks=1,
            options=["True", "False"],
            correctIndex=0,
            explanation=f"True — this point was directly taught in the session: {true_fact}",
        )
    )
    false_basis = fact_pool[min(1, len(fact_pool) - 1)]
    questions.append(
        AssignmentQuestion(
            id=f"q{len(questions) + 1}",
            type="true_false",
            prompt=f"True or False: The session stated that {title or 'this topic'} has no connection to the idea that \"{false_basis[:120]}\".",
            marks=1,
            options=["True", "False"],
            correctIndex=1,
            explanation=f"False — the lesson specifically explained: {false_basis}",
        )
    )

    # 1 Short-Answer Question
    short_fact = fact_pool[0]
    short_kw = list(dict.fromkeys(_tokens(short_fact)))[:5]
    questions.append(
        AssignmentQuestion(
            id=f"q{len(questions) + 1}",
            type="short_answer",
            prompt=f"Short Answer: In 2–3 sentences, summarize the main point explained in {title or 'this session'} regarding {short_kw[0] if short_kw else 'the core topic'}.",
            marks=2,
            expectedAnswer=short_fact,
            keywords=short_kw or ["concept", "lesson"],
            explanation=f"A complete answer should highlight: {short_fact}",
        )
    )

    # 1 Conceptual Question
    concept_fact = fact_pool[min(1, len(fact_pool) - 1)]
    concept_kw = list(dict.fromkeys(_tokens(concept_fact + " " + short_fact)))[:6]
    questions.append(
        AssignmentQuestion(
            id=f"q{len(questions) + 1}",
            type="conceptual",
            prompt=f"Conceptual Question: Explain why the key concepts discussed in {title or 'this session'} work together, referring to at least two ideas from the lecture.",
            marks=3,
            expectedAnswer=f"{short_fact} {concept_fact}".strip(),
            keywords=concept_kw or ["explain", "concept"],
            explanation=f"Key conceptual link from the video: {short_fact} {concept_fact}",
        )
    )

    # 1 Application-Based Question
    app_fact = fact_pool[min(2, len(fact_pool) - 1)]
    app_kw = list(dict.fromkeys(_tokens(app_fact + " " + title)))[:6]
    questions.append(
        AssignmentQuestion(
            id=f"q{len(questions) + 1}",
            type="application",
            prompt=f"Application Question: Give a real-world or worked example that applies what you learned in {title or 'this session'} and show step-by-step how the principle applies.",
            marks=4,
            expectedAnswer=f"Apply the lesson principle ({app_fact}) to a concrete worked example, stating the steps and outcome clearly.",
            keywords=app_kw or ["example", "apply"],
            explanation=f"Students should demonstrate applying: {app_fact}",
        )
    )

    return questions


async def build_structured_assignment(data: StudyInput) -> list[AssignmentQuestion]:
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        try:
            raw = await generate(
                "Create a 7-question assignment strictly based on the video transcript and summary. "
                "Return a list of 7 question objects in `items`, covering ALL 5 types: "
                "2 'mcq' (marks: 2, 4 options, correctIndex 0-3), "
                "2 'true_false' (marks: 1, options ['True', 'False'], correctIndex 0 or 1), "
                "1 'short_answer' (marks: 2, expectedAnswer, keywords list), "
                "1 'conceptual' (marks: 3, expectedAnswer, keywords list), and "
                "1 'application' (marks: 4, expectedAnswer, keywords list). "
                "Each item must have id ('q1'..'q7'), type, prompt, marks, and explanation.",
                f"Lesson: {data.title}\n\nSummary:\n{data.summary[:6000]}\n\nTranscript:\n{text[:45000]}",
            )
            validated = TypeAdapter(list[AssignmentQuestion]).validate_python(raw)
            if len(validated) >= 5:
                return validated
        except Exception:
            pass
    gemini_result = await _gemini_structured_assignment(text, data.summary, data.title)
    if gemini_result:
        return gemini_result
    return _offline_structured_assignment(text, data.summary, data.title)


async def build_assignment(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = TypeAdapter(list[str]).validate_python(
            await generate(
                "Write exactly two assignments based on the lesson transcript. The first "
                "should apply or connect specific concepts from the lesson. The second should "
                "be a focused short-answer question. Ignore greetings and filler. If the excerpt "
                "only introduces the topic, ask about its aims without assuming it taught definitions.",
                text,
            )
        )
        if len(result) != 2:
            raise HTTPException(502, "The study model returned an invalid assignment.")
        return result
    points = outline(text, data.title)
    if not points:
        raise HTTPException(
            422, "The transcript does not contain enough lesson content for an assignment."
        )
    topics = next((point.terms for point in points if point.kind == "agenda"), ())
    if len(topics) >= 2:
        first, second = topics[:2]
        return [
            f"Make a short study outline for {data.title or 'this lesson'}. Include {first} and {second}, and identify one question you want the full lesson to answer.",
            f"In two sentences, explain what the speaker plans to cover about {second}. Use the introduction as evidence.",
        ]
    first = points[0].text
    if len(points) == 1:
        return [
            f"Put the following lesson point in your own words and give a new example. {first}",
            f"Identify what the speaker says about this lesson point. {first}",
        ]
    return [
        f"Explain how these two lesson points connect, using one example of your own. {first} {points[1].text}",
        f"In two sentences, explain this point using evidence from the lesson. {first}",
    ]


async def build_exam(data: StudyInput):
    syllabus = data.transcript.strip()
    if not syllabus:
        raise HTTPException(422, "Enter a syllabus.")
    if os.getenv("OPENAI_API_KEY"):
        source = json.dumps(
            {
                "syllabus": syllabus,
                "minutes": data.minutes,
                "previous_performance": data.performance,
            }
        )
        return TypeAdapter(list[str]).validate_python(
            await generate(
                "Create a simulated exam fitting the allotted time. Start with a brief readiness estimate using only available quiz evidence, then list scorable questions prioritizing lower-performing topics.",
                source,
            )
        )
    topics = [item.strip() for item in re.split(r"[,;\n]+", syllabus) if item.strip()]
    scores = {
        str(item.get("topic", "")).lower(): item["score"]
        for item in data.performance
        if isinstance(item.get("score"), (float, int))
    }
    topics.sort(key=lambda item: scores.get(item.lower(), 4))
    avg = round(sum(scores.values()) * 25 / len(scores)) if scores else None
    header = f"Time available: {data.minutes} minutes. " + (
        f"Quiz-based readiness: {avg}%."
        if avg is not None
        else "Readiness requires previous quizzes."
    )
    return [
        header,
        *(
            f"Explain {topic} using a worked example and justify your reasoning."
            for topic in topics[: max(1, data.minutes // 5)]
        ),
    ]
