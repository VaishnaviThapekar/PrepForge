"""Resume Studio API routes: PDF upload, gap analysis, and bullet tailoring."""

from __future__ import annotations

import logging
import re
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.models import JobTarget, Resume, ResumeAnalysis
from app.db.session import get_db
from app.schemas.ai_outputs import BulletRewrite, GapAnalysisResult, ParsedResume
from app.schemas.api import AcceptedBulletsUpdateRequest, ResumeAnalysisSummary
from app.services.openai_client import OpenAIConfigError
from app.services.pdf_parser import PDFExtractionError, extract_text_from_pdf_bytes
from app.services.resume_analyzer import analyze_resume_against_jd
from app.services.resume_pdf_generator import (
    ResumeBuilderPayload,
    generate_ats_resume_pdf,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/resume", tags=["Resume Studio"])


def _to_analysis_summary(analysis: ResumeAnalysis) -> ResumeAnalysisSummary:
    bullets = [BulletRewrite.model_validate(b) for b in analysis.rewritten_bullets]
    parsed = (
        ParsedResume.model_validate(analysis.resume.parsed_data)
        if analysis.resume and analysis.resume.parsed_data
        else None
    )
    return ResumeAnalysisSummary(
        analysis_id=analysis.id,
        resume_id=analysis.resume_id,
        job_target_id=analysis.job_target_id,
        filename=analysis.resume.filename if analysis.resume else "resume.pdf",
        job_title=analysis.job_target.title if analysis.job_target else "Target Role",
        company=analysis.job_target.company if analysis.job_target else None,
        target_track=analysis.job_target.target_track if analysis.job_target else "Off-Campus SDE-1",
        match_score=analysis.match_score,
        cosine_similarity=analysis.cosine_similarity,
        missing_keywords=list(analysis.missing_keywords or []),
        rewritten_bullets=bullets,
        accepted_bullet_indices=list(analysis.accepted_bullet_indices or []),
        parsed_resume=parsed,
        created_at=analysis.created_at,
    )


@router.post(
    "/analyze",
    response_model=GapAnalysisResult,
    status_code=status.HTTP_200_OK,
    summary="Analyze uploaded PDF resume against a job description and target track",
)
async def analyze_resume(
    file: UploadFile = File(..., description="Resume PDF file"),
    job_description: str = Form(..., min_length=20, description="Target Job Description text"),
    target_track: str = Form(
        default="Off-Campus SDE-1",
        description="Target track (e.g. Off-Campus SDE-1, BARC/ISRO CS, Backend Engineer)",
    ),
    job_title: Optional[str] = Form(default=None, description="Optional target role title"),
    company: Optional[str] = Form(default=None, description="Optional target company/org"),
    db: AsyncSession = Depends(get_db),
) -> GapAnalysisResult:
    """
    1. Validate and extract text from the uploaded PDF using PyMuPDF.
    2. Parse resume into structured JSON via OpenAI Structured Outputs.
    3. Embed both resume text and JD using text-embedding-3-small (1536 dims).
    4. Compute cosine similarity and generate tailored bullet rewrites.
    5. Persist Resume, JobTarget, and ResumeAnalysis to PostgreSQL + pgvector.
    6. Return GapAnalysisResult (including IDs to launch a Mock Interview).
    """
    filename = file.filename or "resume.pdf"
    if not filename.lower().endswith(".pdf") and file.content_type not in (
        "application/pdf",
        "application/octet-stream",
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are supported. Please upload a .pdf resume.",
        )

    pdf_bytes = await file.read()
    if len(pdf_bytes) > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"PDF exceeds the {settings.MAX_UPLOAD_SIZE_MB} MB upload limit.",
        )

    try:
        raw_text = await extract_text_from_pdf_bytes(pdf_bytes)
    except PDFExtractionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    cleaned_jd = job_description.strip()
    cleaned_track = target_track.strip() or "Off-Campus SDE-1"
    resolved_title = (job_title or "").strip() or cleaned_track

    try:
        parsed_resume, resume_embedding, jd_embedding, result = (
            await analyze_resume_against_jd(
                raw_text=raw_text,
                job_description=cleaned_jd,
                target_track=cleaned_track,
            )
        )
    except OpenAIConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Resume analysis failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI resume analysis failed: {exc}",
        ) from exc

    # Persist all records atomically in PostgreSQL
    resume_record = Resume(
        filename=filename,
        raw_text=raw_text,
        parsed_data=parsed_resume.model_dump(),
        embedding=resume_embedding,
    )
    job_target_record = JobTarget(
        target_track=cleaned_track,
        title=resolved_title,
        company=(company or "").strip() or None,
        job_description=cleaned_jd,
        embedding=jd_embedding,
    )
    db.add_all([resume_record, job_target_record])
    await db.flush()

    analysis_record = ResumeAnalysis(
        resume_id=resume_record.id,
        job_target_id=job_target_record.id,
        match_score=result.match_score,
        cosine_similarity=result.cosine_similarity or 0.0,
        missing_keywords=result.missing_keywords,
        rewritten_bullets=[b.model_dump() for b in result.rewritten_bullets],
        accepted_bullet_indices=[],
    )
    db.add(analysis_record)
    await db.commit()
    await db.refresh(analysis_record)

    result.analysis_id = analysis_record.id
    result.resume_id = resume_record.id
    result.job_target_id = job_target_record.id
    result.accepted_bullet_indices = []
    result.created_at = analysis_record.created_at
    return result


