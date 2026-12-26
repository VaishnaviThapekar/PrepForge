"""Adaptive AI technical interviewer engine with pgvector RAG and SSE streaming."""

from __future__ import annotations

import json
import uuid
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from typing import Any, Optional, Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.models import CSKnowledgeChunk, InterviewMessage, InterviewSession
from app.schemas.ai_outputs import (
    FinalScorecard,
    StrictFinalScorecard,
    StrictTurnEvaluation,
    TurnEvaluation,
)
from app.services.demo_engine import (
    evaluate_turn_demo,
    generate_final_scorecard_demo,
    get_demo_opening_question,
    stream_next_question_demo,
)
from app.services.embedding_service import cosine_similarity, generate_embedding
from app.services.openai_client import (
    get_active_chat_model,
    get_active_provider,
    get_openai_client,
)

DIFFICULTY_DESCRIPTIONS: dict[int, str] = {
    1: "Foundational — verify core definitions, syntax, and simple intuition.",
    2: "Easy-Intermediate — test standard CS concepts and straightforward application.",
    3: "Intermediate — probe trade-offs, complexity analysis, and practical debugging.",
    4: "Hard — test edge cases, concurrency/scale, internals, and optimization.",
    5: "Staff/Research-level — deep internals, formal invariants, failure modes, and design trade-offs.",
}


def format_sse_event(event_name: str, data: dict[str, Any]) -> str:
    """Serialize a Server-Sent Event frame."""
    return f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def clamp_difficulty(current: int, adjustment: int) -> int:
    """Clamp adaptive interview difficulty strictly to [1, 5]."""
    return max(1, min(5, current + adjustment))


async def retrieve_relevant_cs_chunks(
    db: AsyncSession,
    query_embedding: Sequence[float],
    target_track: str,
    top_k: int | None = None,
    difficulty_center: Optional[int] = None,
) -> list[tuple[CSKnowledgeChunk, float]]:
    """
    Retrieve the closest CS knowledge chunks:
    - On PostgreSQL: uses native pgvector cosine distance operator (<=>).
    - On SQLite (no-Docker local mode): computes exact cosine distance via NumPy.
    """
    k = top_k or settings.RAG_TOP_K_CHUNKS

    if settings.is_postgres:
        distance_expr = CSKnowledgeChunk.embedding.cosine_distance(list(query_embedding))

        stmt = (
            select(CSKnowledgeChunk, distance_expr.label("distance"))
            .where(CSKnowledgeChunk.track.in_(["All", target_track]))
            .order_by(distance_expr.asc())
            .limit(k)
        )
        if difficulty_center is not None:
            stmt = stmt.where(
                CSKnowledgeChunk.difficulty.between(
                    max(1, difficulty_center - 1),
                    min(5, difficulty_center + 1),
                )
            )

        rows = (await db.execute(stmt)).all()

        # Fallback without track/difficulty filters if the knowledge base has sparse rows
        if not rows:
            fallback_stmt = (
                select(CSKnowledgeChunk, distance_expr.label("distance"))
                .order_by(distance_expr.asc())
                .limit(k)
            )
            rows = (await db.execute(fallback_stmt)).all()

        return [(row[0], float(row[1])) for row in rows]

    # SQLite portable fallback: exact cosine distance (1 - cosine_similarity) via NumPy
    stmt = select(CSKnowledgeChunk).where(
        CSKnowledgeChunk.track.in_(["All", target_track])
    )
    if difficulty_center is not None:
        stmt = stmt.where(
            CSKnowledgeChunk.difficulty.between(
                max(1, difficulty_center - 1),
                min(5, difficulty_center + 1),
            )
        )
    chunks = list((await db.execute(stmt)).scalars().all())
    if not chunks:
        chunks = list((await db.execute(select(CSKnowledgeChunk))).scalars().all())

    scored = [
        (chunk, 1.0 - cosine_similarity(query_embedding, chunk.embedding))
        for chunk in chunks
    ]
    scored.sort(key=lambda item: item[1])
    return scored[:k]


def _format_rag_context(chunks: Sequence[tuple[CSKnowledgeChunk, float]]) -> str:
    if not chunks:
        return "No external knowledge chunks retrieved yet. Draw on standard CS fundamentals."
    parts: list[str] = []
    for chunk, distance in chunks:
        parts.append(
            f"[{chunk.subject} | {chunk.topic} | L{chunk.difficulty} | dist={distance:.3f}]\n"
            f"{chunk.content}"
        )
    return "\n\n".join(parts)


