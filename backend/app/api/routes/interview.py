"""Mock Interview API routes with pgvector RAG and SSE streaming."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.models import InterviewMessage, InterviewSession, JobTarget, Resume
from app.db.session import AsyncSessionLocal, get_db
from app.schemas.ai_outputs import FinalScorecard, TurnEvaluation
from app.schemas.api import (
    InterviewMessageResponse,
    InterviewSessionDetailResponse,
    InterviewSessionSummary,
    InterviewStartRequest,
    InterviewStartResponse,
    InterviewTurnRequest,
    QuestionReviewItem,
    RetrievedChunkPreview,
    ScorecardDetailResponse,
)
from app.services.embedding_service import generate_embedding
from app.services.interview_engine import (
    _format_rag_context,
    build_closing_message,
    build_rag_query_for_turn,
    clamp_difficulty,
    evaluate_candidate_turn,
    finalize_completed_session,
    format_sse_event,
    generate_opening_question,
    retrieve_relevant_cs_chunks,
    stream_next_question,
)
from app.services.openai_client import OpenAIConfigError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/interview", tags=["Mock Interview"])


def _message_to_schema(msg: InterviewMessage) -> InterviewMessageResponse:
    return InterviewMessageResponse(
        id=msg.id,
        role=msg.role,
        content=msg.content,
        code_snippet=msg.code_snippet,
        code_language=msg.code_language,
        turn_number=msg.turn_number,
        difficulty_level=msg.difficulty_level,
        topic=msg.topic,
        evaluation=TurnEvaluation.model_validate(msg.evaluation) if msg.evaluation else None,
        model_answer=msg.model_answer,
        created_at=msg.created_at,
    )


@router.post(
    "/start",
    response_model=InterviewStartResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Initialize an interview session with pgvector RAG and opening question",
)
async def start_interview(
    payload: InterviewStartRequest,
    db: AsyncSession = Depends(get_db),
) -> InterviewStartResponse:
    resume = await db.get(Resume, payload.resume_id)
    if resume is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found.",
        )

    job_target = await db.get(JobTarget, payload.job_target_id)
    if job_target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job target not found.",
        )

    initial_difficulty = payload.initial_difficulty or settings.INITIAL_DIFFICULTY

    try:
        # Use stored JD embedding for pgvector <=> cosine distance search, or compute it
        query_embedding = (
            list(job_target.embedding)
            if job_target.embedding is not None
            else await generate_embedding(
                f"{job_target.target_track}\n{job_target.job_description}"
            )
        )
        retrieved_chunks = await retrieve_relevant_cs_chunks(
            db=db,
            query_embedding=query_embedding,
            target_track=job_target.target_track,
            top_k=settings.RAG_TOP_K_CHUNKS,
            difficulty_center=initial_difficulty,
        )

        opening_question, opening_topic = await generate_opening_question(
            target_track=job_target.target_track,
            job_title=job_target.title,
            job_description=job_target.job_description,
            parsed_resume=resume.parsed_data or {},
            chunks=retrieved_chunks,
            initial_difficulty=initial_difficulty,
            max_turns=settings.MAX_INTERVIEW_TURNS,
        )
    except OpenAIConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Failed to start interview session")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to start interview session: {exc}",
        ) from exc

    session = InterviewSession(
        resume_id=resume.id,
        job_target_id=job_target.id,
        target_track=job_target.target_track,
        status="active",
        current_difficulty=initial_difficulty,
        current_turn=1,
        max_turns=settings.MAX_INTERVIEW_TURNS,
        retrieved_chunk_ids=[str(chunk.id) for chunk, _ in retrieved_chunks],
    )
    db.add(session)
    await db.flush()

    opening_msg = InterviewMessage(
        session_id=session.id,
        role="assistant",
        content=opening_question,
        turn_number=1,
        difficulty_level=initial_difficulty,
        topic=opening_topic,
    )
    db.add(opening_msg)
    await db.commit()
    await db.refresh(session)
    await db.refresh(opening_msg)

    return InterviewStartResponse(
        session_id=session.id,
        resume_id=resume.id,
        job_target_id=job_target.id,
        target_track=session.target_track,
        current_difficulty=session.current_difficulty,
        current_turn=session.current_turn,
        max_turns=session.max_turns,
        status=session.status,
        opening_question=opening_question,
        opening_message_id=opening_msg.id,
        retrieved_chunks=[
            RetrievedChunkPreview(
                id=chunk.id,
                subject=chunk.subject,
                topic=chunk.topic,
                difficulty=chunk.difficulty,
                distance=round(dist, 4),
            )
            for chunk, dist in retrieved_chunks
        ],
        created_at=session.created_at,
    )


@router.get(
    "/sessions",
    response_model=list[InterviewSessionSummary],
    summary="List recent interview sessions for the dashboard",
)
async def list_interview_sessions(
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
) -> list[InterviewSessionSummary]:
    stmt = (
        select(InterviewSession)
        .options(selectinload(InterviewSession.job_target))
        .order_by(InterviewSession.created_at.desc())
        .limit(min(max(limit, 1), 100))
    )
    sessions = (await db.execute(stmt)).scalars().all()
    return [
        InterviewSessionSummary(
            session_id=s.id,
            resume_id=s.resume_id,
            job_target_id=s.job_target_id,
            job_title=s.job_target.title if s.job_target else s.target_track,
            target_track=s.target_track,
            status=s.status,
            current_difficulty=s.current_difficulty,
            current_turn=s.current_turn,
            max_turns=s.max_turns,
            overall_score=(
                float(s.final_scorecard.get("overall_score"))
                if s.final_scorecard and s.final_scorecard.get("overall_score") is not None
                else None
            ),
            created_at=s.created_at,
            completed_at=s.completed_at,
        )
        for s in sessions
    ]


@router.get(
    "/{session_id}",
    response_model=InterviewSessionDetailResponse,
    summary="Fetch full interview session state and message transcript",
)
async def get_interview_session(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> InterviewSessionDetailResponse:
    stmt = (
        select(InterviewSession)
        .options(
            selectinload(InterviewSession.job_target),
            selectinload(InterviewSession.messages),
        )
        .where(InterviewSession.id == session_id)
    )
    session = (await db.execute(stmt)).scalar_one_or_none()
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found.",
        )

    scorecard = (
        FinalScorecard.model_validate(session.final_scorecard)
        if session.final_scorecard
        else None
    )
    return InterviewSessionDetailResponse(
        session_id=session.id,
        resume_id=session.resume_id,
        job_target_id=session.job_target_id,
        job_title=session.job_target.title if session.job_target else session.target_track,
        target_track=session.target_track,
        status=session.status,
        current_difficulty=session.current_difficulty,
        current_turn=session.current_turn,
        max_turns=session.max_turns,
        messages=[_message_to_schema(m) for m in session.messages],
        final_scorecard=scorecard,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )


@router.post(
    "/{session_id}/turn",
    summary="Submit candidate answer, evaluate silently, adapt difficulty, and stream next question",
)
async def submit_interview_turn(
    session_id: UUID,
    payload: InterviewTurnRequest,
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    stmt = (
        select(InterviewSession)
        .options(
            selectinload(InterviewSession.resume),
            selectinload(InterviewSession.job_target),
            selectinload(InterviewSession.messages),
        )
        .where(InterviewSession.id == session_id)
    )
    session = (await db.execute(stmt)).scalar_one_or_none()
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found.",
        )
    if session.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This interview session is already completed. View the scorecard instead.",
        )

    # Identify the latest interviewer question being answered
    last_assistant_msg = next(
        (m for m in reversed(session.messages) if m.role == "assistant"),
        None,
    )
    current_turn = session.current_turn
    current_difficulty = session.current_difficulty
    max_turns = session.max_turns
    last_question_text = (
        last_assistant_msg.content
        if last_assistant_msg
        else "Introduce one of your core technical projects."
    )

    # Snapshot read-only fields before returning StreamingResponse
    target_track = session.target_track
    job_title = session.job_target.title if session.job_target else target_track
    job_description = session.job_target.job_description if session.job_target else ""
    parsed_resume = session.resume.parsed_data if session.resume else {}

    # Build clean conversation history for the streaming follow-up call
    history: list[dict[str, str]] = []
    for m in session.messages:
        if m.role in ("assistant", "user"):
            content = m.content
            if m.role == "user" and m.code_snippet:
                content += f"\n\nSubmitted Code ({m.code_language or 'code'}):\n```{m.code_language or ''}\n{m.code_snippet}\n```"
            history.append({"role": m.role, "content": content})

    user_content_for_llm = payload.answer.strip()
    if payload.code_snippet and payload.code_snippet.strip():
        lang = payload.code_language or "code"
        user_content_for_llm += (
            f"\n\nSubmitted Code ({lang}):\n```{lang}\n{payload.code_snippet.strip()}\n```"
        )
    history.append({"role": "user", "content": user_content_for_llm})

    # Retrieve context for evaluating the just-answered question
    eval_chunks = await build_rag_query_for_turn(
        db=db,
        topic_hint=last_assistant_msg.topic if last_assistant_msg and last_assistant_msg.topic else last_question_text[:200],
        target_track=target_track,
        difficulty=current_difficulty,
    )
    eval_rag_context = _format_rag_context(eval_chunks)

    async def event_stream() -> AsyncIterator[str]:
        async with AsyncSessionLocal() as stream_db:
            try:
                # Step 1: Silent LLM evaluation via OpenAI Structured Outputs
                evaluation = await evaluate_candidate_turn(
                    target_track=target_track,
                    question=last_question_text,
                    answer=payload.answer.strip(),
                    code_snippet=payload.code_snippet,
                    code_language=payload.code_language,
                    current_difficulty=current_difficulty,
                    rag_context=eval_rag_context,
                    turn_number=current_turn,
                )

                new_difficulty = clamp_difficulty(
                    current_difficulty, evaluation.difficulty_adjustment
                )
                is_final_turn = current_turn >= max_turns
                next_turn_number = current_turn if is_final_turn else current_turn + 1

                # Step 2: Persist candidate answer + evaluation and update difficulty
                db_session = await stream_db.get(InterviewSession, session_id)
                if db_session is None:
                    yield format_sse_event("error", {"message": "Session disappeared."})
                    return

                user_msg = InterviewMessage(
                    session_id=session_id,
                    role="user",
                    content=payload.answer.strip(),
                    code_snippet=payload.code_snippet.strip()
                    if payload.code_snippet and payload.code_snippet.strip()
                    else None,
                    code_language=payload.code_language
                    if payload.code_snippet and payload.code_snippet.strip()
                    else None,
                    turn_number=current_turn,
                    difficulty_level=current_difficulty,
                    topic=last_assistant_msg.topic if last_assistant_msg else None,
                    evaluation=evaluation.model_dump(),
                    model_answer=evaluation.model_answer,
                )
                stream_db.add(user_msg)
                db_session.current_difficulty = new_difficulty
                db_session.current_turn = next_turn_number
                await stream_db.commit()

                # Notify frontend immediately about evaluation & adapted difficulty
                yield format_sse_event(
                    "evaluation",
                    {
                        "turn_number": current_turn,
                        "evaluation": evaluation.model_dump(),
                        "previous_difficulty": current_difficulty,
                        "current_difficulty": new_difficulty,
                        "current_turn": next_turn_number,
                        "max_turns": max_turns,
                        "is_final_turn": is_final_turn,
                    },
                )

                # Step 3A: If turn 6 finished, generate & save FinalScorecard
                if is_final_turn:
                    scorecard = await finalize_completed_session(stream_db, session_id)
                    closing = build_closing_message(scorecard)
                    # Stream closing remark smoothly so UX stays consistent
                    words = closing.split(" ")
                    for idx, word in enumerate(words):
                        token = word if idx == 0 else f" {word}"
                        yield format_sse_event("token", {"token": token})

                    yield format_sse_event(
                        "scorecard",
                        {
                            "session_id": str(session_id),
                            "scorecard": scorecard.model_dump(),
                        },
                    )
                    yield format_sse_event(
                        "done",
                        {
                            "status": "completed",
                            "current_difficulty": new_difficulty,
                            "current_turn": max_turns,
                            "max_turns": max_turns,
                        },
                    )
                    return

                # Step 3B: Otherwise retrieve targeted RAG context & stream next question
                next_chunks = await build_rag_query_for_turn(
                    db=stream_db,
                    topic_hint=evaluation.next_topic_hint,
                    target_track=target_track,
                    difficulty=new_difficulty,
                )
                next_rag_context = _format_rag_context(next_chunks)
                next_topic = (
                    next_chunks[0][0].topic
                    if next_chunks
                    else evaluation.next_topic_hint[:100]
                )

                yield format_sse_event(
                    "meta",
                    {
                        "turn_number": next_turn_number,
                        "difficulty_level": new_difficulty,
                        "topic": next_topic,
                    },
                )

                collected_tokens: list[str] = []
                async for token in stream_next_question(
                    target_track=target_track,
                    job_title=job_title,
                    job_description=job_description,
                    parsed_resume=parsed_resume,
                    rag_context=next_rag_context,
                    conversation_history=history,
                    evaluation=evaluation,
                    new_difficulty=new_difficulty,
                    next_turn_number=next_turn_number,
                    max_turns=max_turns,
                ):
                    collected_tokens.append(token)
                    yield format_sse_event("token", {"token": token})

                full_next_question = "".join(collected_tokens).strip()
                assistant_msg = InterviewMessage(
                    session_id=session_id,
                    role="assistant",
                    content=full_next_question,
                    turn_number=next_turn_number,
                    difficulty_level=new_difficulty,
                    topic=next_topic,
                )
                stream_db.add(assistant_msg)
                await stream_db.commit()
                await stream_db.refresh(assistant_msg)

                yield format_sse_event(
                    "done",
                    {
                        "status": "active",
                        "message_id": str(assistant_msg.id),
                        "current_difficulty": new_difficulty,
                        "current_turn": next_turn_number,
                        "max_turns": max_turns,
                        "topic": next_topic,
                    },
                )
            except OpenAIConfigError as exc:
                yield format_sse_event("error", {"message": str(exc)})
            except Exception as exc:
                logger.exception("Error while streaming interview turn %s", session_id)
                yield format_sse_event(
                    "error", {"message": f"Interview turn failed: {exc}"}
                )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get(
    "/{session_id}/scorecard",
    response_model=ScorecardDetailResponse,
    summary="Fetch FinalScorecard and question-by-question review with model answers",
)
async def get_interview_scorecard(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> ScorecardDetailResponse:
    stmt = (
        select(InterviewSession)
        .options(
            selectinload(InterviewSession.job_target),
            selectinload(InterviewSession.messages),
        )
        .where(InterviewSession.id == session_id)
    )
    session = (await db.execute(stmt)).scalar_one_or_none()
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Interview session not found.",
        )

    # Allow graceful on-demand finalization if all turns were answered but scorecard wasn't saved
    if not session.final_scorecard:
        user_turns = [m for m in session.messages if m.role == "user"]
        if len(user_turns) == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No answers submitted yet. Complete the interview before viewing the scorecard.",
            )
        scorecard = await finalize_completed_session(db, session.id)
        await db.refresh(session)
    else:
        scorecard = FinalScorecard.model_validate(session.final_scorecard)

    # Pair each assistant question with the subsequent candidate answer by turn number
    questions_by_turn: dict[int, InterviewMessage] = {}
    answers_by_turn: dict[int, InterviewMessage] = {}
    for msg in session.messages:
        if msg.role == "assistant" and 1 <= msg.turn_number <= session.max_turns:
            questions_by_turn[msg.turn_number] = msg
        elif msg.role == "user":
            answers_by_turn[msg.turn_number] = msg

    reviews: list[QuestionReviewItem] = []
    for turn in sorted(answers_by_turn.keys()):
        q_msg = questions_by_turn.get(turn)
        a_msg = answers_by_turn[turn]
        ev = TurnEvaluation.model_validate(a_msg.evaluation) if a_msg.evaluation else None
        reviews.append(
            QuestionReviewItem(
                turn_number=turn,
                difficulty_level=a_msg.difficulty_level,
                topic=a_msg.topic or (q_msg.topic if q_msg else None),
                question=q_msg.content if q_msg else f"Question {turn}",
                user_answer=a_msg.content,
                code_snippet=a_msg.code_snippet,
                code_language=a_msg.code_language,
                evaluation=ev,
                model_answer=a_msg.model_answer or (ev.model_answer if ev else ""),
            )
        )

    return ScorecardDetailResponse(
        session_id=session.id,
        target_track=session.target_track,
        job_title=session.job_target.title if session.job_target else session.target_track,
        status=session.status,
        total_turns=len(reviews),
        final_scorecard=scorecard,
        reviews=reviews,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )
