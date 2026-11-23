import random
import secrets
from datetime import timedelta
from typing import Optional

import chess
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect

from clerk_auth import require_user
from lib.auth import optional_user
from lib.db import db
from lib.util import fix_dt
from models.schemas import (
    Entrant, Friend, Invite, Room, RoomCreateIn, RoomJoinIn, RoomMoveIn, RoomPlayer, RoomSeat,
    RoomTokenIn, Tournament, now_utc,
)

router = APIRouter()


# ---------- Rooms (share-link multiplayer: websocket push + polling fallback) ----------
_sockets: dict[str, set[WebSocket]] = {}


async def _broadcast(room: Room) -> None:
    payload = room.model_dump(mode="json")
    for ws in list(_sockets.get(room.id, ())):
        try:
            await ws.send_json(payload)
        except Exception:
            _sockets.get(room.id, set()).discard(ws)


@router.websocket("/rooms/{room_id}/ws")
async def room_socket(ws: WebSocket, room_id: str):
    await ws.accept()
    doc = await db.rooms.find_one({"id": room_id})
    if not doc:
        await ws.close(code=4404)
        return
    _sockets.setdefault(room_id, set()).add(ws)
    try:
        await ws.send_json(_public_room(doc).model_dump(mode="json"))
        while True:
            await ws.receive_text()  # keepalive pings from the client
    except WebSocketDisconnect:
        pass
    finally:
        _sockets.get(room_id, set()).discard(ws)


def _public_room(doc: dict) -> Room:
    doc = fix_dt(dict(doc))
    doc.pop("white_token", None)
    doc.pop("black_token", None)
    return Room(**doc)


