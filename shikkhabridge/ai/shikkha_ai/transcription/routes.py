import asyncio

import httpx
from fastapi import APIRouter, HTTPException

from ..models import StudyInput
from .service import transcript_for

router = APIRouter()


@router.post("/transcribe")
async def transcribe(data: StudyInput):
    try:
        return {"text": await asyncio.wait_for(transcript_for(data), 85)}
    except (asyncio.TimeoutError, httpx.HTTPError):
        raise HTTPException(502, "The media or speech provider did not respond successfully.")
