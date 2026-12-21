from fastapi import APIRouter

from ..models import StudyInput
from .service import build_assignment, build_exam
from .weak_topics import WeakTopicInput, explain_topics

router = APIRouter()


@router.post("/assignment")
async def assignment(data: StudyInput):
    return await build_assignment(data)


@router.post("/exam")
async def exam(data: StudyInput):
    return await build_exam(data)


@router.post("/weak-topics")
async def weak_topic_guidance(data: WeakTopicInput):
    return await explain_topics(data)
