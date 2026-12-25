import asyncio

import httpx
from fastapi import APIRouter, HTTPException, Query, Request

from ..models import StudyInput
from .service import transcribe_bytes, transcript_for

router = APIRouter()


@router.post("/transcribe")
async def transcribe(data: StudyInput):
    try:
        return {"text": await asyncio.wait_for(transcript_for(data), 85)}
    except (asyncio.TimeoutError, httpx.HTTPError):
        raise HTTPException(
            502, "The media or speech provider did not respond successfully."
        )


@router.post("/transcribe-upload")
async def transcribe_upload(
    request: Request,
    filename: str = Query(default="session.mp4"),
    start: int = Query(default=0, ge=0),
    end: int | None = Query(default=None, gt=0),
):
    raw = await request.body()
    try:
        text = await asyncio.wait_for(
            transcribe_bytes(raw, filename=filename, start=start, end=end), 100
        )
        return {"text": text}
    except (asyncio.TimeoutError, httpx.HTTPError):
        raise HTTPException(
            502, "The speech transcription provider did not respond in time."
        )