def _summarize_resume(parsed_data: dict[str, Any]) -> str:
    skills = ", ".join(parsed_data.get("skills", [])[:25]) or "Not specified"
    projects = parsed_data.get("projects", [])[:3]
    project_lines = []
    for proj in projects:
        name = proj.get("name", "Project")
        stack = ", ".join(proj.get("tech_stack", [])[:6])
        summary = proj.get("summary", "")
        project_lines.append(f"- {name} ({stack}): {summary}")
    proj_block = "\n".join(project_lines) if project_lines else "- No projects listed"
    return f"Skills: {skills}\nProjects:\n{proj_block}"


def _build_interviewer_system_prompt(
    target_track: str,
    job_title: str,
    job_description: str,
    resume_summary: str,
    rag_context: str,
    difficulty: int,
    turn_number: int,
    max_turns: int,
) -> str:
    diff_desc = DIFFICULTY_DESCRIPTIONS.get(difficulty, DIFFICULTY_DESCRIPTIONS[3])
    style_note = (
        "Conduct a rigorous BARC/ISRO Scientific Officer style CS interview focusing on "
        "OS, DBMS, Computer Networks, COA, Algorithms, and theoretical precision."
        if "BARC" in target_track or "ISRO" in target_track
        else "Conduct a realistic product-company technical interview focusing on DSA, "
        "backend/systems engineering, candidate projects, and clean coding."
    )
    return (
        f"You are a Principal Software Engineer conducting a live mock technical interview "
        f"for the role '{job_title}' (Track: {target_track}).\n"
        f"{style_note}\n\n"
        f"Current Difficulty: Level {difficulty}/5 ({diff_desc}).\n"
        f"Question Turn: {turn_number} of {max_turns}.\n\n"
        f"Candidate Resume Summary:\n{resume_summary}\n\n"
        f"Job Description Context:\n{job_description[:2500]}\n\n"
        f"Relevant CS Knowledge Base Excerpts (use to sharpen technical accuracy):\n{rag_context}\n\n"
        "Guidelines:\n"
        "- Ask ONE clear, focused technical question per turn.\n"
        "- Never dump multiple unrelated sub-questions.\n"
        "- Acknowledge the candidate's previous answer briefly and constructively (1-2 sentences) "
        "before transitioning to the next deeper question.\n"
        "- Do NOT give away the full solution unless moving past the topic.\n"
        "- When appropriate (especially on turns 2-5), invite the candidate to write a short "
        "function, query, or pseudocode in the integrated code sandbox.\n"
        "- Keep tone sharp, encouraging, and realistic—like a senior engineer interviewer."
    )


async def generate_opening_question(
    target_track: str,
    job_title: str,
    job_description: str,
    parsed_resume: dict[str, Any],
    chunks: Sequence[tuple[CSKnowledgeChunk, float]],
    initial_difficulty: int,
    max_turns: int,
) -> tuple[str, str]:
    """Generate the opening technical question and its topic label."""
    if get_active_provider() == "demo":
        return get_demo_opening_question(target_track)

    client = get_openai_client()
    system_prompt = _build_interviewer_system_prompt(
        target_track=target_track,
        job_title=job_title,
        job_description=job_description,
        resume_summary=_summarize_resume(parsed_resume),
        rag_context=_format_rag_context(chunks),
        difficulty=initial_difficulty,
        turn_number=1,
        max_turns=max_turns,
    )

    completion = await client.chat.completions.create(
        model=get_active_chat_model(),
        temperature=0.55,
        max_tokens=320,
        messages=[
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": (
                    "Start the interview with a concise welcome (1 sentence) and your opening "
                    "technical question anchored in either the candidate's strongest project "
                    "or the most relevant core CS topic from the knowledge excerpts."
                ),
            },
        ],
    )
    question = (completion.choices[0].message.content or "").strip()
    topic = chunks[0][0].topic if chunks else f"{target_track} Fundamentals"
    return question, topic


