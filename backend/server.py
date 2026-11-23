import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import client, db, ensure_indexes  # noqa: E402

from clerk_auth import authorized_origins, clerk_router  # noqa: E402
from routers import profile, tutor, social  # noqa: E402


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan, title="Gambit Grove API")

api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "Gambit Grove API", "ok": True}


api_router.include_router(profile.router)
api_router.include_router(tutor.router)
api_router.include_router(social.router)

app.include_router(clerk_router)  # /api/clerk/config and /api/__clerk/*
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[origin for origin in os.environ.get('CORS_ORIGINS', '').split(',')
                   if origin in authorized_origins()],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)
