from fastapi import APIRouter

from ..models import StudyInput
from .service import build_assignment, build_exam

router = APIRouter()


@router.post("/assignment")
async def assignment(data: StudyInput):
    return await build_assignment(data)


@router.post("/exam")
async def exam(data: StudyInput):
    return await build_exam(data)
