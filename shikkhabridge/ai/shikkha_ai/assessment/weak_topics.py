import os
from fastapi import HTTPException
from pydantic import BaseModel, Field

from ..providers.study_model import generate


class WeakTopicInput(BaseModel):
    evidence: str = Field(min_length=1, max_length=8000)


async def explain_topics(input: WeakTopicInput):
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(503, "AI guidance is unavailable.")
    try:
        data = await generate(
            "Give a short study suggestion for each topic using the supplied mastery evidence. "
            "Return items as an array of objects with keys index (integer) and tip (string, up to 160 characters). "
            "Do not change scores, invent quiz results, or suggest sources not mentioned in the evidence.",
            input.evidence,
        )
        return data if isinstance(data, list) else []
    except (KeyError, ValueError, TypeError):
        return []
