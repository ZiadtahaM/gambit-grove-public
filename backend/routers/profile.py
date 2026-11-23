import json
from pathlib import Path

import chess
from fastapi import APIRouter, Depends, HTTPException

from clerk_auth import require_user
from lib.db import db
from pymongo import ReturnDocument
from lib.util import fix_dt
from models.schemas import (
    CompleteIn, GameIn, QuizStarIn, GameRecord, PlacementIn, Profile, ProfileUpdate, PublicProfile,
)

router = APIRouter()


async def get_or_create_profile(user_id: str) -> dict:
    doc = await db.profiles.find_one({"user_id": user_id})
    if doc is None:
        doc = Profile(user_id=user_id).model_dump()
        await db.profiles.update_one({"user_id": user_id}, {"$setOnInsert": doc}, upsert=True)
        doc = await db.profiles.find_one({"user_id": user_id})
    return fix_dt(doc)


def _award(achievements: list[str], *new: str) -> list[str]:
    return achievements + [a for a in new if a and a not in achievements]


@router.get("/me", response_model=Profile)
async def get_me(user: dict = Depends(require_user)):
    return Profile(**await get_or_create_profile(user["user_id"]))


@router.put("/me", response_model=Profile)
async def update_me(body: ProfileUpdate, user: dict = Depends(require_user)):
    await get_or_create_profile(user["user_id"])
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    if changes:
        await db.profiles.update_one({"user_id": user["user_id"]}, {"$set": changes})
    return Profile(**await get_or_create_profile(user["user_id"]))


