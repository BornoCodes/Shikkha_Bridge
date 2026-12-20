import json
import re
import os

from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import StudyInput
from ..providers.study_model import generate
from ..transcription.service import transcript_for
from ..study_materials.service import extract_notes


async def build_assignment(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = TypeAdapter(list[str]).validate_python(await generate(
            "Write exactly two assignment prompts based on the combined segment notes. The first is a broad synthesis question. The second is a short-answer question.", text,
        ))
        if len(result) != 2:
            raise HTTPException(502, "The study model returned an invalid assignment.")
        return result
    facts = extract_notes(text)
    return [f"Broad question: Explain how the ideas in these two notes connect: {facts[0]} {facts[-1]}",
            f"Short question: Restate this idea and give one example: {facts[0]}"]


async def build_exam(data: StudyInput):
    syllabus = data.transcript.strip()
    if not syllabus:
        raise HTTPException(422, "Enter a syllabus.")
    if os.getenv("OPENAI_API_KEY"):
        source = json.dumps({"syllabus": syllabus, "minutes": data.minutes, "previous_performance": data.performance})
        return TypeAdapter(list[str]).validate_python(await generate(
            "Create a simulated exam fitting the allotted time. Start with a brief readiness estimate using only available quiz evidence, then list scorable questions prioritizing lower-performing topics.", source,
        ))
    topics = [item.strip() for item in re.split(r"[,;\n]+", syllabus) if item.strip()]
    scores = {str(item.get("topic", "")).lower(): item["score"] for item in data.performance if isinstance(item.get("score"), (float, int))}
    topics.sort(key=lambda item: scores.get(item.lower(), 4))
    avg = round(sum(scores.values()) * 25 / len(scores)) if scores else None
    header = f"Time available: {data.minutes} minutes. " + (f"Quiz-based readiness: {avg}%." if avg is not None else "Readiness requires previous quizzes.")
    return [header, *(f"Explain {topic} using a worked example and justify your reasoning." for topic in topics[:max(1, data.minutes // 5)])]
