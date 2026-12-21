import json
import re
import os

from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import StudyInput
from ..providers.study_model import generate
from ..transcription.service import transcript_for
from ..study_materials.transcript_outline import outline


async def build_assignment(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = TypeAdapter(list[str]).validate_python(await generate(
            "Write exactly two assignments based on the lesson transcript. The first "
            "should apply or connect specific concepts from the lesson. The second should "
            "be a focused short-answer question. Ignore greetings and filler. If the excerpt "
            "only introduces the topic, ask about its aims without assuming it taught definitions.",
            text,
        ))
        if len(result) != 2:
            raise HTTPException(502, "The study model returned an invalid assignment.")
        return result
    points = outline(text, data.title)
    if not points:
        raise HTTPException(422, "The transcript does not contain enough lesson content for an assignment.")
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
