"""SQLAlchemy 2.0 ORM models supporting PostgreSQL + pgvector AND local SQLite."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

try:
    from pgvector.sqlalchemy import Vector
except ImportError:  # pragma: no cover - optional when running SQLite-only mode
    Vector = None  # type: ignore[assignment]
from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.config import settings
from app.db.session import Base


class GUID(TypeDecorator):
    """Platform-independent UUID type: native PostgreSQL UUID, CHAR(36) on SQLite."""

    impl = String(36)
    cache_ok = True

    def load_dialect_impl(self, dialect: Any) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(String(36))

    def process_bind_param(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))
        return str(value) if isinstance(value, uuid.UUID) else str(uuid.UUID(str(value)))

    def process_result_value(self, value: Any, dialect: Any) -> Optional[uuid.UUID]:
        if value is None:
            return None
        return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))


# Portable column types: native pgvector/JSONB on PostgreSQL, JSON on SQLite
JSONType = JSON().with_variant(JSONB(), "postgresql")
EmbeddingType = (
    JSON().with_variant(Vector(settings.EMBEDDING_DIMENSIONS), "postgresql")
    if Vector is not None
    else JSON()
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Registered engineering student / candidate."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(
        String(255), unique=True, index=True, nullable=False
    )
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    target_track: Mapped[str] = mapped_column(
        String(100), default="Off-Campus SDE-1", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        onupdate=_utcnow,
        server_default=func.now(),
        nullable=False,
    )

    resumes: Mapped[list["Resume"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    job_targets: Mapped[list["JobTarget"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    interview_sessions: Mapped[list["InterviewSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Resume(Base):
    """Uploaded resume PDF, extracted text, structured JSON, and vector embedding."""

    __tablename__ = "resumes"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False)
    parsed_data: Mapped[dict[str, Any]] = mapped_column(
        JSONType, default=dict, nullable=False
    )
    embedding: Mapped[Optional[list[float]]] = mapped_column(
        EmbeddingType, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="resumes")
    analyses: Mapped[list["ResumeAnalysis"]] = relationship(
        back_populates="resume", cascade="all, delete-orphan"
    )
    interview_sessions: Mapped[list["InterviewSession"]] = relationship(
        back_populates="resume", cascade="all, delete-orphan"
    )


class JobTarget(Base):
    """Target role description and exam/company track with vector embedding."""

    __tablename__ = "job_targets"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target_track: Mapped[str] = mapped_column(
        String(100), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(
        String(255), default="Software Development Engineer", nullable=False
    )
    company: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    job_description: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[Optional[list[float]]] = mapped_column(
        EmbeddingType, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="job_targets")
    analyses: Mapped[list["ResumeAnalysis"]] = relationship(
        back_populates="job_target", cascade="all, delete-orphan"
    )
    interview_sessions: Mapped[list["InterviewSession"]] = relationship(
        back_populates="job_target", cascade="all, delete-orphan"
    )


class ResumeAnalysis(Base):
    """Result of matching a Resume against a JobTarget with tailored bullet rewrites."""

    __tablename__ = "resume_analyses"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    resume_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("resumes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_target_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("job_targets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    match_score: Mapped[float] = mapped_column(Float, nullable=False)
    cosine_similarity: Mapped[float] = mapped_column(Float, nullable=False)
    missing_keywords: Mapped[list[str]] = mapped_column(
        JSONType, default=list, nullable=False
    )
    rewritten_bullets: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONType, default=list, nullable=False
    )
    accepted_bullet_indices: Mapped[list[int]] = mapped_column(
        JSONType, default=list, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "match_score >= 0 AND match_score <= 100",
            name="ck_resume_analyses_match_score_range",
        ),
    )

    resume: Mapped["Resume"] = relationship(back_populates="analyses")
    job_target: Mapped["JobTarget"] = relationship(back_populates="analyses")


class InterviewSession(Base):
    """Adaptive AI mock technical interview session tracking difficulty and scorecard."""

    __tablename__ = "interview_sessions"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    resume_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("resumes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    job_target_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("job_targets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_track: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="active", nullable=False, index=True
    )
    current_difficulty: Mapped[int] = mapped_column(
        Integer, default=3, nullable=False
    )
    current_turn: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_turns: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    retrieved_chunk_ids: Mapped[list[str]] = mapped_column(
        JSONType, default=list, nullable=False
    )
    final_scorecard: Mapped[Optional[dict[str, Any]]] = mapped_column(
        JSONType, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        onupdate=_utcnow,
        server_default=func.now(),
        nullable=False,
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        CheckConstraint(
            "current_difficulty >= 1 AND current_difficulty <= 5",
            name="ck_interview_sessions_difficulty_range",
        ),
        CheckConstraint(
            "status IN ('active', 'completed')",
            name="ck_interview_sessions_status",
        ),
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="interview_sessions")
    resume: Mapped["Resume"] = relationship(back_populates="interview_sessions")
    job_target: Mapped["JobTarget"] = relationship(back_populates="interview_sessions")
    messages: Mapped[list["InterviewMessage"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="InterviewMessage.created_at, InterviewMessage.turn_number",
    )


class InterviewMessage(Base):
    """Individual message turn within an interview session with optional code & eval."""

    __tablename__ = "interview_messages"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("interview_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    code_snippet: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    code_language: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    turn_number: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    difficulty_level: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    topic: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    evaluation: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONType, nullable=True)
    model_answer: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "role IN ('system', 'assistant', 'user')",
            name="ck_interview_messages_role",
        ),
    )

    session: Mapped["InterviewSession"] = relationship(back_populates="messages")


class CSKnowledgeChunk(Base):
    """Curated core CS knowledge base (OS, DBMS, CN, COA, DSA, System Design) for RAG."""

    __tablename__ = "cs_knowledge_chunks"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    subject: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    topic: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    track: Mapped[str] = mapped_column(
        String(100), default="All", nullable=False, index=True
    )
    difficulty: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    embedding: Mapped[list[float]] = mapped_column(EmbeddingType, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "difficulty >= 1 AND difficulty <= 5",
            name="ck_cs_knowledge_chunks_difficulty_range",
        ),
    )


class JobApplication(Base):
    """Kanban job application tracker entry linked optionally to analyses & sessions."""

    __tablename__ = "job_applications"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    company: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(255), nullable=False)
    track: Mapped[str] = mapped_column(String(100), default="Off-Campus SDE-1", nullable=False)
    stage: Mapped[str] = mapped_column(String(32), default="Saved", nullable=False, index=True)
    compensation: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    job_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    deadline: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        onupdate=_utcnow,
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            "stage IN ('Saved', 'Applied', 'OA', 'Technical', 'HR', 'Offer')",
            name="ck_job_applications_stage",
        ),
    )


if settings.is_postgres:
    # Create HNSW cosine index only when targeting PostgreSQL + pgvector
    Index(
        "ix_cs_knowledge_chunks_embedding_hnsw",
        CSKnowledgeChunk.embedding,
        postgresql_using="hnsw",
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )
