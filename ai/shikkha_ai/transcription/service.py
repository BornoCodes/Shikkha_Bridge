import asyncio
import base64
import math
import os
from pathlib import Path
import tempfile
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException

from ..models import StudyInput


async def _extract_and_transcribe_file(
    source: Path,
    start: int = 0,
    end: int | None = None,
) -> str:
    openai_key = os.getenv("OPENAI_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")
    if not openai_key and not gemini_key:
        raise HTTPException(
            503,
            "Configure OPENAI_API_KEY or GEMINI_API_KEY to automatically transcribe uploaded videos.",
        )

    audio = source.parent / "audio.mp3"
    probe = await asyncio.create_subprocess_exec(
        "ffprobe",
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        str(source),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        output, _ = await asyncio.wait_for(probe.communicate(), 8)
        duration = float(output.strip())
    except (asyncio.TimeoutError, asyncio.CancelledError):
        probe.kill()
        await probe.wait()
        raise HTTPException(422, "Video inspection timed out.")
    except ValueError:
        raise HTTPException(422, "The video duration could not be determined.")
    if not math.isfinite(duration) or duration <= 0:
        raise HTTPException(422, "The source duration could not be determined.")

    stop = min(duration, end) if end is not None else duration
    clip_duration = stop - start
    if clip_duration <= 0:
        raise HTTPException(
            422, "The source file does not cover this lesson segment’s time range."
        )
    if clip_duration > 1800:
        raise HTTPException(422, "Use video segments no longer than 30 minutes.")

    process = await asyncio.create_subprocess_exec(
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-ss",
        str(start),
        "-i",
        str(source),
        "-map",
        "0:a:0",
        "-vn",
        "-t",
        str(clip_duration),
        "-ac",
        "1",
        "-b:a",
        "48k",
        str(audio),
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        await asyncio.wait_for(process.wait(), 40)
    except (asyncio.TimeoutError, asyncio.CancelledError):
        process.kill()
        await process.wait()
        raise HTTPException(422, "Video audio extraction timed out.")
    if process.returncode or not audio.exists():
        raise HTTPException(
            422, "Audio track could not be extracted from this video."
        )

    async with httpx.AsyncClient(timeout=75) as http:
        if openai_key:
            with audio.open("rb") as content:
                response = await http.post(
                    os.getenv(
                        "OPENAI_TRANSCRIPTION_URL",
                        "https://api.openai.com/v1/audio/transcriptions",
                    ),
                    headers={"Authorization": f"Bearer {openai_key}"},
                    files={"file": ("audio.mp3", content, "audio/mpeg")},
                    data={
                        "model": "whisper-1",
                        "response_format": "verbose_json",
                        "timestamp_granularities[]": "segment",
                    },
                )
                response.raise_for_status()
                result = response.json()
                chunks = result.get("segments") or []
                text = (
                    "\n".join(
                        f"[{start + int(part['start'])}s] {part['text'].strip()}"
                        for part in chunks
                    )
                    or result["text"]
                )
                if not text.strip():
                    raise HTTPException(422, "No speech was detected in this video.")
                return text.strip()

        # Fallback: Gemini multimodal audio transcription when GEMINI_API_KEY is configured.
        audio_b64 = base64.b64encode(audio.read_bytes()).decode("ascii")
        model = os.getenv("GEMINI_STUDY_MODEL", "gemini-2.5-flash")
        origin = os.getenv(
            "GEMINI_API_ORIGIN", "https://generativelanguage.googleapis.com"
        ).rstrip("/")
        response = await http.post(
            f"{origin}/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": gemini_key or ""},
            json={
                "contents": [
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": (
                                    "Transcribe this recorded educational session accurately into clean text. "
                                    "Include short timestamps like [0s], [15s], [30s] at the start of each spoken paragraph. "
                                    "Return only the transcript text with no commentary."
                                )
                            },
                            {
                                "inlineData": {
                                    "mimeType": "audio/mpeg",
                                    "data": audio_b64,
                                }
                            },
                        ],
                    }
                ],
                "generationConfig": {"temperature": 0.1},
            },
        )
        response.raise_for_status()
        candidates = response.json().get("candidates") or []
        parts = candidates[0]["content"]["parts"] if candidates else []
        text = "".join(
            part.get("text", "") for part in parts if not part.get("thought")
        ).strip()
        if not text:
            raise HTTPException(422, "No speech was detected in this video.")
        return text


async def transcribe_bytes(
    raw: bytes,
    filename: str = "session.mp4",
    start: int = 0,
    end: int | None = None,
) -> str:
    if not raw:
        raise HTTPException(422, "Uploaded media file is empty.")
    if len(raw) > 105_000_000:
        raise HTTPException(413, "Uploaded media file exceeds 100 MB.")
    ext = Path(filename).suffix.lower()
    if ext not in {".mp4", ".webm", ".mov", ".m4v", ".mkv", ".mp3", ".wav", ".m4a"}:
        ext = ".mp4"
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / ("upload" + ext)
        source.write_bytes(raw)
        return await _extract_and_transcribe_file(source, start=start, end=end)


async def transcript_for(data: StudyInput) -> str:
    if data.transcript.strip():
        return data.transcript.strip()
    if not os.getenv("OPENAI_API_KEY") and not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(
            503, "Connect an OpenAI API key to generate transcripts."
        )
    try:
        video = urlparse(data.video)
        port = video.port
    except ValueError:
        raise HTTPException(422, "Invalid source media URL.")
    allowed = {
        host.strip().lower() for host in os.getenv("VIDEO_HOSTS", "").split(",")
    }
    if (
        video.scheme != "https"
        or not video.hostname
        or video.hostname not in allowed
        or video.username
        or video.password
        or port not in (None, 443)
    ):
        raise HTTPException(
            422, "Use an audio or video file hosted on an approved media domain."
        )
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "video"
        async with httpx.AsyncClient(timeout=45, follow_redirects=False) as http:
            async with http.stream("GET", data.video) as response:
                content_type = (
                    response.headers.get("content-type", "")
                    .split(";", 1)[0]
                    .strip()
                    .lower()
                )
                if not response.is_success or not (
                    content_type.startswith(("video/", "audio/"))
                    or content_type == "application/octet-stream"
                ):
                    raise HTTPException(
                        422,
                        "The source URL must return a direct audio or video file.",
                    )
                size = 0
                with source.open("wb") as destination:
                    async for chunk in response.aiter_bytes():
                        size += len(chunk)
                        if size > 100_000_000:
                            raise HTTPException(
                                413, "The source file exceeds 100 MB."
                            )
                        destination.write(chunk)
        return await _extract_and_transcribe_file(
            source, start=data.start, end=data.end
        )
