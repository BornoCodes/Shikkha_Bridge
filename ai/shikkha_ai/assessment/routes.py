from fastapi import APIRouter

from ..models import StudyInput
from .service import build_assignment, build_exam, build_structured_assignment

router = APIRouter()


@router.post("/assignment")
async def assignment(data: StudyInput):
    return await build_assignment(data)


@router.post("/assignment-structured")
async def assignment_structured(data: StudyInput):
    return await build_structured_assignment(data)


@router.post("/exam")
async def exam(data: StudyInput):
    return await build_exam(data)