async def evaluate_candidate_turn(
    target_track: str,
    question: str,
    answer: str,
    code_snippet: Optional[str],
    code_language: Optional[str],
    current_difficulty: int,
    rag_context: str,
    turn_number: int = 1,
) -> TurnEvaluation:
    """Silently evaluate a candidate's response using OpenAI Structured Outputs or Demo engine."""
    if get_active_provider() == "demo":
        return evaluate_turn_demo(
            target_track=target_track,
            turn_number=turn_number,
            answer=answer,
            code_snippet=code_snippet,
            current_difficulty=current_difficulty,
        )

    client = get_openai_client()
    code_section = (
        f"\nCandidate Code ({code_language or 'text'}):\n```{code_language or ''}\n{code_snippet}\n```"
        if code_snippet and code_snippet.strip()
        else "\nCandidate Code: (none submitted)"
    )

    completion = await client.beta.chat.completions.parse(
        model=get_active_chat_model(),
        temperature=0.15,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a calibrated technical interview evaluator. Grade the candidate's "
                    "answer rigorously on correctness, depth, clarity, edge-case awareness, and "
                    "code quality (if code was provided). "
                    "Return difficulty_adjustment as: "
                    "+1 if score >= 8 (strong mastery, escalate), "
                    "0 if score is 5-7 (solid, keep level), "
                    "-1 if score <= 4 (struggling, step down). "
                    "Also write a concise, accurate `model_answer` (3-6 sentences, plus short "
                    "complexity/SQL/pseudocode note when relevant) for the post-interview scorecard. "
                    f"Target track: {target_track}. Current difficulty: Level {current_difficulty}/5.\n"
                    f"Reference CS Context:\n{rag_context}"
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Interviewer Question:\n{question}\n\n"
                    f"Candidate Verbal/Text Answer:\n{answer}\n"
                    f"{code_section}"
                ),
            },
        ],
        response_format=StrictTurnEvaluation,
    )
    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise RuntimeError("OpenAI returned an empty TurnEvaluation.")
    return parsed.to_public()


async def stream_next_question(
    target_track: str,
    job_title: str,
    job_description: str,
    parsed_resume: dict[str, Any],
    rag_context: str,
    conversation_history: Sequence[dict[str, str]],
    evaluation: TurnEvaluation,
    new_difficulty: int,
    next_turn_number: int,
    max_turns: int,
) -> AsyncIterator[str]:
    """Stream the AI interviewer's next technical question token-by-token."""
    if get_active_provider() == "demo":
        async for token in stream_next_question_demo(
            target_track=target_track,
            next_turn_number=next_turn_number,
            evaluation=evaluation,
        ):
            yield token
        return

    client = get_openai_client()
    system_prompt = _build_interviewer_system_prompt(
        target_track=target_track,
        job_title=job_title,
        job_description=job_description,
        resume_summary=_summarize_resume(parsed_resume),
        rag_context=rag_context,
        difficulty=new_difficulty,
        turn_number=next_turn_number,
        max_turns=max_turns,
    )

    guidance = (
        f"Internal evaluator note (do NOT reveal numeric score directly):\n"
        f"- Depth assessment: {evaluation.technical_depth}\n"
        f"- Missing concepts: {', '.join(evaluation.missing_concepts) or 'None major'}\n"
        f"- Suggested next topic hint: {evaluation.next_topic_hint}\n"
        f"- Adjusted difficulty: Level {new_difficulty}/5\n\n"
        f"Give brief, sharp feedback on the previous answer and ask Turn {next_turn_number} "
        f"question seamlessly."
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    messages.extend(conversation_history)
    messages.append({"role": "system", "content": guidance})

    stream = await client.chat.completions.create(
        model=get_active_chat_model(),
        temperature=0.5,
        max_tokens=380,
        stream=True,
        messages=messages,
    )
    async for chunk in stream:
        delta = chunk.choices[0].delta.content if chunk.choices else None
        if delta:
            yield delta


async def generate_final_scorecard(
    target_track: str,
    job_title: str,
    messages: Sequence[InterviewMessage],
) -> FinalScorecard:
    """Generate the comprehensive FinalScorecard after all interview turns finish."""
    if get_active_provider() == "demo":
        return generate_final_scorecard_demo(target_track, messages)

    client = get_openai_client()

    transcript_lines: list[str] = []
    scores: list[int] = []
    for msg in messages:
        if msg.role == "assistant":
            transcript_lines.append(
                f"[Turn {msg.turn_number} | L{msg.difficulty_level} | Interviewer]: {msg.content}"
            )
        elif msg.role == "user":
            code_note = (
                f"\n  [Code ({msg.code_language or 'code'})]:\n{msg.code_snippet}"
                if msg.code_snippet
                else ""
            )
            eval_note = ""
            if msg.evaluation:
                ev = msg.evaluation
                scores.append(int(ev.get("score", 0)))
                eval_note = (
                    f"\n  [Eval]: score={ev.get('score')}/10, "
                    f"depth={ev.get('technical_depth')}, "
                    f"missing={ev.get('missing_concepts')}"
                )
            transcript_lines.append(
                f"[Turn {msg.turn_number} | Candidate]: {msg.content}{code_note}{eval_note}"
            )

    avg_hint = (sum(scores) / len(scores)) * 10.0 if scores else 50.0
    categories = (
        "CS Fundamentals (OS/DBMS/CN), Algorithms & Problem Solving, "
        "Code Quality & Complexity, System Thinking, Communication Clarity"
        if "BARC" in target_track or "ISRO" in target_track
        else "Data Structures & Algorithms, Core CS Fundamentals, "
        "Code Quality & Edge Cases, Backend / System Design, Communication Clarity"
    )

    completion = await client.beta.chat.completions.parse(
        model=get_active_chat_model(),
        temperature=0.2,
        messages=[
            {
                "role": "system",
                "content": (
                    f"You are a hiring committee chair preparing a candid, actionable post-interview "
                    f"scorecard for a {target_track} ({job_title}) candidate.\n"
                    f"Average calibrated turn score (0-100 scale): {avg_hint:.1f}. Keep overall_score "
                    f"grounded near this average.\n"
                    f"Score these exact categories (0-100): {categories}.\n"
                    "Provide 3-5 concrete strengths, 3-5 concrete weaknesses, and 4-7 specific, "
                    "searchable study topics the student should revise next."
                ),
            },
            {
                "role": "user",
                "content": "Full interview transcript and turn evaluations:\n\n"
                + "\n\n".join(transcript_lines),
            },
        ],
        response_format=StrictFinalScorecard,
    )
    parsed = completion.choices[0].message.parsed
    if parsed is None:
        raise RuntimeError("OpenAI returned an empty FinalScorecard.")
    return parsed.to_public()


async def build_rag_query_for_turn(
    db: AsyncSession,
    topic_hint: str,
    target_track: str,
    difficulty: int,
) -> list[tuple[CSKnowledgeChunk, float]]:
    """Retrieve fresh CS knowledge chunks targeted at the next question topic."""
    try:
        hint_embedding = await generate_embedding(f"{target_track}: {topic_hint}")
        return await retrieve_relevant_cs_chunks(
            db=db,
            query_embedding=hint_embedding,
            target_track=target_track,
            top_k=3,
            difficulty_center=difficulty,
        )
    except Exception:
        return []


def build_closing_message(scorecard: FinalScorecard) -> str:
    """Friendly closing message appended once the 6th turn completes."""
    return (
        f"That wraps up our technical interview! Thank you for thinking through every question "
        f"methodically. Your final readiness score is **{scorecard.overall_score:.1f}/100**. "
        f"I've generated your detailed Post-Interview Scorecard with category breakdowns, "
        f"model answers for every question, and targeted study topics—open it below to review."
    )


async def finalize_completed_session(
    db: AsyncSession,
    session_id: uuid.UUID,
) -> FinalScorecard:
    """Generate and persist FinalScorecard + closing message on a completed session."""
    stmt = (
        select(InterviewSession)
        .options(selectinload(InterviewSession.job_target))
        .where(InterviewSession.id == session_id)
    )
    session = (await db.execute(stmt)).scalar_one_or_none()
    if session is None:
        raise ValueError(f"InterviewSession {session_id} not found.")

    msg_stmt = (
        select(InterviewMessage)
        .where(InterviewMessage.session_id == session_id)
        .order_by(InterviewMessage.created_at.asc(), InterviewMessage.turn_number.asc())
    )
    messages = list((await db.execute(msg_stmt)).scalars().all())
    job_title = session.job_target.title if session.job_target else session.target_track

    scorecard = await generate_final_scorecard(
        target_track=session.target_track,
        job_title=job_title,
        messages=messages,
    )

    session.final_scorecard = scorecard.model_dump()
    session.status = "completed"
    session.completed_at = datetime.now(timezone.utc)

    closing_text = build_closing_message(scorecard)
    db.add(
        InterviewMessage(
            session_id=session.id,
            role="assistant",
            content=closing_text,
            turn_number=session.max_turns + 1,
            difficulty_level=session.current_difficulty,
            topic="Interview Wrap-up",
        )
    )
    await db.commit()
    return scorecard
