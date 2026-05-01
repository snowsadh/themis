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


class Speech(BaseModel):
    text: str = Field(min_length=1, max_length=6000)
    speaker: Literal["judge", "counsel"] = "judge"
    character: Literal["phoenix", "maya"] | None = None
    delivery: Literal["calm", "confident", "concerned", "firm"] | None = None


@router.post("/speak")
async def speak(speech: Speech):
    text = speech.text.strip()
    if not text:
        raise HTTPException(422, "There is no text to read aloud.")
    model = os.getenv("FISH_TTS_MODEL") or "s3-pro"
    if speech.speaker == "counsel" and speech.delivery and model.startswith(("s3", "s2")):
        text = f"[{speech.delivery}] {text}"
    payload = {"text": text, "format": "mp3"}
    if speech.character:
        payload["reference_id"] = SOLO_VOICES[speech.character][speech.speaker]
    else:
        default = WARM_MATURE_MALE if speech.speaker == "judge" else SARAH
        payload["reference_id"] = os.getenv(f"FISH_{speech.speaker.upper()}_VOICE_ID") or default
    result = await fish_request("tts", model, json=payload)
    if not result.content or not result.headers.get("content-type", "").startswith("audio/"):
        raise HTTPException(502, "Fish Audio returned unreadable audio.")
    return Response(result.content, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