async def _load_room(room_id: str) -> dict:
    doc = await db.rooms.find_one({"id": room_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Room not found")
    return doc


@router.post("/rooms", response_model=RoomSeat)
async def create_room(body: RoomCreateIn, user: Optional[dict] = Depends(optional_user)):
    color = body.color if body.color != "random" else random.choice(["white", "black"])
    token = secrets.token_urlsafe(16)
    player = RoomPlayer(name=body.name, user_id=user["user_id"] if user else None)
    room = Room(fen=chess.STARTING_FEN, public=body.public, **{color: player})
    doc = room.model_dump()
    doc[f"{color}_token"] = token
    await db.rooms.insert_one(doc)
    return RoomSeat(room=room, token=token, color="w" if color == "white" else "b")


@router.get("/rooms", response_model=list[Room])
async def open_rooms():
    docs = await db.rooms.find({"public": True, "status": "waiting"}).sort("created_at", -1).limit(12).to_list(12)
    return [_public_room(d) for d in docs]


@router.get("/rooms/{room_id}", response_model=Room)
async def get_room(room_id: str):
    return _public_room(await _load_room(room_id))


@router.post("/rooms/{room_id}/join", response_model=RoomSeat)
async def join_room(room_id: str, body: RoomJoinIn, user: Optional[dict] = Depends(optional_user)):
    doc = await _load_room(room_id)
    seat = "black" if doc.get("white") else "white"
    if doc.get("white") and doc.get("black"):
        raise HTTPException(status_code=409, detail="Room is full")
    token = secrets.token_urlsafe(16)
    player = RoomPlayer(name=body.name, user_id=user["user_id"] if user else None).model_dump()
    res = await db.rooms.update_one(
        {"id": room_id, seat: None},
        {"$set": {seat: player, f"{seat}_token": token, "status": "active", "updated_at": now_utc()}},
    )
    if res.modified_count == 0:
        raise HTTPException(status_code=409, detail="Room is full")
    room = _public_room(await _load_room(room_id))
    await _broadcast(room)
    return RoomSeat(room=room, token=token, color="w" if seat == "white" else "b")


def _seat_of(doc: dict, token: str) -> str:
    if token and token == doc.get("white_token"):
        return "w"
    if token and token == doc.get("black_token"):
        return "b"
    raise HTTPException(status_code=403, detail="Not a player in this room")


@router.post("/rooms/{room_id}/move", response_model=Room)
async def room_move(room_id: str, body: RoomMoveIn):
    doc = await _load_room(room_id)
    seat = _seat_of(doc, body.token)
    if doc["status"] != "active":
        raise HTTPException(status_code=409, detail="Game is not active")
    board = chess.Board(doc["fen"])
    if ("w" if board.turn == chess.WHITE else "b") != seat:
        raise HTTPException(status_code=409, detail="Not your turn")
    try:
        move = chess.Move.from_uci(body.uci)
    except ValueError:
        raise HTTPException(status_code=400, detail="Bad move format")
    if move not in board.legal_moves:
        raise HTTPException(status_code=400, detail="Illegal move")
    san = board.san(move)
    board.push(move)
    update: dict = {"fen": board.fen(), "updated_at": now_utc()}
    outcome = board.outcome(claim_draw=True)
    if outcome:
        update["status"] = "finished"
        update["result"] = outcome.result()
        update["result_reason"] = outcome.termination.name.lower()
    res = await db.rooms.update_one({"id": room_id, "fen": doc["fen"]}, {"$set": update, "$push": {"moves": san}})
    if res.modified_count == 0:
        raise HTTPException(status_code=409, detail="Position changed, refresh")
    room = _public_room(await _load_room(room_id))
    await _broadcast(room)
    return room


@router.post("/rooms/{room_id}/resign", response_model=Room)
async def room_resign(room_id: str, body: RoomTokenIn):
    doc = await _load_room(room_id)
    seat = _seat_of(doc, body.token)
    if doc["status"] == "finished":
        raise HTTPException(status_code=409, detail="Game already finished")
    await db.rooms.update_one({"id": room_id}, {"$set": {
        "status": "finished", "result": "0-1" if seat == "w" else "1-0", "result_reason": "resignation", "updated_at": now_utc()}})
    room = _public_room(await _load_room(room_id))
    await _broadcast(room)
    return room


# ---------- Invites & friends ----------
@router.post("/invites", response_model=Invite)
async def create_invite(user: dict = Depends(require_user)):
    prof = await db.profiles.find_one({"user_id": user["user_id"]}) or {}
    inv = Invite(code=secrets.token_urlsafe(6), inviter_id=user["user_id"], inviter_name=prof.get("display_name") or "A Gambit Grove player")
    await db.invites.insert_one(inv.model_dump())
    return inv


@router.get("/invites/{code}", response_model=Invite)
async def get_invite(code: str):
    doc = await db.invites.find_one({"code": code})
    if not doc:
        raise HTTPException(status_code=404, detail="Invite not found")
    return Invite(**fix_dt(doc))


@router.post("/invites/{code}/accept", response_model=Friend)
async def accept_invite(code: str, user: dict = Depends(require_user)):
    doc = await db.invites.find_one({"code": code})
    if not doc:
        raise HTTPException(status_code=404, detail="Invite not found")
    if doc["inviter_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="You cannot befriend yourself")
    me = await db.profiles.find_one({"user_id": user["user_id"]}) or {}
    now = now_utc()
    await db.friends.update_one({"user_id": user["user_id"], "friend_id": doc["inviter_id"]},
                                {"$set": {"friend_name": doc["inviter_name"], "since": now}}, upsert=True)
    await db.friends.update_one({"user_id": doc["inviter_id"], "friend_id": user["user_id"]},
                                {"$set": {"friend_name": me.get("display_name") or "New friend", "since": now}}, upsert=True)
    return Friend(friend_id=doc["inviter_id"], friend_name=doc["inviter_name"], since=now)


@router.get("/friends", response_model=list[Friend])
async def list_friends(user: dict = Depends(require_user)):
    docs = await db.friends.find({"user_id": user["user_id"]}).sort("since", -1).to_list(200)
    return [Friend(**fix_dt(d)) for d in docs]


# ---------- Graduation tournaments ----------
LOW_COUNT_PLAN = (
    "If fewer than {min} graduates register before start, the cup rolls over to the next week. "
    "Registered players keep their seat and can play a practice bracket against Academy sparring bots meanwhile."
)


async def _ensure_tournament() -> None:
    now = now_utc()
    if await db.tournaments.count_documents({"status": "registration"}) > 0:
        # roll over any whose start passed with too few entrants
        async for t in db.tournaments.find({"status": "registration"}):
            starts = fix_dt(dict(t))["starts_at"]
            if starts < now:
                if len(t.get("entrants", [])) < t.get("min_players", 4):
                    await db.tournaments.update_one({"id": t["id"]}, {"$set": {"starts_at": starts + timedelta(days=7)}})
                else:
                    await db.tournaments.update_one({"id": t["id"]}, {"$set": {"status": "running"}})
        return
    days = (5 - now.weekday()) % 7 or 7
    starts = (now + timedelta(days=days)).replace(hour=18, minute=0, second=0, microsecond=0)
    t = Tournament(
        name="Graduation Cup", description="A Swiss-style rapid tournament for Academy graduates. 15+10 time control, 4 rounds.",
        starts_at=starts, min_players=4, max_players=16,
        low_count_plan=LOW_COUNT_PLAN.format(min=4),
        eligibility="Complete the Sorting assessment to register. Chapter 3 graduates are seeded first.",
    )
    await db.tournaments.insert_one(t.model_dump())


@router.get("/tournaments", response_model=list[Tournament])
async def list_tournaments():
    await _ensure_tournament()
    docs = await db.tournaments.find({}).sort("starts_at", 1).limit(10).to_list(10)
    return [Tournament(**fix_dt(d)) for d in docs]


@router.post("/tournaments/{tid}/register", response_model=Tournament)
async def register(tid: str, user: dict = Depends(require_user)):
    t = await db.tournaments.find_one({"id": tid})
    if not t:
        raise HTTPException(status_code=404, detail="Tournament not found")
    prof = await db.profiles.find_one({"user_id": user["user_id"]}) or {}
    if not prof.get("house"):
        raise HTTPException(status_code=403, detail="Complete the Sorting assessment first")
    if any(e["user_id"] == user["user_id"] for e in t.get("entrants", [])):
        return Tournament(**fix_dt(t))
    if len(t.get("entrants", [])) >= t.get("max_players", 16):
        raise HTTPException(status_code=409, detail="Tournament is full")
    e = Entrant(user_id=user["user_id"], name=prof.get("display_name") or "Player", house=prof.get("house"))
    await db.tournaments.update_one({"id": tid}, {"$push": {"entrants": e.model_dump()}})
    return Tournament(**fix_dt(await db.tournaments.find_one({"id": tid})))


@router.post("/tournaments/{tid}/withdraw", response_model=Tournament)
async def withdraw(tid: str, user: dict = Depends(require_user)):
    res = await db.tournaments.find_one_and_update({"id": tid}, {"$pull": {"entrants": {"user_id": user["user_id"]}}}, return_document=True)
    if not res:
        raise HTTPException(status_code=404, detail="Tournament not found")
    return Tournament(**fix_dt(res))