@router.post(
    "/analyze-demo",
    response_model=GapAnalysisResult,
    status_code=status.HTTP_200_OK,
    summary="Analyze a realistic built-in sample resume for instant zero-PDF testing",
)
async def analyze_sample_resume(
    target_track: str = Form(default="Off-Campus SDE-1"),
    job_description: Optional[str] = Form(default=None),
    db: AsyncSession = Depends(get_db),
) -> GapAnalysisResult:
    """Persist and analyze a built-in sample CS student resume (works in Demo or live AI mode)."""
    cleaned_track = target_track.strip() or "Off-Campus SDE-1"
    sample_resume_text = (
        "Aarav Sharma\n"
        "B.Tech Computer Science Engineering (2026) | CGPA: 8.7/10\n"
        "Skills: Python, C++, SQL, PostgreSQL, FastAPI, React, Next.js, Git, Data Structures, Algorithms, REST APIs\n"
        "Projects:\n"
        "- TaskFlow API: Built a RESTful task manager backend using FastAPI and PostgreSQL with JWT auth and CRUD endpoints.\n"
        "- PathFinder Visualizer: Implemented Dijkstra and BFS graph algorithms with interactive visualization in React.\n"
        "- MiniKV Store: Created an in-memory key-value cache in C++ supporting O(1) lookup with hash tables.\n"
        "Experience:\n"
        "- Software Engineering Intern, Acme Labs: Worked on backend API debugging, SQL query updates, and React UI components.\n"
    )
    default_jds = {
        "Off-Campus SDE-1": (
            "Seeking SDE-1 with strong Data Structures, Algorithms, OOP, SQL, PostgreSQL, "
            "REST APIs, Redis caching, Docker, unit testing, and distributed systems fundamentals."
        ),
        "BARC/ISRO CS": (
            "Scientific Officer CS requiring mastery of Operating Systems (virtual memory, paging, "
            "deadlocks, scheduling), DBMS (BCNF normalization, ACID, indexing), Computer Networks "
            "(TCP congestion control, HTTP/TLS), COA (instruction pipelining), Compilers, and C++."
        ),
        "Backend Engineer": (
            "Backend Engineer building scalable APIs with PostgreSQL, MVCC, B+ tree indexing, "
            "Redis rate limiting, Kafka/RabbitMQ queues, Docker, OpenTelemetry observability, "
            "and p99 latency optimization."
        ),
    }
    resolved_jd = (job_description or "").strip() or default_jds.get(
        cleaned_track, default_jds["Off-Campus SDE-1"]
    )

    parsed_resume, resume_embedding, jd_embedding, result = (
        await analyze_resume_against_jd(
            raw_text=sample_resume_text,
            job_description=resolved_jd,
            target_track=cleaned_track,
        )
    )

    resume_record = Resume(
        filename="sample_cs_student_resume.pdf",
        raw_text=sample_resume_text,
        parsed_data=parsed_resume.model_dump(),
        embedding=resume_embedding,
    )
    job_target_record = JobTarget(
        target_track=cleaned_track,
        title=f"{cleaned_track} (Sample)",
        company="Demo Target",
        job_description=resolved_jd,
        embedding=jd_embedding,
    )
    db.add_all([resume_record, job_target_record])
    await db.flush()

    analysis_record = ResumeAnalysis(
        resume_id=resume_record.id,
        job_target_id=job_target_record.id,
        match_score=result.match_score,
        cosine_similarity=result.cosine_similarity or 0.0,
        missing_keywords=result.missing_keywords,
        rewritten_bullets=[b.model_dump() for b in result.rewritten_bullets],
        accepted_bullet_indices=[],
    )
    db.add(analysis_record)
    await db.commit()
    await db.refresh(analysis_record)

    result.analysis_id = analysis_record.id
    result.resume_id = resume_record.id
    result.job_target_id = job_target_record.id
    result.accepted_bullet_indices = []
    result.created_at = analysis_record.created_at
    return result


