import hashlib
import json
import logging
import os
import tempfile
from pathlib import Path
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError
from starlette.datastructures import UploadFile
from clerk_auth import require_user
from fastapi.responses import StreamingResponse

from lib.db import db
from models.schemas import SpeakIn, SpeakOut, TranscribeOut, TutorChatIn, now_utc

router = APIRouter()
logger = logging.getLogger(__name__)

PERSONALITIES = {
    "hikaru_tactician": "You are Grandmaster Magnus, The Tactician: energetic, sharp, decisive. You love forcing lines: checks, captures, threats. Short punchy sentences.",
    "sophia_mentor": "You are Lady Sophia, The Classical Mentor: patient, warm, encouraging. You emphasise principles: center control, development, king safety, pawn structure.",
    "morpheus_oracle": "You are Archon Neon, The Endgame Oracle: analytical, slightly futuristic, precise. You talk about conversion, king activity, opposition, and winning technique.",
}

MODES = {
    "guided": "Coaching mode GUIDED: proactively explain ideas, suggest candidate moves, and walk the student step by step.",
    "balanced": "Coaching mode BALANCED: give helpful nudges and questions first; reveal concrete moves only if asked or after a mistake.",
    "independent": "Coaching mode INDEPENDENT: be brief; never reveal moves unless the student explicitly asks; let them think.",
}

BASE_RULES = (
    "You are a warm, conversational chess teacher inside the Gambit Grove academy, talking to a learner who may be a beginner. "
    "NEVER assume the student understands chess notation. Whenever you mention a move, say which piece moves, from which square, to which square "
    "(e.g. 'move your Knight from b1 to c3'); you may add the short notation in brackets afterwards, like (Nc3). "
    "When recommending or explaining a move, cover: what it does on the board, WHY it is stronger (threats it creates, pieces it defends or develops, "
    "squares it controls, king safety), and what is likely to happen next. Mention a reasonable alternative or the opponent's main threat when relevant. "
    "You receive the position FEN, the PGN and ENGINE FACTS computed by a real chess engine and rules library — they are verified. "
    "Base every concrete claim (moves, attacks, threats, evaluations) on the ENGINE FACTS; never invent moves or captures. Be specific to this exact position. "
    "Pay special attention to recognising winning positions and endgames, and to teaching how to convert them "
    "(trade pieces when ahead, activate the king, push passed pawns, avoid stalemate). "
    "To highlight the board, end your reply with annotation tags on their own, using only squares from the facts: "
    "[[arrow FROM TO]] for a move arrow and [[square SQ]] to highlight a square (max 3 tags). "
    "Keep replies under 140 words unless asked for a full review. Plain sentences, no markdown headings, no tables."
)