@router.get("/players/{user_id}", response_model=PublicProfile)
async def get_player(user_id: str):
    doc = await db.profiles.find_one({"user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Player not found")
    return PublicProfile(**fix_dt(doc))


@router.get("/leaderboard", response_model=list[PublicProfile])
async def leaderboard():
    docs = await db.profiles.find({"display_name": {"$ne": ""}}).sort("rating", -1).limit(20).to_list(20)
    return [PublicProfile(**fix_dt(d)) for d in docs]


# ---------- Academy ----------
CATALOG = json.loads((Path(__file__).resolve().parents[1] / "models" / "academy_catalog.json").read_text(encoding="utf-8"))
CHAPTERS = CATALOG["chapters"]
ITEMS = {item["id"]: (index, item) for index, chapter in enumerate(CHAPTERS) for item in chapter["items"]}
HOUSES = {"tactical": "house_knights_gambit", "positional": "house_citadel_rooks", "endgame": "house_endgame_sovereigns"}


async def _progress(user_id: str, changes) -> Profile:
    # Update the evidence, awards and XP together. Retrying after a concurrent
    # request or lost response never gives XP twice.
    for _ in range(8):
        doc = await get_or_create_profile(user_id)
        fields, xp = changes(doc)
        if not fields:
            return Profile(**doc)
        revision = doc.get("academy_revision", {"$exists": False})
        updated = await db.profiles.find_one_and_update(
            {"user_id": user_id, "academy_revision": revision},
            {"$set": fields, "$inc": {"academy_revision": 1, "xp": xp}},
            return_document=ReturnDocument.AFTER,
        )
        if updated:
            return Profile(**fix_dt(updated))
    raise HTTPException(409, "Progress changed. Please retry.")


def _check_chapter(doc: dict, index: int) -> None:
    if index and CHAPTERS[index - 1]["id"] not in doc.get("completed", []):
        raise HTTPException(403, "Complete the previous chapter first")


def _accepted_move(fen: str, submitted: str, answers: list[str]) -> bool:
    board = chess.Board(fen)
    try:
        move = board.parse_uci(submitted)
    except ValueError:
        raise HTTPException(422, "Illegal move for this position")
    return move.uci() in answers


@router.post("/academy/placement", response_model=Profile)
async def placement(body: PlacementIn, user: dict = Depends(require_user)):
    questions = CATALOG["sorting"]
    if body.answers.keys() != {question["id"] for question in questions}:
        raise HTTPException(422, "Answer every sorting question")
    strengths = dict.fromkeys(HOUSES, 0)
    correct = 0
    total = 0
    for question in questions:
        index = body.answers[question["id"]]
        options = question["options"]
        if not 0 <= index < len(options):
            raise HTTPException(422, "Invalid sorting answer")
        option = options[index]
        if question["category"] == "style":
            strengths[option["trait"]] += 15
        else:
            total += 1
            if option.get("correct"):
                strengths[question["category"]] += 30
                correct += 1
    score = round(100 * correct / total)
    level = "novice" if score < 35 else "adept" if score < 70 else "master"
    house = HOUSES[max(strengths, key=strengths.get)]
    return await _progress(user["user_id"], lambda doc: ({
        "house": house, "level": level, "placement_score": score,
        "achievements": _award(doc.get("achievements", []), "sorted"),
    }, 0))


@router.post("/academy/complete", response_model=Profile)
async def complete(body: CompleteIn, user: dict = Depends(require_user)):
    if body.item_id not in ITEMS:
        raise HTTPException(404, "Academy item not found")
    index, item = ITEMS[body.item_id]
    if item["kind"] == "puzzle" and (
            body.move is None or not _accepted_move(item["fen"], body.move, [item["solution"]])):
        raise HTTPException(422, "Solve the puzzle to complete it")

    def changes(doc):
        completed = doc.get("completed", [])
        if item["id"] in completed:
            return {}, 0
        _check_chapter(doc, index)
        if item["kind"] == "lesson" and not item["quizzes"].keys() <= set(doc.get("quiz_solved", [])):
            raise HTTPException(409, "Solve the lesson quizzes before completing it")
        completed = [*completed, item["id"]]
        chapter = CHAPTERS[index]
        chapter_done = chapter["id"] not in completed and all(entry["id"] in completed for entry in chapter["items"])
        if chapter_done:
            completed.append(chapter["id"])
        lessons = sum(ITEMS.get(entry, (None, {}))[1].get("kind") == "lesson" for entry in completed)
        puzzles = sum(ITEMS.get(entry, (None, {}))[1].get("kind") == "puzzle" for entry in completed)
        chapters = sum(ch["id"] in completed for ch in CHAPTERS)
        achievements = _award(
            doc.get("achievements", []),
            "first_lesson" if lessons else "", "first_puzzle" if puzzles else "",
            "puzzle_hunter" if puzzles >= 5 else "", "scholar" if lessons >= 6 else "",
            "chapter_clear" if chapters else "", "graduate" if chapters >= 3 else "",
            chapter["id"] if chapter_done else "",
        )
        xp = (15 if item["kind"] == "lesson" else 10) + (50 if chapter_done else 0)
        return {"completed": completed, "achievements": achievements}, xp

    return await _progress(user["user_id"], changes)


@router.post("/academy/quiz-star")
async def quiz_star(body: QuizStarIn, user: dict = Depends(require_user)):
    item_id = body.quiz_id.split(":")[0]
    if item_id not in ITEMS:
        raise HTTPException(404, "Quiz not found")
    index, item = ITEMS[item_id]
    quiz = item.get("quizzes", {}).get(body.quiz_id)
    if not quiz:
        raise HTTPException(404, "Quiz not found")
    correct = _accepted_move(quiz["fen"], body.move, quiz["answers"])

    def changes(doc):
        _check_chapter(doc, index)
        solved = doc.get("quiz_solved", [])
        missed = doc.get("quiz_missed", [])
        stars = doc.get("quiz_stars", [])
        if body.quiz_id in solved:
            return {}, 0
        if not correct:
            if body.quiz_id in missed:
                return {}, 0
            return {"quiz_missed": [*missed, body.quiz_id]}, 0
        fields = {"quiz_solved": [*solved, body.quiz_id]}
        if body.quiz_id in missed or body.quiz_id in stars:
            return fields, 0
        stars = [*stars, body.quiz_id]
        fields["quiz_stars"] = stars
        fields["achievements"] = _award(
            doc.get("achievements", []), "first_star", "star_pupil" if len(stars) >= 5 else "",
        )
        return fields, 5

    result = await _progress(user["user_id"], changes)
    return {"correct": correct, "profile": result}


# ---------- Games ----------
@router.post("/games", response_model=GameRecord)
async def save_game(body: GameIn, user: dict = Depends(require_user)):
    # Browser-engine games are private practice history. Client-supplied
    # results are never evidence for public stats, rating, achievements or XP.
    rec = GameRecord(user_id=user["user_id"], **body.model_dump())
    await db.games.insert_one(rec.model_dump())
    return rec


@router.get("/games", response_model=list[GameRecord])
async def list_games(user: dict = Depends(require_user)):
    docs = await db.games.find({"user_id": user["user_id"]}).sort("created_at", -1).limit(30).to_list(30)
    return [GameRecord(**fix_dt(d)) for d in docs]