@router.get(
    "/analyses",
    response_model=list[ResumeAnalysisSummary],
    summary="List recent resume analyses for the dashboard",
)
async def list_resume_analyses(
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
) -> list[ResumeAnalysisSummary]:
    stmt = (
        select(ResumeAnalysis)
        .options(
            selectinload(ResumeAnalysis.resume),
            selectinload(ResumeAnalysis.job_target),
        )
        .order_by(ResumeAnalysis.created_at.desc())
        .limit(min(max(limit, 1), 100))
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_analysis_summary(row) for row in rows]


@router.get(
    "/analyses/{analysis_id}",
    response_model=ResumeAnalysisSummary,
    summary="Fetch a single saved resume analysis",
)
async def get_resume_analysis(
    analysis_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> ResumeAnalysisSummary:
    stmt = (
        select(ResumeAnalysis)
        .options(
            selectinload(ResumeAnalysis.resume),
            selectinload(ResumeAnalysis.job_target),
        )
        .where(ResumeAnalysis.id == analysis_id)
    )
    analysis = (await db.execute(stmt)).scalar_one_or_none()
    if analysis is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume analysis not found.",
        )
    return _to_analysis_summary(analysis)


@router.patch(
    "/analyses/{analysis_id}/bullets",
    response_model=ResumeAnalysisSummary,
    summary="Persist accepted rewritten bullet indices",
)
async def update_accepted_bullets(
    analysis_id: UUID,
    payload: AcceptedBulletsUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> ResumeAnalysisSummary:
    stmt = (
        select(ResumeAnalysis)
        .options(
            selectinload(ResumeAnalysis.resume),
            selectinload(ResumeAnalysis.job_target),
        )
        .where(ResumeAnalysis.id == analysis_id)
    )
    analysis = (await db.execute(stmt)).scalar_one_or_none()
    if analysis is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume analysis not found.",
        )

    max_index = len(analysis.rewritten_bullets or [])
    sanitized = sorted(
        {idx for idx in payload.accepted_bullet_indices if 0 <= idx < max_index}
    )
    analysis.accepted_bullet_indices = sanitized
    await db.commit()
    await db.refresh(analysis)
    return _to_analysis_summary(analysis)


@router.post(
    "/export-pdf",
    summary="Generate and download a clean, single-column ATS-ready resume PDF",
)
async def export_resume_pdf(payload: ResumeBuilderPayload) -> Response:
    """Return a real text-selectable A4 PDF binary with Content-Disposition attachment."""
    try:
        pdf_bytes = generate_ats_resume_pdf(payload)
    except Exception as exc:
        logger.exception("ATS PDF export failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate PDF: {exc}",
        ) from exc

    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", (payload.full_name or "resume").strip()).strip("_")
    filename = f"{safe_slug or 'resume'}_ATS.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
