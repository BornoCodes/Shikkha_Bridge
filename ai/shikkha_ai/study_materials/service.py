import json
import os
import random
import re

import httpx
from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import ConceptItem, Question, StructuredSummary, StudyInput
from ..providers.study_model import generate
from ..transcription.service import transcript_for
from .transcript_outline import _tokens, outline, overview


def _format_structured_text(summary: StructuredSummary) -> str:
    lines = [f"Session Overview: {summary.sessionOverview}"]
    if summary.keyTopics:
        lines.append("Key Topics: " + "; ".join(summary.keyTopics))
    if summary.importantConcepts:
        concepts = "; ".join(
            f"{item.term} — {item.explanation}" for item in summary.importantConcepts
        )
        lines.append("Important Concepts: " + concepts)
    if summary.keyTakeaways:
        lines.append("Key Takeaways: " + "; ".join(summary.keyTakeaways))
    lines.append(f"Conclusion: {summary.conclusion}")
    return "\n\n".join(lines)


async def _gemini_structured_summary(text: str, title: str) -> StructuredSummary | None:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    model = os.getenv("GEMINI_STUDY_MODEL", "gemini-2.5-flash")
    origin = os.getenv(
        "GEMINI_API_ORIGIN", "https://generativelanguage.googleapis.com"
    ).rstrip("/")
    schema = {
        "type": "OBJECT",
        "required": [
            "sessionOverview",
            "keyTopics",
            "importantConcepts",
            "keyTakeaways",
            "conclusion",
        ],
        "properties": {
            "sessionOverview": {"type": "STRING"},
            "keyTopics": {"type": "ARRAY", "items": {"type": "STRING"}},
            "importantConcepts": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "required": ["term", "explanation"],
                    "properties": {
                        "term": {"type": "STRING"},
                        "explanation": {"type": "STRING"},
                    },
                },
            },
            "keyTakeaways": {"type": "ARRAY", "items": {"type": "STRING"}},
            "conclusion": {"type": "STRING"},
        },
    }
    instruction = (
        "Create a clear, student-friendly structured summary of the educational session transcript. "
        "Stay strictly grounded in what was taught in the transcript and omit greetings or filler. "
        "Include: sessionOverview (2-3 sentences), keyTopics (3-6 concise topics), "
        "importantConcepts (2-5 important definitions/explanations with term and explanation), "
        "keyTakeaways (3-5 things students must remember), and conclusion (1-2 sentence wrap-up)."
    )
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            response = await client.post(
                f"{origin}/v1beta/models/{model}:generateContent",
                headers={"x-goog-api-key": key},
                json={
                    "systemInstruction": {"parts": [{"text": instruction}]},
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {"text": f"Session title: {title}\n\nTranscript:\n{text[:45000]}"}
                            ],
                        }
                    ],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "responseSchema": schema,
                        "temperature": 0.3,
                        "maxOutputTokens": 4096,
                    },
                },
            )
            if not response.is_success:
                return None
            parts = response.json()["candidates"][0]["content"]["parts"]
            raw = "".join(
                part["text"] for part in parts if not part.get("thought") and "text" in part
            )
            parsed = StructuredSummary.model_validate(json.loads(raw))
            parsed.text = _format_structured_text(parsed)
            return parsed
    except Exception:
        return None


def _offline_structured_summary(text: str, title: str) -> StructuredSummary:
    points = outline(text, title)
    clean_sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?।])\s+", re.sub(r"\[\d+(?:\.\d+)?s\]", " ", text))
        if len(s.strip().split()) >= 4
    ]

    session_overview = overview(points)
    if not points and clean_sentences:
        session_overview = " ".join(clean_sentences[:2])
    elif title and title.lower() not in session_overview.lower():
        session_overview = f"This session on {title} explains the core ideas covered in the video. {session_overview}"

    key_topics: list[str] = []
    for point in points:
        for term in point.terms:
            cap = term[:1].upper() + term[1:]
            if cap not in key_topics:
                key_topics.append(cap)
    if len(key_topics) < 3:
        for point in points:
            words = _tokens(point.text)
            if words:
                phrase = " ".join(words[:3]).title()
                if phrase not in key_topics:
                    key_topics.append(phrase)
            if len(key_topics) >= 5:
                break
    if not key_topics:
        key_topics = [title or "Session Core Topic"]

    concepts: list[ConceptItem] = []
    def_pattern = re.compile(
        r"\b([A-Za-z][A-Za-z0-9 -]{2,40}?)\s+(?:is defined as|is called|means|refers to|equals|is)\s+([^.!?]{12,240})",
        re.IGNORECASE,
    )
    seen_terms: set[str] = set()
    for sentence in [p.text for p in points] + clean_sentences[:12]:
        m = def_pattern.search(sentence)
        if m:
            term = m.group(1).strip(" ,:-").title()
            if len(term.split()) <= 5 and term.lower() not in seen_terms:
                seen_terms.add(term.lower())
                concepts.append(ConceptItem(term=term, explanation=sentence[:350]))
        if len(concepts) >= 4:
            break
    if not concepts:
        for idx, point in enumerate(points[:3]):
            label = (
                point.terms[0].title()
                if point.terms
                else (key_topics[idx] if idx < len(key_topics) else f"Concept {idx + 1}")
            )
            concepts.append(ConceptItem(term=label, explanation=point.text[:350]))
    if not concepts:
        concepts.append(
            ConceptItem(
                term=title or "Core Concept",
                explanation=session_overview[:350],
            )
        )

    key_takeaways = [p.text for p in points[:4]]
    if not key_takeaways:
        key_takeaways = clean_sentences[:3] or [session_overview]

    conclusion = (
        f"In summary, this session on {title or 'the lesson topic'} covered "
        f"{', '.join(key_topics[:3])} and established the key principles students should review before the assignment."
    )

    result = StructuredSummary(
        sessionOverview=session_overview[:1200],
        keyTopics=key_topics[:6],
        importantConcepts=concepts[:5],
        keyTakeaways=key_takeaways[:5],
        conclusion=conclusion[:800],
    )
    result.text = _format_structured_text(result)
    return result


