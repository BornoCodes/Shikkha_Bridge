from collections import Counter
import re
import os

from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import StudyInput, Question
from ..providers.study_model import generate
from ..transcription.service import transcript_for


def sentences(text: str):
    return [part.strip() for part in re.split(r"(?<=[.!?।])\s+|\n+", text) if part.strip()]


def extract_notes(text: str):
    lines = sentences(text)
    counts = Counter(word.lower() for word in re.findall(r"[^\W\d_]{4,}", text))
    best = sorted(range(len(lines)), key=lambda i: -sum(counts[word.lower()] for word in re.findall(r"[^\W\d_]{4,}", lines[i])) / max(1, len(lines[i].split())))
    return [lines[i] for i in sorted(best[:6])]


async def build_notes(data: StudyInput):
    text = await transcript_for(data)
    if not os.getenv("OPENAI_API_KEY"):
        return extract_notes(text)
    result = await generate("Summarize the lesson in 3 to 8 concise strings. Preserve important terms, examples, and timestamps when provided.", text)
    return TypeAdapter(list[str]).validate_python(result)[:8]


async def build_quiz(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Create exactly four multiple-choice questions testing distinct ideas from the source. Each item has prompt, options (four distinct choices), correct (zero-based option index), explanation, and timestamp (source seconds or zero).",
            text,
        )
        questions = TypeAdapter(list[Question]).validate_python(result)
        if len(questions) != 4 or any(len(set(q.options)) != 4 for q in questions):
            raise HTTPException(502, "The study model returned an invalid quiz.")
        return questions
    facts = extract_notes(text)
    if not facts:
        raise HTTPException(422, "A transcript is needed.")
    prompts = ["Which statement describes the first main idea?", "Which detail follows?", "Which statement is supported by the segment?", "Which statement belongs in your revision notes?"]
    questions = []
    for i, prompt in enumerate(prompts):
        fact = facts[i % len(facts)]
        options = ["This concept depends only on its name.", "Every example has identical starting conditions.", "The lesson provides no examples or relationships."]
        options.insert(i, fact)
        questions.append(Question(prompt=prompt, options=options, correct=i, explanation=fact, timestamp=0))
    return questions
