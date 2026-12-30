"""Behavioral / HR STAR Evaluator route (Situation, Task, Action, Result)."""

from __future__ import annotations

import re

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.openai_client import get_active_chat_model, get_active_provider, get_openai_client

router = APIRouter(prefix="/api/star", tags=["Behavioral STAR"])


class StarEvalRequest(BaseModel):
    prompt: str = Field(..., min_length=5, max_length=2000)
    answer: str = Field(..., min_length=15, max_length=8000)
    target_role: str = "Off-Campus SDE-1"


class StarEvalResponse(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    situation_score: int = Field(..., ge=0, le=25)
    task_score: int = Field(..., ge=0, le=25)
    action_score: int = Field(..., ge=0, le=25)
    result_score: int = Field(..., ge=0, le=25)
    strengths: list[str]
    gaps: list[str]
    improved_answer: str


_SITUATION_CUES = ("when", "during", "while", "context", "at my", "in our", "last year", "semester", "internship", "project")
_TASK_CUES = ("goal", "needed to", "responsible", "assigned", "task", "objective", "challenge", "deadline", "target")
_ACTION_CUES = ("i built", "i led", "i designed", "i analyzed", "i refactored", "i implemented", "i coordinated", "i proposed", "i debugged", "created", "automated", "negotiated")
_RESULT_CUES = ("%", "reduced", "increased", "improved", "saved", "result", "outcome", "achieved", "cut", "delivered", "on time", "faster", "latency", "revenue", "score")


def evaluate_star_heuristic(prompt: str, answer: str, target_role: str) -> StarEvalResponse:
    lower = answer.lower()
    words = len(answer.split())

    def score_dim(cues: tuple[str, ...], bonus_numeric: bool = False) -> int:
        hits = sum(1 for c in cues if c in lower)
        base = min(22, 6 + hits * 5)
        if bonus_numeric and re.search(r"\d", answer):
            base += 3
        if words >= 85:
            base = min(25, base + 2)
        return max(4, min(25, base))

    s_score = score_dim(_SITUATION_CUES)
    t_score = score_dim(_TASK_CUES)
    a_score = score_dim(_ACTION_CUES)
    r_score = score_dim(_RESULT_CUES, bonus_numeric=True)
    overall = s_score + t_score + a_score + r_score

    strengths: list[str] = []
    gaps: list[str] = []
    if s_score >= 16:
        strengths.append("Clear Situation context establishes when and where the story occurred.")
    else:
        gaps.append("Situation: Briefly anchor the timeframe, team size, and technical/business setting in 1–2 sentences.")

    if t_score >= 16:
        strengths.append("Task/ownership is stated clearly with a concrete goal or constraint.")
    else:
        gaps.append("Task: Explicitly state YOUR specific responsibility and why the problem mattered.")

    if a_score >= 16:
        strengths.append("Strong first-person Action verbs ('I built/analyzed/led') show individual ownership.")
    else:
        gaps.append("Action: Replace vague 'we worked on' phrases with 2–3 concrete steps YOU executed.")

    if r_score >= 18:
        strengths.append("Measurable Result makes your impact credible and memorable.")
    else:
        gaps.append("Result: Quantify the outcome (e.g., '% faster', 'hours saved', 'bugs eliminated', or stakeholder feedback).")

    if not strengths:
        strengths.append("Solid starting draft — adding structure and numbers will elevate this quickly.")

    improved = (
        f"[Situation] During a time-sensitive {target_role} project facing tight constraints, "
        f"[Task] I took ownership of resolving the core bottleneck so our team could hit the milestone cleanly. "
        f"[Action] I diagnosed the root cause systematically, aligned stakeholders on the simplest high-impact fix, "
        f"and executed it step-by-step with validation checks. "
        f"[Result] As a result, we delivered on schedule, improved key quality/efficiency metrics by [X%], "
        f"and documented the playbook so the team avoided repeat issues."
    )
    return StarEvalResponse(
        overall_score=overall,
        situation_score=s_score,
        task_score=t_score,
        action_score=a_score,
        result_score=r_score,
        strengths=strengths,
        gaps=gaps,
        improved_answer=improved,
    )


@router.post("/evaluate", response_model=StarEvalResponse)
async def evaluate_star(payload: StarEvalRequest) -> StarEvalResponse:
    if get_active_provider() == "demo":
        return evaluate_star_heuristic(payload.prompt, payload.answer, payload.target_role)

    try:
        client = get_openai_client()
        completion = await client.beta.chat.completions.parse(
            model=get_active_chat_model(),
            temperature=0.25,
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"You are a senior hiring manager evaluating a behavioral answer for a {payload.target_role} role. "
                        "Score each STAR dimension strictly out of 25 (sum = overall_score out of 100), list strengths, "
                        "specific gaps, and provide a concise, stronger rewritten STAR answer."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Question: {payload.prompt}\n\nCandidate Answer:\n{payload.answer}",
                },
            ],
            response_format=StarEvalResponse,
        )
        parsed = completion.choices[0].message.parsed
        if parsed is not None:
            return parsed
    except Exception:
        pass
    return evaluate_star_heuristic(payload.prompt, payload.answer, payload.target_role)