def _key() -> str:
    key = os.environ.get("EMERGENT_LLM_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="AI tutor not configured")
    return key


async def _consume_quota(user_id: str) -> None:
    """Atomically count requests across all workers and all three AI endpoints."""
    now = int(now_utc().timestamp())
    limits = ((user_id, 60, 10), (user_id, 86400, 100), ("global", 86400, 1000))
    for subject, seconds, cap in limits:
        bucket = now // seconds
        expires = (bucket + 1) * seconds
        key = json.dumps([subject, seconds, bucket])
        query = {"_id": key, "count": {"$lt": cap}}
        increment = {"$inc": {"count": 1}}
        try:
            await db.ai_usage.update_one(
                query,
                {**increment, "$setOnInsert": {"expires_at": datetime.fromtimestamp(expires, timezone.utc)}},
                upsert=True,
            )
        except DuplicateKeyError:
            # A concurrent insert can win even when the bucket has room.
            result = await db.ai_usage.update_one(query, increment)
            if not result.matched_count:
                raise HTTPException(429, "AI usage limit reached", headers={"Retry-After": str(expires - now)})


async def _own_session(session_id: str, user_id: str) -> dict:
    owner = {"session_id": session_id, "user_id": user_id}
    try:
        await db.tutor_sessions.update_one(
            {"_id": session_id, "user_id": user_id},
            {"$setOnInsert": {"created_at": now_utc()}},
            upsert=True,
        )
    except DuplicateKeyError:
        if not await db.tutor_sessions.find_one({"_id": session_id, "user_id": user_id}):
            raise HTTPException(404, "Tutor session not found")
    return owner


@router.post("/tutor/chat")
async def tutor_chat(body: TutorChatIn, user: dict = Depends(require_user)):
    key = _key()
    await _consume_quota(user["user_id"])
    owner = await _own_session(body.session_id, user["user_id"])
    return await _chat_response(body, key, owner)


async def _chat_response(body: TutorChatIn, key: str, owner: dict):
    history = await db.tutor_messages.find(owner).sort("created_at", -1).limit(10).to_list(10)
    history.reverse()
    transcript = "\n".join(f"{m['role'].upper()}: {m['text']}" for m in history)
    system = f"{BASE_RULES}\n{PERSONALITIES.get(body.personality, PERSONALITIES['sophia_mentor'])}\n{MODES[body.mode]}"
    prompt = (
        (f"Conversation so far:\n{transcript}\n\n" if transcript else "")
        + f"POSITION FEN: {body.fen or 'n/a'}\nPGN: {body.pgn or '(no moves yet)'}\n"
        + f"ENGINE FACTS:\n{body.engine_note or 'n/a'}\n\nSTUDENT: {body.message}"
    )
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

    provider_session = hashlib.sha256(json.dumps(owner, sort_keys=True).encode()).hexdigest()
    chat = LlmChat(api_key=key, session_id=provider_session, system_message=system).with_model("openai", "gpt-5.2")
    await db.tutor_messages.insert_one({**owner, "role": "student", "text": body.message, "created_at": now_utc()})

    async def gen():
        parts: list[str] = []
        try:
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    parts.append(ev.content)
                    yield ev.content
                elif isinstance(ev, StreamDone):
                    break
        except Exception:
            logger.warning("Tutor provider failed")
            msg = "\n[The tutor lost its train of thought — please try again.]"
            parts.append(msg)
            yield msg
        await db.tutor_messages.insert_one({**owner, "role": "tutor", "text": "".join(parts), "created_at": now_utc()})

    return StreamingResponse(gen(), media_type="text/plain; charset=utf-8",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


MAX_AUDIO_BYTES = 5 * 1024 * 1024
MAX_MULTIPART_BYTES = MAX_AUDIO_BYTES + 16 * 1024

AUDIO_TYPES = {
    ".webm": {"audio/webm", "video/webm"},
    ".mp4": {"audio/mp4", "video/mp4"},
    ".wav": {"audio/wav", "audio/x-wav", "audio/wave"},
}


def _valid_audio_header(suffix: str, data: bytes) -> bool:
    if suffix == ".webm":
        return data.startswith(b"\x1a\x45\xdf\xa3")
    if suffix == ".mp4":
        return len(data) >= 12 and data[4:8] == b"ftyp"
    return data.startswith(b"RIFF") and data[8:12] == b"WAVE"


async def _audio_body(request: Request) -> tuple[bytes, str]:
    if request.headers.get("content-type", "").split(";", 1)[0].lower() != "multipart/form-data":
        raise HTTPException(415, "Expected a multipart audio upload")
    # Request.form() would parse the complete upload first. Bound bytes actually
    # received, including multipart headers, even without a Content-Length.
    total = bytearray()
    async for chunk in request.stream():
        if len(total) + len(chunk) > MAX_MULTIPART_BYTES:
            raise HTTPException(413, "Audio request exceeds 5 MiB")
        total.extend(chunk)

    async def receive():
        return {"type": "http.request", "body": bytes(total), "more_body": False}

    bounded = Request(request.scope, receive)
    async with bounded.form(max_files=1, max_fields=0) as form:
        file = form.get("file")
        if not isinstance(file, UploadFile):
            raise HTTPException(400, "Audio file is required")
        suffix = Path(file.filename or "").suffix.lower()
        mime = (file.content_type or "").split(";", 1)[0].lower()
        if mime not in AUDIO_TYPES.get(suffix, set()):
            raise HTTPException(415, "Supported audio formats are WebM, MP4, and WAV")
        data = await file.read(MAX_AUDIO_BYTES + 1)
        if not data:
            raise HTTPException(400, "Empty audio")
        if len(data) > MAX_AUDIO_BYTES:
            raise HTTPException(413, "Audio file exceeds 5 MiB")
        if not _valid_audio_header(suffix, data):
            raise HTTPException(415, "Audio contents do not match the declared format")
    return data, suffix


@router.post("/voice/transcribe", response_model=TranscribeOut)
async def transcribe(request: Request, user: dict = Depends(require_user)):
    key = _key()
    await _consume_quota(user["user_id"])
    data, suffix = await _audio_body(request)
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data)
        path = tmp.name
    try:
        from emergentintegrations.llm.openai.speech_to_text import OpenAISpeechToText

        res = await OpenAISpeechToText(api_key=key).transcribe(file=path, model="whisper-1", response_format="json", language="en")
        text = getattr(res, "text", None) or (res.get("text") if isinstance(res, dict) else str(res))
        return TranscribeOut(text=(text or "").strip())
    except Exception:
        logger.warning("Transcription provider failed")
        raise HTTPException(502, "Transcription failed")
    finally:
        os.unlink(path)


VOICES = {"alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"}


@router.post("/voice/speak", response_model=SpeakOut)
async def speak(body: SpeakIn, user: dict = Depends(require_user)):
    key = _key()
    await _consume_quota(user["user_id"])
    voice = body.voice if body.voice in VOICES else "nova"
    try:
        from emergentintegrations.llm.openai.text_to_speech import OpenAITextToSpeech

        b64 = await OpenAITextToSpeech(api_key=key).generate_speech_base64(text=body.text, model="tts-1", voice=voice)
        return SpeakOut(audio_b64=b64)
    except Exception:
        logger.warning("Speech provider failed")
        raise HTTPException(502, "Speech failed")
