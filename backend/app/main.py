"""FastAPI application entrypoint with CORS, lifespan DB init, and routes."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.routes import (
    analytics,
    auth,
    code_runner,
    interview,
    practice,
    practice_extras,
    resume,
    star_evaluator,
    tracker,
)
from app.core.config import settings
from app.db.session import AsyncSessionLocal, init_db
from app.schemas.api import HealthResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Verify pgvector extension and create tables on startup."""
    try:
        await init_db()
    except Exception as exc:
        logger.warning(
            "Database initialization deferred or failed on startup: %s. "
            "Ensure PostgreSQL with pgvector is running and DATABASE_URL is correct.",
            exc,
        )
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description=(
        "AI-Powered Technical Interview & Resume Tailoring Platform for engineering "
        "students targeting off-campus SDE roles and BARC/ISRO CS interviews."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Type", "Cache-Control"],
)

app.include_router(resume.router)
app.include_router(interview.router)
app.include_router(code_runner.router)
app.include_router(practice.router)
app.include_router(practice_extras.router)
app.include_router(analytics.router)
app.include_router(tracker.router)
app.include_router(star_evaluator.router)
app.include_router(auth.router)


@app.get("/", tags=["Health"])
async def root() -> dict[str, str]:
    return {
        "name": settings.APP_NAME,
        "status": "online",
        "docs": "/docs",
    }


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    db_ok = False
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        db_ok = False

    provider = settings.active_ai_provider
    openai_ok = provider != "demo"
    return HealthResponse(
        status="healthy" if db_ok else "degraded",
        app_name=settings.APP_NAME,
        database_connected=db_ok,
        openai_configured=openai_ok,
        metadata={
            "database_backend": settings.database_backend_label,
            "ai_provider": provider,
            "demo_mode": settings.is_demo_mode,
            "chat_model": settings.active_chat_model,
            "embedding_model": (
                settings.OPENAI_EMBEDDING_MODEL
                if provider == "openai"
                else settings.GEMINI_EMBEDDING_MODEL
                if provider == "gemini"
                else "local-hash-1536d"
            ),
            "max_turns": settings.MAX_INTERVIEW_TURNS,
        },
    )
