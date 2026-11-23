import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import httpx
import jwt
import pytest
import pytest_asyncio
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.responses import PlainTextResponse

import clerk_auth
from lib.db import client as mongo_client
from routers import profile, tutor
from server import app


pytestmark = pytest.mark.asyncio(loop_scope="module")
db = mongo_client[f"gambit_grove_security_test_{uuid4().hex}"]
ORIGIN = "https://test.gambit-grove.invalid"


@pytest_asyncio.fixture(loop_scope="module")
async def api(monkeypatch):
    monkeypatch.setenv("CLERK_SECRET_KEY", "test-placeholder")
    monkeypatch.setenv("CLERK_AUTHORIZED_ORIGINS", ORIGIN)
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-placeholder")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(clerk_auth, "_jwks_client", lambda _: SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=key.public_key()),
    ))
    monkeypatch.setattr(profile, "db", db)
    monkeypatch.setattr(tutor, "db", db)
    await db.profiles.create_index("user_id", unique=True)
    for collection in (db.profiles, db.games, db.ai_usage, db.tutor_sessions, db.tutor_messages):
        await collection.delete_many({})

    def headers(user_id="player-a", origin=ORIGIN):
        claims = {"sub": user_id, "sid": "test-session", "nbf": 1, "exp": 4_102_444_800}
        if origin is not None:
            claims["azp"] = origin
        return {"Authorization": "Bearer " + jwt.encode(claims, key, algorithm="RS256")}

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver") as client:
        yield client, headers


CHAT = {"session_id": "owned-test", "message": "What is checkmate?"}


async def test_auth_rejects_missing_token_wrong_origin_and_missing_azp(api, monkeypatch):
    client, headers = api
    assert (await client.get("/api/me")).status_code == 401
    assert (await client.get("/api/me", headers=headers(origin="https://other.invalid"))).status_code == 401
    assert (await client.get("/api/me", headers=headers(origin=None))).status_code == 401
    assert (await client.get("/api/me", headers=headers())).status_code == 200
    monkeypatch.delenv("CLERK_AUTHORIZED_ORIGINS")
    assert (await client.get("/api/me", headers=headers())).status_code == 503


async def test_ai_routes_require_authentication(api):
    client, _ = api
    assert (await client.post("/api/tutor/chat", json=CHAT)).status_code == 401
    assert (await client.post("/api/voice/speak", json={"text": "Hello"})).status_code == 401
    assert (await client.post("/api/voice/transcribe", files={"file": ("test.webm", b"bytes", "audio/webm")})).status_code == 401
    assert await db.ai_usage.count_documents({}) == 0


async def test_tutor_session_is_isolated(api, monkeypatch):
    client, headers = api
    seen = []

    async def response(body, key, owner):
        seen.append(owner)
        return PlainTextResponse("Tutor reply")

    monkeypatch.setattr(tutor, "_chat_response", response)
    for _ in range(2):
        assert (await client.post("/api/tutor/chat", headers=headers(), json=CHAT)).status_code == 200
    assert (await client.post("/api/tutor/chat", headers=headers("player-b"), json=CHAT)).status_code == 404
    assert seen == [{"user_id": "player-a", "session_id": CHAT["session_id"]}] * 2


async def test_ai_quota_is_shared_and_atomic(api, monkeypatch):
    client, headers = api
    monkeypatch.setattr(tutor, "now_utc", lambda: datetime(2026, 1, 1, tzinfo=timezone.utc))

    async def response(body, key, owner):
        return PlainTextResponse("Tutor reply")

    monkeypatch.setattr(tutor, "_chat_response", response)
    results = await asyncio.gather(*[
        client.post("/api/tutor/chat", headers=headers(), json=CHAT) for _ in range(14)
    ])
    assert sum(response.status_code == 200 for response in results) == 10
    assert sum(response.status_code == 429 for response in results) == 4
    assert (await client.post("/api/voice/speak", headers=headers(), json={"text": "Hello"})).status_code == 429


