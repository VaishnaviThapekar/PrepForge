"""Resume parsing and JD gap analysis powered by OpenAI Structured Outputs."""

from __future__ import annotations

import asyncio
from typing import Tuple

from app.core.config import settings
from app.schemas.ai_outputs import (
    GapAnalysisResult,
    ParsedResume,
    StrictGapEnhancement,
    StrictParsedResume,
)
from app.services.demo_engine import analyze_resume_demo
from app.services.embedding_service import cosine_similarity, generate_embeddings_batch
from app.services.openai_client import get_active_chat_model, get_active_provider, get_openai_client

TRACK_GUIDANCE: dict[str, str] = {
    "Off-Campus SDE-1": (
        "Emphasize data structures & algorithms, clean software engineering, measurable "
        "latency/throughput/user impact, REST APIs, distributed systems basics, testing, "
        "and end-to-end ownership of shipped projects."
    ),
    "BARC/ISRO CS": (
        "Emphasize deep CS fundamentals: OS (scheduling, synchronization, virtual memory), "
        "DBMS (normalization, indexing, ACID), CN (TCP/IP, congestion control), COA "
        "(pipelining, caching), Compilers, and low-level C/C++ systems programming."
    ),
    "Backend Engineer": (
        "Emphasize API architecture, PostgreSQL/SQL optimization, indexing, async queues, "
        "caching (Redis), concurrency safety, observability, Docker/CI-CD, and p95/p99 latency."
    ),
    "Data Science & ML": (
        "Emphasize statistical modeling, experimentation/A-B testing, feature engineering, "
        "PyTorch/scikit-learn/XGBoost, evaluation metrics (PR-AUC, RMSE), and MLOps drift monitoring."
    ),
    "Cloud & DevOps": (
        "Emphasize Linux internals, Docker/Kubernetes orchestration, Terraform IaC, CI/CD "
        "automation, AWS/GCP/Azure, observability (Prometheus/Grafana/OTel), and SLOs."
    ),
    "Electronics & Embedded (ECE)": (
        "Emphasize digital logic/VLSI (Verilog/VHDL, timing closure), Embedded C/RTOS, "
        "protocols (SPI/I2C/UART/CAN), PCB design, DSP, MATLAB/Simulink, and hardware validation."
    ),
    "Mechanical & Aerospace": (
        "Emphasize CAD/FEA/CFD (SolidWorks, ANSYS, CATIA), GD&T, thermodynamics, heat transfer, "
        "strength of materials, manufacturing optimization, and quantified weight/cost/cycle gains."
    ),
    "Civil & Structural": (
        "Emphasize structural analysis (STAAD.Pro/ETABS), RCC/IS codes, geotechnical testing, "
        "Revit BIM, concrete technology, quantity estimation, safety compliance, and schedule CPM."
    ),
    "Product & Business Analyst": (
        "Emphasize North Star & guardrail KPIs, SQL cohort/funnel analysis, A/B testing, "
        "PRDs, RICE prioritization, stakeholder alignment, and measurable revenue/retention outcomes."
    ),
    "UI/UX & Product Design": (
        "Emphasize user research, journey mapping, Figma design systems & tokens, WCAG accessibility, "
        "usability testing metrics, and measurable conversion or task-completion improvements."
    ),
}


def _track_prompt_hint(target_track: str) -> str:
    return TRACK_GUIDANCE.get(
        target_track,
        "Emphasize strong CS fundamentals, concrete technical depth, and quantified engineering impact.",
    )


async def parse_resume_structured(raw_text: str) -> ParsedResume:
    """Parse raw resume text into structured JSON using OpenAI Structured Outputs."""
    client = get_openai_client()
    completion = await client.beta.chat.completions.parse(
        model=get_active_chat_model(),
        temperature=0.1,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert technical recruiter and ATS resume parser for software "
                    "engineering candidates. Extract skills, projects, experience, and education "
                    "accurately from the resume text. Do not invent facts; use empty strings "
                    "or empty lists when a field is missing."
                ),
            },
            {
                "role": "user",
                "content": f"Parse the following resume text into the requested schema:\n\n{raw_text[:18000]}",
            },
        ],
        response_format=StrictParsedResume,
    )
    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise RuntimeError("OpenAI returned an empty structured response while parsing resume.")
    return parsed.to_public()


async def generate_gap_enhancement(
    raw_text: str,
    parsed_resume: ParsedResume,
    job_description: str,
    target_track: str,
    sim_score: float,
) -> StrictGapEnhancement:
    """Generate missing keywords, alignment score, and high-impact bullet rewrites."""
    client = get_openai_client()
    track_hint = _track_prompt_hint(target_track)

    completion = await client.beta.chat.completions.parse(
        model=get_active_chat_model(),
        temperature=0.3,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a Staff Software Engineer and technical career coach mentoring "
                    "engineering students. Compare the candidate's resume against the target "
                    "Job Description and track. Identify concrete missing technical keywords "
                    "(skills, CS subjects, tools, architecture concepts present in the JD or "
                    "strongly expected for the track but absent/weak in the resume). "
                    "Rewrite 4 to 6 real bullets from the resume's projects or experience using "
                    "the XYZ formula (Accomplished [X] as measured by [Y], by doing [Z]) without "
                    "fabricating dishonest credentials; where metrics are missing, write realistic "
                    "bracketed placeholders like [X% latency reduction] or focus on concrete technical "
                    "outcomes and mechanisms. Each 'original' MUST come verbatim or very closely "
                    "from the resume text. "
                    f"Track focus ({target_track}): {track_hint}"
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Target Track: {target_track}\n"
                    f"Embedding Cosine Similarity: {sim_score:.4f}\n\n"
                    f"Parsed Resume Skills: {', '.join(parsed_resume.skills[:40])}\n\n"
                    f"Full Resume Text:\n{raw_text[:12000]}\n\n"
                    f"Target Job Description:\n{job_description[:8000]}"
                ),
            },
        ],
        response_format=StrictGapEnhancement,
    )
    enhancement = completion.choices[0].message.parsed
    if enhancement is None:
        raise RuntimeError("OpenAI returned an empty structured response during gap analysis.")
    return enhancement


def compute_calibrated_match_score(
    raw_cosine_similarity: float,
    llm_alignment_score: float,
    missing_keyword_count: int,
) -> float:
    """
    Blend semantic embedding similarity with qualitative LLM alignment into a 0-100 score.

    OpenAI text-embedding-3-small resume-vs-JD cosine similarities typically fall between
    0.25 (weak match) and 0.78 (strong match), so we linearly rescale [0.20, 0.80] -> [0, 100].
    """
    normalized_sim = max(0.0, min(1.0, (raw_cosine_similarity - 0.20) / 0.60)) * 100.0
    blended = (0.45 * normalized_sim) + (0.55 * llm_alignment_score)
    # Gentle penalty for excessive missing core keywords, capped so score remains informative
    penalty = min(12.0, missing_keyword_count * 1.0)
    final_score = max(0.0, min(100.0, blended - penalty * 0.4))
    return round(final_score, 1)


async def analyze_resume_against_jd(
    raw_text: str,
    job_description: str,
    target_track: str,
) -> Tuple[ParsedResume, list[float], list[float], GapAnalysisResult]:
    """Run full resume parsing, dual embedding generation, similarity scoring, and rewrites."""
    if get_active_provider() == "demo":
        return analyze_resume_demo(raw_text, job_description, target_track)

    # Parse resume and embed both texts concurrently to minimize latency
    parsed_resume, embeddings = await asyncio.gather(
        parse_resume_structured(raw_text),
        generate_embeddings_batch([raw_text, job_description]),
    )
    resume_embedding, jd_embedding = embeddings[0], embeddings[1]
    sim_score = cosine_similarity(resume_embedding, jd_embedding)

    enhancement = await generate_gap_enhancement(
        raw_text=raw_text,
        parsed_resume=parsed_resume,
        job_description=job_description,
        target_track=target_track,
        sim_score=sim_score,
    )

    match_score = compute_calibrated_match_score(
        raw_cosine_similarity=sim_score,
        llm_alignment_score=enhancement.llm_alignment_score,
        missing_keyword_count=len(enhancement.missing_keywords),
    )

    provider = get_active_provider()
    result = GapAnalysisResult(
        match_score=match_score,
        missing_keywords=enhancement.missing_keywords,
        rewritten_bullets=enhancement.rewritten_bullets,
        cosine_similarity=round(sim_score, 4),
        embedding_source=(
            settings.OPENAI_EMBEDDING_MODEL
            if provider == "openai"
            else settings.GEMINI_EMBEDDING_MODEL
            if provider == "gemini"
            else "local-hash-1536d"
        ),
        target_track=target_track,
        parsed_resume=parsed_resume,
    )
    return parsed_resume, resume_embedding, jd_embedding, result