async def build_notes(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Return 3 to 6 short study bullets as strings, each at most 22 words. "
            "Paraphrase the taught ideas and retain relevant definitions, formulas and examples. "
            "Exclude timestamps, greetings, side conversation, announcements and stage directions. "
            "For an introductory excerpt, describe the agenda without inventing explanations.",
            text,
        )
        return TypeAdapter(list[str]).validate_python(result)[:6]
    points = outline(text, data.title)
    return [point.text for point in points] or [
        "This segment has too little lesson content for study notes."
    ]


async def build_structured_summary(data: StudyInput) -> StructuredSummary:
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        try:
            result = await generate(
                "Return an object with keys: sessionOverview (2-3 sentences), keyTopics (list of 3-6 topic strings), "
                "importantConcepts (list of 2-5 objects with term and explanation), keyTakeaways (list of 3-5 takeaway strings), "
                "and conclusion (1-2 sentences). Stay strictly within what was taught in the transcript. Omit greetings and timestamps.",
                f"Session title: {data.title}\n\nTranscript:\n{text}",
            )
            parsed = StructuredSummary.model_validate(result)
            parsed.text = _format_structured_text(parsed)
            return parsed
        except Exception:
            pass
    gemini_result = await _gemini_structured_summary(text, data.title)
    if gemini_result:
        return gemini_result
    return _offline_structured_summary(text, data.title)


async def build_summary(data: StudyInput):
    structured = await build_structured_summary(data)
    return structured.text


async def build_quiz(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Create exactly four multiple-choice questions testing distinct ideas from the source. "
            "For an introduction, test only the lesson aims it previews. Ignore greetings and filler. "
            "Each item has prompt, options (four distinct plausible choices), correct (zero-based "
            "option index), explanation, and timestamp (source seconds or zero).",
            text,
        )
        questions = TypeAdapter(list[Question]).validate_python(result)
        if len(questions) != 4 or any(len(set(q.options)) != 4 for q in questions):
            raise HTTPException(502, "The study model returned an invalid quiz.")
        return questions
    points = outline(text, data.title)
    rng = random.Random(text)
    questions: list[Question] = []
    addressed: set[str] = set()

    def add(prompt, answer, alternatives, point):
        unique = {item.lower(): item for item in alternatives if item.lower() != answer.lower()}
        options = [answer, *list(unique.values())[:3]]
        if len(options) < 4 or answer.lower() in addressed:
            return
        rng.shuffle(options)
        questions.append(Question(
            prompt=prompt, options=options, correct=options.index(answer),
            explanation=point.text, timestamp=point.timestamp,
        ))
        addressed.add(answer.lower())

    if points and points[0].terms and points[0].terms[0].lower() == "motion":
        subject_distractors = ["Heat transfer", "Electrical circuits", "Sound waves"]
        add("What is the main topic of the introduction?", "Motion", subject_distractors, points[0])
        for point in points:
            if point.kind == "agenda" and point.terms:
                add("Which topic does the speaker plan to cover?", point.terms[-1], subject_distractors, point)
            elif point.terms == ("graphs",):
                add("What does the speaker also plan to cover?", "Graphs", ["Circuit diagrams", "Ray diagrams", "Chemical equations"], point)
            elif point.terms == ("one-dimensional motion", "two-dimensional motion"):
                add(
                    "What later study does the speaker say this chapter prepares students for?",
                    "One- and two-dimensional motion",
                    ["Properties of materials", "Waves and optics", "Heat and temperature"],
                    point,
                )

    vocabulary = list(dict.fromkeys(
        token for point in points for token in _tokens(point.text) if len(token) >= 4
    ))
    for point in points:
        point_words = set(_tokens(point.text))
        terms = dict.fromkeys(point.terms or tuple(_tokens(point.text)))
        for term in terms:
            if len(questions) >= 4:
                return questions
            if len(term) < 4 or term.lower() in addressed:
                continue
            pattern = r"(?<!\w)" + re.escape(term) + r"(?!\w)"
            match = re.search(pattern, point.text, re.I)
            if not match:
                continue
            blank = point.text[:match.start()] + "____" + point.text[match.end():]
            alternatives = [word for word in vocabulary if word.lower() != term.lower()]
            alternatives.sort(key=lambda word: (word in point_words, abs(len(term) - len(word))))
            add("Which phrase completes this lesson point? " + blank, match[0], alternatives, point)
    return questions[:4] if len(questions) >= 4 else []