async def test_audio_rejects_large_stream_unsupported_type_and_bad_magic(api, monkeypatch):
    client, headers = api
    monkeypatch.setattr(tutor, "MAX_AUDIO_BYTES", 32)
    monkeypatch.setattr(tutor, "MAX_MULTIPART_BYTES", 300)
    path = "/api/voice/transcribe"
    h = headers()
    assert (await client.post(path, headers=h, files={"file": ("file.pdf", b"test", "application/pdf")})).status_code == 415
    assert (await client.post(path, headers=h, files={"file": ("file.webm", b"not webm", "audio/webm")})).status_code == 415
    assert (await client.post(path, headers=h, files={"file": ("file.webm", b"x" * 64, "audio/webm")})).status_code == 413

    async def body():
        yield b"x" * 200
        yield b"x" * 200

    assert (await client.post(
        path, headers={**h, "Content-Type": "multipart/form-data; boundary=test"}, content=body(),
    )).status_code == 413


async def test_progress_requires_evidence_and_rejects_client_awards(api):
    client, headers = api
    h = headers()
    complete = "/api/academy/complete"
    quiz = "/api/academy/quiz-star"
    assert (await client.post(complete, headers=h, json={"item_id": "c1-l1", "xp": 200})).status_code == 422
    assert (await client.post(complete, headers=h, json={"item_id": "chapter-1"})).status_code == 404
    assert (await client.post(complete, headers=h, json={"item_id": "c1-l1"})).status_code == 409
    assert (await client.post(complete, headers=h, json={"item_id": "c2-p1", "move": "d5c7"})).status_code == 403
    assert (await client.post(complete, headers=h, json={"item_id": "c1-p1", "move": "a1a2"})).status_code == 422
    assert (await client.post(quiz, headers=h, json={"quiz_id": "c1-l1:q4"})).status_code == 422
    assert (await client.post("/api/academy/placement", headers=h, json={"score": 100})).status_code == 422
    submitted = await client.post(quiz, headers=h, json={"quiz_id": "c1-l1:q4", "move": "a1a8"})
    assert submitted.json()["correct"] is True
    assert submitted.json()["profile"]["xp"] == 5
    responses = await asyncio.gather(*[
        client.post(complete, headers=h, json={"item_id": "c1-l1"}) for _ in range(4)
    ])
    assert all(response.json()["xp"] == 20 for response in responses)
    assert (await client.post(complete, headers=headers("player-b"), json={"item_id": "c1-l1"})).status_code == 409
    assert (await client.post("/api/games", headers=h, json={"result": "win", "pgn": "client record", "difficulty": 5})).status_code == 200
    player = (await client.get("/api/me", headers=h)).json()
    assert (player["rating"], player["wins"], player["xp"]) == (800, 0, 20)


async def test_wrong_quiz_move_cannot_be_retried_for_a_first_try_star(api):
    client, headers = api
    h = headers()
    route = "/api/academy/quiz-star"
    wrong = await client.post(route, headers=h, json={"quiz_id": "c1-l1:q4", "move": "a1a2"})
    assert wrong.json()["correct"] is False
    correct = await client.post(route, headers=h, json={"quiz_id": "c1-l1:q4", "move": "a1a8"})
    assert correct.json()["correct"] is True
    assert correct.json()["profile"]["quiz_stars"] == []


async def test_cookie_mutations_require_an_authorized_origin(api):
    client, headers = api
    token = headers()["Authorization"].removeprefix("Bearer ")
    cookie = {"Cookie": f"__session={token}"}
    route = "/api/me"
    body = {"display_name": "Test player"}
    assert (await client.put(route, json=body, headers=cookie)).status_code == 403
    assert (await client.put(route, json=body, headers={**cookie, "Origin": "https://other.invalid"})).status_code == 403
    assert (await client.put(route, json=body, headers={**cookie, "Origin": ORIGIN})).status_code == 200


async def test_server_awards_chapter_once_after_all_items(api):
    client, headers = api
    h = headers()
    complete = "/api/academy/complete"
    quiz = "/api/academy/quiz-star"
    for item, move in (("c1-l1", "a1a8"), ("c1-l2", "e1g1")):
        assert (await client.post(quiz, headers=h, json={"quiz_id": f"{item}:q4", "move": move})).json()["correct"]
        assert (await client.post(complete, headers=h, json={"item_id": item})).status_code == 200
    assert (await client.post(complete, headers=h, json={"item_id": "c1-p1", "move": "a1a8"})).status_code == 200
    finish = {"item_id": "c1-p2", "move": "f3f7"}
    for _ in range(2):
        saved = (await client.post(complete, headers=h, json=finish)).json()
        assert saved["xp"] == 110
        assert saved["completed"].count("chapter-1") == 1
    assert (await client.post(complete, headers=h, json={"item_id": "c2-p1", "move": "d5c7"})).status_code == 200
