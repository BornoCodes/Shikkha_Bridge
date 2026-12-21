from fastapi import APIRouter

from ..models import StudyInput
from .service import build_notes, build_quiz, build_summary

router = APIRouter()


@router.post("/notes")
async def notes(data: StudyInput):
    return await build_notes(data)


@router.post("/quiz")
async def quiz(data: StudyInput):
    return await build_quiz(data)


@router.post("/summary")
async def summary(data: StudyInput):
    return await build_summary(data)
