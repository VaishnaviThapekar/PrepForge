"""Resume Studio API routes: PDF upload, gap analysis, and bullet tailoring."""

from __future__ import annotations

import logging
import re
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.security import get_client_ip, upload_rate_limiter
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
    request: Request,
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
    upload_rate_limiter.check(f"resume:{get_client_ip(request)}")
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
    sample_profiles: dict[str, tuple[str, str, str]] = {
        "Off-Campus SDE-1": (
            "sample_sde_resume.pdf",
            "Aarav Sharma | B.Tech CSE 2026 | CGPA 8.7/10\n"
            "Skills: Python, C++, SQL, PostgreSQL, FastAPI, React, Next.js, Git, Data Structures, Algorithms, REST APIs\n"
            "- TaskFlow API: Built a RESTful task manager backend using FastAPI and PostgreSQL with JWT auth.\n"
            "- PathFinder Visualizer: Implemented Dijkstra and BFS graph algorithms in React.\n"
            "- MiniKV Store: Created an in-memory key-value cache in C++ with O(1) hash table lookup.\n",
            "Seeking SDE-1 with strong Data Structures, Algorithms, OOP, SQL, PostgreSQL, REST APIs, Redis caching, Docker, unit testing, and distributed systems fundamentals.",
        ),
        "BARC/ISRO CS": (
            "sample_barc_cs_resume.pdf",
            "Aarav Sharma | B.Tech CSE 2026 | GATE CS Ready\n"
            "Skills: C, C++, Operating Systems, DBMS, Computer Networks, Algorithms, Data Structures, Linux, SQL\n"
            "- Custom Shell in C: Implemented process forking, pipes, signal handling, and job control on Linux.\n"
            "- Relational Mini-Engine: Built B+ tree indexing and 3NF schema analyzer for SQL queries.\n",
            "Scientific Officer CS requiring mastery of Operating Systems (virtual memory, paging, deadlocks, scheduling), DBMS (BCNF normalization, ACID, indexing), Computer Networks (TCP congestion control), COA (pipelining), and C++.",
        ),
        "Backend Engineer": (
            "sample_backend_resume.pdf",
            "Aarav Sharma | Backend Engineer Intern\n"
            "Skills: Python, FastAPI, PostgreSQL, SQL, Docker, Git, REST APIs, Linux\n"
            "- Order Service: Built order CRUD microservices with async SQLAlchemy and PostgreSQL.\n"
            "- Reporting Job: Optimized slow dashboard SQL queries for analytics exports.\n",
            "Backend Engineer building scalable APIs with PostgreSQL, MVCC, B+ tree indexing, Redis rate limiting, Kafka/RabbitMQ queues, Docker, OpenTelemetry observability, and p99 latency optimization.",
        ),
        "Data Science & ML": (
            "sample_ml_resume.pdf",
            "Ananya Verma | B.Tech Data Science 2026\n"
            "Skills: Python, Pandas, NumPy, scikit-learn, SQL, Statistics & Probability, Tableau\n"
            "- Churn Predictor: Trained classification models on 50k telecom rows with cross-validation.\n"
            "- Sales Dashboard: Built SQL + Tableau KPI views for regional demand forecasting.\n",
            "Data Scientist / ML Engineer skilled in Python, PyTorch, XGBoost, Feature Engineering, A/B Testing, Statistics, Transformers/NLP, LLMs, and MLOps drift monitoring.",
        ),
        "Cloud & DevOps": (
            "sample_devops_resume.pdf",
            "Rohan Kulkarni | Cloud & Platform Intern\n"
            "Skills: Linux, Docker, AWS, Git, GitHub Actions, Nginx, Python\n"
            "- CI Pipeline: Automated container builds and test runs using GitHub Actions.\n"
            "- Staging Infra: Deployed multi-service web apps behind Nginx reverse proxies on AWS EC2.\n",
            "Cloud / DevOps Engineer experienced in Kubernetes, Terraform, CI/CD, AWS, Prometheus, Grafana, OpenTelemetry, Helm, Linux internals, and SRE SLO management.",
        ),
        "Electronics & Embedded (ECE)": (
            "sample_ece_resume.pdf",
            "Meera Nair | B.Tech ECE 2026 | CGPA 8.9/10\n"
            "Skills: Embedded C, STM32, Arduino, Verilog, PCB Design, KiCad, MATLAB, UART, SPI, I2C\n"
            "- Smart Motor Controller: Developed STM32 firmware reading encoder feedback over SPI with PID control.\n"
            "- Traffic FSM in Verilog: Synthesized and simulated a finite-state controller on Xilinx FPGA.\n",
            "Electronics & Embedded Engineer with strong VLSI/Verilog, FPGA, RTOS/FreeRTOS, Embedded C, UART/SPI/I2C/CAN Bus, Digital Signal Processing, Control Systems, Op-Amps, and Oscilloscope validation.",
        ),
        "Mechanical & Aerospace": (
            "sample_mechanical_resume.pdf",
            "Kabir Patel | B.Tech Mechanical 2026\n"
            "Skills: SolidWorks, AutoCAD, ANSYS, CAD/CAM, Thermodynamics, Strength of Materials, Fluid Mechanics\n"
            "- Formula Student Upright: Modeled aluminum suspension upright in SolidWorks and ran static FEA.\n"
            "- Heat Exchanger Lab: Evaluated fin efficiency and convective heat transfer rates across Reynolds regimes.\n",
            "Mechanical Design Engineer skilled in SolidWorks, CATIA, ANSYS, FEA, CFD, GD&T, Heat Transfer, Manufacturing Processes, CNC Machining, and Six Sigma Lean optimization.",
        ),
        "Civil & Structural": (
            "sample_civil_resume.pdf",
            "Priya Deshmukh | B.Tech Civil Engineering 2026\n"
            "Skills: AutoCAD, STAAD.Pro, Structural Analysis, Concrete Technology, Surveying, Quantity Estimation\n"
            "- G+4 RCC Building Design: Modeled beams, columns, and slabs in STAAD.Pro as per IS 456 codes.\n"
            "- Soil Bearing Lab: Conducted sieve analysis and shear tests for shallow foundation sizing.\n",
            "Civil / Structural Engineer proficient in ETABS, STAAD.Pro, Revit BIM, RCC Design, IS 456 Codes, Geotechnical Engineering, Primavera P6, Transportation Engineering, and Concrete Technology.",
        ),
        "Product & Business Analyst": (
            "sample_product_resume.pdf",
            "Siddharth Rao | Product & Analytics Intern\n"
            "Skills: SQL, Excel, Tableau, Product Management, Jira, Agile / Scrum, Market Research\n"
            "- Checkout Funnel Study: Analyzed 120k user sessions in SQL to pinpoint mobile drop-offs.\n"
            "- Feature Spec: Authored user stories and launch criteria for a referral campaign.\n",
            "Product / Business Analyst with strong PRD Writing, Roadmapping, KPIs & Metrics, A/B Testing, Cohort Analysis, Funnel Optimization, Power BI, SQL, and Stakeholder Management.",
        ),
        "UI/UX & Product Design": (
            "sample_ux_resume.pdf",
            "Isha Joshi | Product Design Portfolio\n"
            "Skills: Figma, Wireframing, Prototyping, User Research, Typography, Usability Testing\n"
            "- FinTech App Redesign: Created interactive Figma flows simplifying bill-split journeys.\n"
            "- Campus Events Portal: Ran 8 moderated student interviews and iterated card hierarchy.\n",
            "UI/UX Product Designer skilled in Figma, Design Systems, Accessibility (WCAG), Information Architecture, User Journey Mapping, Prototyping, and Usability Testing.",
        ),
    }

    sample_filename, sample_resume_text, default_jd = sample_profiles.get(
        cleaned_track, sample_profiles["Off-Campus SDE-1"]
    )
    resolved_jd = (job_description or "").strip() or default_jd

    parsed_resume, resume_embedding, jd_embedding, result = (
        await analyze_resume_against_jd(
            raw_text=sample_resume_text,
            job_description=resolved_jd,
            target_track=cleaned_track,
        )
    )

    resume_record = Resume(
        filename=sample_filename,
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
