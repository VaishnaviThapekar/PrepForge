"""API request and response schemas for resume studio, interviews, and scorecards."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.ai_outputs import (
    BulletRewrite,
    FinalScorecard,
    ParsedResume,
    TurnEvaluation,
)


class AcceptedBulletsUpdateRequest(BaseModel):
    """Persist which bullet rewrites the student accepted in Resume Studio."""

    accepted_bullet_indices: list[int] = Field(default_factory=list)


class ResumeAnalysisSummary(BaseModel):
    """Compact summary item for the Dashboard recent analyses list."""

    analysis_id: UUID
    resume_id: UUID
    job_target_id: UUID
    filename: str
    job_title: str
    company: Optional[str] = None
    target_track: str
    match_score: float
    cosine_similarity: float
    missing_keywords: list[str]
    rewritten_bullets: list[BulletRewrite]
    accepted_bullet_indices: list[int]
    parsed_resume: Optional[ParsedResume] = None
    created_at: datetime


class InterviewStartRequest(BaseModel):
    """Payload to start a new mock technical interview session."""

    resume_id: UUID
    job_target_id: UUID
    initial_difficulty: Optional[int] = Field(default=None, ge=1, le=5)


class RetrievedChunkPreview(BaseModel):
    """Lightweight preview of a RAG CS knowledge chunk used in the interview."""

    id: UUID
    subject: str
    topic: str
    difficulty: int
    distance: Optional[float] = None


class InterviewMessageResponse(BaseModel):
    """Single message turn returned inside session history."""

    id: UUID
    role: str
    content: str
    code_snippet: Optional[str] = None
    code_language: Optional[str] = None
    turn_number: int
    difficulty_level: int
    topic: Optional[str] = None
    evaluation: Optional[TurnEvaluation] = None
    model_answer: Optional[str] = None
    created_at: datetime


class InterviewStartResponse(BaseModel):
    """Response returned by POST /api/interview/start."""

    session_id: UUID
    resume_id: UUID
    job_target_id: UUID
    target_track: str
    current_difficulty: int
    current_turn: int
    max_turns: int
    status: str
    opening_question: str
    opening_message_id: UUID
    retrieved_chunks: list[RetrievedChunkPreview] = Field(default_factory=list)
    created_at: datetime


class InterviewTurnRequest(BaseModel):
    """Candidate answer payload submitted to POST /api/interview/{session_id}/turn."""

    answer: str = Field(..., min_length=1, max_length=12000)
    code_snippet: Optional[str] = Field(default=None, max_length=25000)
    code_language: Optional[str] = Field(default="python", max_length=32)


class InterviewSessionDetailResponse(BaseModel):
    """Full interview session state and transcript."""

    session_id: UUID
    resume_id: UUID
    job_target_id: UUID
    job_title: str
    target_track: str
    status: str
    current_difficulty: int
    current_turn: int
    max_turns: int
    messages: list[InterviewMessageResponse]
    final_scorecard: Optional[FinalScorecard] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class InterviewSessionSummary(BaseModel):
    """Compact summary item for the Dashboard interview history list."""

    session_id: UUID
    resume_id: UUID
    job_target_id: UUID
    job_title: str
    target_track: str
    status: str
    current_difficulty: int
    current_turn: int
    max_turns: int
    overall_score: Optional[float] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class QuestionReviewItem(BaseModel):
    """Question-by-question breakdown displayed on the Post-Interview Scorecard."""

    turn_number: int
    difficulty_level: int
    topic: Optional[str] = None
    question: str
    user_answer: str
    code_snippet: Optional[str] = None
    code_language: Optional[str] = None
    evaluation: Optional[TurnEvaluation] = None
    model_answer: str = ""


class ScorecardDetailResponse(BaseModel):
    """Full scorecard + turn-by-turn review returned by GET /api/interview/{id}/scorecard."""

    session_id: UUID
    target_track: str
    job_title: str
    status: str
    total_turns: int
    final_scorecard: FinalScorecard
    reviews: list[QuestionReviewItem]
    created_at: datetime
    completed_at: Optional[datetime] = None


class HealthResponse(BaseModel):
    status: str
    app_name: str
    database_connected: bool
    openai_configured: bool
    metadata: dict[str, Any] = Field(default_factory=dict)
