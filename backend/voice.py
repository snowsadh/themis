"""Server-side Fish Audio adapter for recorded arguments and spoken rulings."""

import os
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

router = APIRouter(prefix="/voice")
MAX_RECORDING_BYTES = 6 * 1024 * 1024
RECORDING_FORMATS = {"audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg"}


# Fish catalog voices. Each solo hearing keeps the same two speakers throughout.
ETHAN = "536d3a5e000945adb7038665781a4aca"
SARAH = "933563129e564b19a115bedd57b7406a"
WARM_GRANDMOTHER = "47e0fe010fc1468fa2b389a3dc1db037"
WARM_MATURE_MALE = "48c00551da8d482289de1579ea739096"
SOLO_VOICES = {
    "phoenix": {"counsel": ETHAN, "judge": WARM_GRANDMOTHER},
    "maya": {"counsel": SARAH, "judge": WARM_MATURE_MALE},
}


def voice_configured():
    return bool(os.getenv("FISH_API_KEY"))


async def fish_request(path, model, **payload):
    key = os.getenv("FISH_API_KEY")
    if not key:
        raise HTTPException(503, "Fish Audio is not configured. Set FISH_API_KEY on the backend.")
    try:
        async with httpx.AsyncClient(timeout=50) as client:
            result = await client.post(
                f"https://api.fish.audio/v1/{path}",
                headers={"Authorization": f"Bearer {key}", "model": model},
                **payload,
            )
            result.raise_for_status()
            return result
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Fish Audio could not respond. Check its connection and try again.") from exc


@router.post("/transcribe")
async def transcribe(request: Request):
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip()
    extension = RECORDING_FORMATS.get(content_type)
    if not extension:
        raise HTTPException(415, "Record using WebM, MP4 or Ogg audio.")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > MAX_RECORDING_BYTES:
            raise HTTPException(413, "This recording is too large. Record a shorter clip.")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(422, "The recording is empty. Try speaking again.")
    result = await fish_request(
        "asr",
        "transcribe-2-pro",
        files={"audio": (f"argument.{extension}", bytes(audio), content_type)},
        data={"diarize": "false", "tag_audio_events": "false", "verbatim": "false"},
    )
    try:
        text = result.json()["text"].strip()
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "Fish Audio returned an unreadable transcript.") from exc
    if not text:
        raise HTTPException(422, "No speech was detected. Try recording again.")
    return {"text": text}
