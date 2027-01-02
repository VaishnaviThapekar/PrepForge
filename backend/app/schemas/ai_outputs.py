"""Pydantic v2 schemas for LLM Structured Outputs and core domain payloads."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# Public Domain / API Schemas (exact requested contracts)
# ---------------------------------------------------------------------------


class ParsedResume(BaseModel):
    """Structured extraction of a candidate's resume PDF."""

    skills: list[str] = Field(default_factory=list)
    projects: list[dict[str, Any]] = Field(default_factory=list)
    experience: list[dict[str, Any]] = Field(default_factory=list)
    education: list[dict[str, Any]] = Field(default_factory=list)


class BulletRewrite(BaseModel):
    """Actionable before/after rewrite of a single resume bullet point."""

    original: str = Field(..., min_length=1)
    improved: str = Field(..., min_length=1)
    reason: str = Field(..., min_length=1)


class GapAnalysisResult(BaseModel):
    """Complete gap analysis returned by POST /api/resume/analyze."""

    match_score: float = Field(..., ge=0.0, le=100.0)
    missing_keywords: list[str] = Field(default_factory=list)
    rewritten_bullets: list[BulletRewrite] = Field(default_factory=list)

    # Contextual metadata enabling seamless handoff to Mock Interview Room
    analysis_id: Optional[UUID] = None
    resume_id: Optional[UUID] = None
    job_target_id: Optional[UUID] = None
    cosine_similarity: Optional[float] = Field(default=None, ge=-1.0, le=1.0)
    embedding_source: Optional[str] = Field(
        default=None,
        description="Origin of embeddings: openai, gemini, or local-hash-1536d (lexical fallback).",
    )
    ats_disclaimer: str = Field(
        default=(
            "Match score blends vector similarity with keyword coverage; high cosine "
            "similarity does NOT guarantee ATS parsing compatibility on complex multi-column layouts."
        )
    )
    target_track: Optional[str] = None
    parsed_resume: Optional[ParsedResume] = None
    accepted_bullet_indices: list[int] = Field(default_factory=list)
    created_at: Optional[datetime] = None


class TurnRubricBreakdown(BaseModel):
    """Multi-axis rubric grading each core interview dimension independently (1-10)."""

    technical_accuracy: int = Field(default=6, ge=1, le=10)
    explanation_quality: int = Field(default=6, ge=1, le=10)
    complexity_analysis: int = Field(default=6, ge=1, le=10)
    communication: int = Field(default=6, ge=1, le=10)
    problem_solving: int = Field(default=6, ge=1, le=10)


class TurnEvaluation(BaseModel):
    """Silent per-turn assessment driving adaptive interview difficulty."""

    score: int = Field(..., ge=1, le=10)
    technical_depth: str = Field(..., min_length=1)
    missing_concepts: list[str] = Field(default_factory=list)
    difficulty_adjustment: int = Field(
        ...,
        ge=-1,
        le=1,
        description="Adjustment applied to interview difficulty: -1, 0, or +1.",
    )
    next_topic_hint: str = Field(..., min_length=1)
    model_answer: str = Field(
        default="",
        description="Concise ideal reference answer stored for post-interview review.",
    )
    rubric: Optional[TurnRubricBreakdown] = None

    @field_validator("difficulty_adjustment")
    @classmethod
    def validate_adjustment(cls, value: int) -> int:
        if value not in (-1, 0, 1):
            raise ValueError("difficulty_adjustment must be -1, 0, or 1")
        return value


class FinalScorecard(BaseModel):
    """Comprehensive post-interview scorecard generated after 6 turns."""

    overall_score: float = Field(..., ge=0.0, le=100.0)
    category_scores: dict[str, int] = Field(default_factory=dict)
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    study_topics: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Strict OpenAI Structured Output helper models (strict JSON Schema compatible:
# no open-ended dict fields, additionalProperties forbidden automatically).
# Converted cleanly into the public schemas above.
# ---------------------------------------------------------------------------


class _ResumeProject(BaseModel):
    name: str
    tech_stack: list[str]
    summary: str
    highlights: list[str]


class _ResumeExperience(BaseModel):
    role: str
    company: str
    duration: str
    highlights: list[str]


class _ResumeEducation(BaseModel):
    institution: str
    degree: str
    graduation_year: str
    grade: str


class StrictParsedResume(BaseModel):
    """Strict schema passed to OpenAI Structured Outputs for resume parsing."""

    skills: list[str]
    projects: list[_ResumeProject]
    experience: list[_ResumeExperience]
    education: list[_ResumeEducation]

    def to_public(self) -> ParsedResume:
        return ParsedResume(
            skills=self.skills,
            projects=[p.model_dump() for p in self.projects],
            experience=[e.model_dump() for e in self.experience],
            education=[ed.model_dump() for ed in self.education],
        )


class StrictGapEnhancement(BaseModel):
    """Strict schema passed to OpenAI Structured Outputs for bullet tailoring."""

    llm_alignment_score: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Qualitative role-fit score from 0 to 100 based on depth and track alignment.",
    )
    missing_keywords: list[str]
    rewritten_bullets: list[BulletRewrite]


class StrictTurnEvaluation(BaseModel):
    """Strict schema passed to OpenAI Structured Outputs for evaluating an answer."""

    score: int = Field(..., ge=1, le=10)
    technical_depth: str
    missing_concepts: list[str]
    difficulty_adjustment: Literal[-1, 0, 1]
    next_topic_hint: str
    model_answer: str

    def to_public(self) -> TurnEvaluation:
        return TurnEvaluation(
            score=self.score,
            technical_depth=self.technical_depth,
            missing_concepts=self.missing_concepts,
            difficulty_adjustment=int(self.difficulty_adjustment),
            next_topic_hint=self.next_topic_hint,
            model_answer=self.model_answer,
        )


class _CategoryScoreItem(BaseModel):
    category: str
    score: int = Field(..., ge=0, le=100)


class StrictFinalScorecard(BaseModel):
    """Strict schema passed to OpenAI Structured Outputs for the final scorecard."""

    overall_score: float = Field(..., ge=0.0, le=100.0)
    category_scores: list[_CategoryScoreItem]
    strengths: list[str]
    weaknesses: list[str]
    study_topics: list[str]

    def to_public(self) -> FinalScorecard:
        return FinalScorecard(
            overall_score=round(self.overall_score, 1),
            category_scores={
                item.category: max(0, min(100, int(item.score)))
                for item in self.category_scores
            },
            strengths=self.strengths,
            weaknesses=self.weaknesses,
            study_topics=self.study_topics,
        )
