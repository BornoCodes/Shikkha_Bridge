import asyncio
import math
import os
from pathlib import Path
import tempfile
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException

from ..models import StudyInput


async def transcript_for(data: StudyInput) -> str:
    if data.transcript.strip():
        return data.transcript.strip()
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise HTTPException(503, "Connect an OpenAI API key to generate transcripts.")
    try:
        video = urlparse(data.video)
        port = video.port
    except ValueError:
        raise HTTPException(422, "Invalid source media URL.")
    allowed = {host.strip().lower() for host in os.getenv("VIDEO_HOSTS", "").split(",")}
    if (video.scheme != "https" or not video.hostname
            or video.hostname not in allowed or video.username or video.password
            or port not in (None, 443)):
        raise HTTPException(422, "Use an audio or video file hosted on an approved media domain.")
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "video"
        audio = Path(directory) / "audio.mp3"
        async with httpx.AsyncClient(timeout=45, follow_redirects=False) as http:
            async with http.stream("GET", data.video) as response:
                content_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
                if not response.is_success or not (content_type.startswith(("video/", "audio/")) or content_type == "application/octet-stream"):
                    raise HTTPException(422, "The source URL must return a direct audio or video file.")
                size = 0
                with source.open("wb") as destination:
                    async for chunk in response.aiter_bytes():
                        size += len(chunk)
                        if size > 100_000_000:
                            raise HTTPException(413, "The source file exceeds 100 MB.")
                        destination.write(chunk)
            probe = await asyncio.create_subprocess_exec(
                "ffprobe", "-v", "error", "-protocol_whitelist", "file",
                "-show_entries", "format=duration", "-of", "csv=p=0", str(source),
                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                output, _ = await asyncio.wait_for(probe.communicate(), 5)
                duration = float(output.strip())
            except (asyncio.TimeoutError, asyncio.CancelledError):
                probe.kill()
                await probe.wait()
                raise HTTPException(422, "Video inspection timed out.")
            except ValueError:
                raise HTTPException(422, "The video duration could not be determined.")
            if not math.isfinite(duration) or duration <= 0:
                raise HTTPException(422, "The source duration could not be determined.")
            stop = min(duration, data.end) if data.end is not None else duration
            clip_duration = stop - data.start
            if clip_duration <= 0:
                raise HTTPException(422, "The source file does not cover this lesson segment’s time range.")
            if clip_duration > 1200:
                raise HTTPException(422, "Use segments no longer than 20 minutes.")
            process = await asyncio.create_subprocess_exec(
                "ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file",
                "-ss", str(data.start), "-i", str(source), "-map", "0:a:0",
                "-vn", "-t", str(clip_duration), "-ac", "1", "-b:a", "48k", str(audio),
                stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                await asyncio.wait_for(process.wait(), 25)
            except (asyncio.TimeoutError, asyncio.CancelledError):
                process.kill()
                await process.wait()
                raise HTTPException(422, "Video conversion timed out.")
            if process.returncode or not audio.exists():
                raise HTTPException(422, "Audio could not be extracted.")
            with audio.open("rb") as content:
                response = await http.post(
                    os.getenv("OPENAI_TRANSCRIPTION_URL", "https://api.openai.com/v1/audio/transcriptions"),
                    headers={"Authorization": f"Bearer {key}"},
                    files={"file": ("audio.mp3", content, "audio/mpeg")},
                    data={"model": "whisper-1", "response_format": "verbose_json", "timestamp_granularities[]": "segment"},
                )
                response.raise_for_status()
                result = response.json()
                chunks = result.get("segments") or []
                text = "\n".join(f"[{data.start + int(part['start'])}s] {part['text'].strip()}" for part in chunks) or result["text"]
                if not text.strip():
                    raise HTTPException(422, "No speech was detected in this segment.")
                return text.strip()
