"""Progress Analytics & Streak aggregation route for the Dashboard."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import InterviewSession, JobApplication, JobTarget, ResumeAnalysis
from app.db.session import get_db

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


class RoadmapDay(BaseModel):
    day: int
    focus_area: str
    task: str
    duration_minutes: int
    priority: Literal["High", "Medium", "Reinforce"]


class PlacementMetrics(BaseModel):
    total_applications: int = 0
    stage_counts: dict[str, int] = Field(default_factory=dict)
    oa_conversion_pct: float = 0.0
    interview_conversion_pct: float = 0.0
    offer_rate_pct: float = 0.0
    upcoming_deadlines: list[dict[str, str]] = Field(default_factory=list)


class DailyActivityPoint(BaseModel):
    date: str
    count: int
    analyses: int
    interviews: int


class ScoreTrendPoint(BaseModel):
    date: str
    label: str
    kind: Literal["interview", "resume"]
    score: float
    track: str


class TrackBreakdownItem(BaseModel):
    track: str
    analyses: int
    interviews: int
    avg_match_score: Optional[float] = None
    avg_interview_score: Optional[float] = None


class AnalyticsSummaryResponse(BaseModel):
    total_analyses: int = 0
    total_sessions: int = 0
    completed_sessions: int = 0
    avg_match_score: Optional[float] = None
    avg_interview_score: Optional[float] = None
    best_interview_score: Optional[float] = None
    current_streak_days: int = 0
    longest_streak_days: int = 0
    active_days_last_30: int = 0
    daily_activity: list[DailyActivityPoint] = Field(default_factory=list)
    score_trend: list[ScoreTrendPoint] = Field(default_factory=list)
    track_breakdown: list[TrackBreakdownItem] = Field(default_factory=list)
    category_averages: dict[str, int] = Field(default_factory=dict)
    placement: PlacementMetrics = Field(default_factory=PlacementMetrics)


def _to_date(dt: Optional[datetime]) -> Optional[date]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.date()
    return dt.astimezone(timezone.utc).date()


def compute_streaks(active_dates: set[date], today: Optional[date] = None) -> tuple[int, int]:
    """Compute (current_streak_days, longest_streak_days) from a set of active UTC dates."""
    if not active_dates:
        return 0, 0

    ref = today or datetime.now(timezone.utc).date()
    sorted_days = sorted(active_dates)

    # Longest consecutive run
    longest = 1
    run = 1
    for i in range(1, len(sorted_days)):
        if (sorted_days[i] - sorted_days[i - 1]).days == 1:
            run += 1
            longest = max(longest, run)
        else:
            run = 1

    # Current streak counts backwards from today (or yesterday if not active yet today)
    anchor = ref if ref in active_dates else (ref - timedelta(days=1))
    current = 0
    cursor = anchor
    while cursor in active_dates:
        current += 1
        cursor -= timedelta(days=1)

    return current, longest


@router.get(
    "/summary",
    response_model=AnalyticsSummaryResponse,
    summary="Compute progress metrics, streaks, 12-week heatmap, and score trends",
)
async def get_analytics_summary(
    db: AsyncSession = Depends(get_db),
) -> AnalyticsSummaryResponse:
    analyses = list(
        (
            await db.execute(
                select(ResumeAnalysis).order_by(ResumeAnalysis.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    sessions = list(
        (
            await db.execute(
                select(InterviewSession).order_by(InterviewSession.created_at.asc())
            )
        )
        .scalars()
        .all()
    )

    # Lazy lookup of job_target tracks safely via session query without lazy-load errors
    from app.db.models import JobTarget

    target_map = {
        row.id: row.target_track
        for row in (await db.execute(select(JobTarget))).scalars().all()
    }

    today = datetime.now(timezone.utc).date()
    analyses_by_day: dict[date, int] = defaultdict(int)
    interviews_by_day: dict[date, int] = defaultdict(int)
    active_dates: set[date] = set()

    match_scores: list[float] = []
    interview_scores: list[float] = []
    score_trend: list[ScoreTrendPoint] = []
    cat_totals: dict[str, list[int]] = defaultdict(list)

    track_stats: dict[str, dict[str, list[float] | int]] = defaultdict(
        lambda: {"analyses": 0, "interviews": 0, "match_scores": [], "interview_scores": []}
    )

    for a in analyses:
        d = _to_date(a.created_at)
        if d:
            analyses_by_day[d] += 1
            active_dates.add(d)
        track = target_map.get(a.job_target_id, "Off-Campus SDE-1")
        match_scores.append(float(a.match_score))
        track_stats[track]["analyses"] = int(track_stats[track]["analyses"]) + 1  # type: ignore[arg-type]
        track_stats[track]["match_scores"].append(float(a.match_score))  # type: ignore[union-attr]
        score_trend.append(
            ScoreTrendPoint(
                date=d.isoformat() if d else today.isoformat(),
                label=d.strftime("%b %d") if d else "Today",
                kind="resume",
                score=round(float(a.match_score), 1),
                track=track,
            )
        )

    completed_count = 0
    for s in sessions:
        d = _to_date(s.completed_at or s.created_at)
        if d:
            interviews_by_day[d] += 1
            active_dates.add(d)
        track = s.target_track
        track_stats[track]["interviews"] = int(track_stats[track]["interviews"]) + 1  # type: ignore[arg-type]

        if s.status == "completed" and s.final_scorecard:
            completed_count += 1
            raw_overall = s.final_scorecard.get("overall_score")
            if raw_overall is not None:
                val = float(raw_overall)
                interview_scores.append(val)
                track_stats[track]["interview_scores"].append(val)  # type: ignore[union-attr]
                score_trend.append(
                    ScoreTrendPoint(
                        date=d.isoformat() if d else today.isoformat(),
                        label=d.strftime("%b %d") if d else "Today",
                        kind="interview",
                        score=round(val, 1),
                        track=track,
                    )
                )
            for cat, score in (s.final_scorecard.get("category_scores") or {}).items():
                try:
                    cat_totals[str(cat)].append(int(score))
                except (TypeError, ValueError):
                    continue

    # Build 12-week (84-day) daily activity heatmap ending today
    daily_activity: list[DailyActivityPoint] = []
    start_day = today - timedelta(days=83)
    for offset in range(84):
        day = start_day + timedelta(days=offset)
        a_cnt = analyses_by_day.get(day, 0)
        i_cnt = interviews_by_day.get(day, 0)
        daily_activity.append(
            DailyActivityPoint(
                date=day.isoformat(),
                count=a_cnt + i_cnt,
                analyses=a_cnt,
                interviews=i_cnt,
            )
        )

    current_streak, longest_streak = compute_streaks(active_dates, today=today)
    cutoff_30 = today - timedelta(days=29)
    active_last_30 = sum(1 for d in active_dates if d >= cutoff_30)

    # Ensure all 3 core tracks always appear in clean consistent order
    canonical_tracks = ["Off-Campus SDE-1", "BARC/ISRO CS", "Backend Engineer"]
    for t in track_stats:
        if t not in canonical_tracks:
            canonical_tracks.append(t)

    track_breakdown: list[TrackBreakdownItem] = []
    for t in canonical_tracks:
        st = track_stats.get(t)
        if not st:
            track_breakdown.append(
                TrackBreakdownItem(track=t, analyses=0, interviews=0)
            )
            continue
        ms: list[float] = st["match_scores"]  # type: ignore[assignment]
        ins: list[float] = st["interview_scores"]  # type: ignore[assignment]
        track_breakdown.append(
            TrackBreakdownItem(
                track=t,
                analyses=int(st["analyses"]),  # type: ignore[arg-type]
                interviews=int(st["interviews"]),  # type: ignore[arg-type]
                avg_match_score=round(sum(ms) / len(ms), 1) if ms else None,
                avg_interview_score=round(sum(ins) / len(ins), 1) if ins else None,
            )
        )

    category_averages = {
        cat: int(round(sum(vals) / len(vals)))
        for cat, vals in cat_totals.items()
        if vals
    }

    # Placement intelligence conversion rates from JobApplication Kanban
    apps = list((await db.execute(select(JobApplication))).scalars().all())
    stage_counts: dict[str, int] = {
        s: 0 for s in ("Saved", "Applied", "OA", "Technical", "HR", "Offer")
    }
    upcoming_deadlines: list[dict[str, str]] = []
    for app_row in apps:
        if app_row.stage in stage_counts:
            stage_counts[app_row.stage] += 1
        if app_row.deadline and app_row.stage not in ("Offer",):
            upcoming_deadlines.append(
                {
                    "company": app_row.company,
                    "role": app_row.role,
                    "stage": app_row.stage,
                    "deadline": app_row.deadline,
                }
            )
    applied_total = sum(
        stage_counts[s] for s in ("Applied", "OA", "Technical", "HR", "Offer")
    )
    oa_plus = sum(stage_counts[s] for s in ("OA", "Technical", "HR", "Offer"))
    interview_plus = sum(stage_counts[s] for s in ("Technical", "HR", "Offer"))
    offers = stage_counts["Offer"]
    denom = max(1, applied_total)

    placement = PlacementMetrics(
        total_applications=len(apps),
        stage_counts=stage_counts,
        oa_conversion_pct=round((oa_plus / denom) * 100.0, 1) if applied_total else 0.0,
        interview_conversion_pct=round((interview_plus / denom) * 100.0, 1) if applied_total else 0.0,
        offer_rate_pct=round((offers / denom) * 100.0, 1) if applied_total else 0.0,
        upcoming_deadlines=upcoming_deadlines[:6],
    )

    return AnalyticsSummaryResponse(
        total_analyses=len(analyses),
        total_sessions=len(sessions),
        completed_sessions=completed_count,
        avg_match_score=round(sum(match_scores) / len(match_scores), 1)
        if match_scores
        else None,
        avg_interview_score=round(sum(interview_scores) / len(interview_scores), 1)
        if interview_scores
        else None,
        best_interview_score=round(max(interview_scores), 1)
        if interview_scores
        else None,
        current_streak_days=current_streak,
        longest_streak_days=longest_streak,
        active_days_last_30=active_last_30,
        daily_activity=daily_activity,
        score_trend=score_trend[-24:],
        track_breakdown=track_breakdown,
        category_averages=category_averages,
        placement=placement,
    )


def build_adaptive_roadmap(
    category_averages: dict[str, int],
    weak_topics: list[str],
    track: str = "Off-Campus SDE-1",
) -> list[RoadmapDay]:
    """Generate a prioritized 7-day study roadmap from weakest competencies."""
    ranked_cats = sorted(category_averages.items(), key=lambda kv: kv[1])
    fallback_areas = [
        ("Core Fundamentals", "Revise 10 flashcards & explain 3 definitions aloud in PrepForge Practice Hub"),
        ("Problem Solving & Code", "Solve 2 timed problems in the sandbox and state time/space complexity"),
        ("System / Architecture Depth", "Sketch 1 complete block diagram on the Interview Whiteboard"),
        ("Behavioral STAR Stories", "Draft & grade 2 STAR responses in HR STAR Lab with quantified outcomes"),
        ("Aptitude & Screening", "Complete 1 timed 60s/Q Quantitative + Logical drill in Prep Lab"),
        ("Resume Tailoring", "Refine 3 resume bullets with metrics and re-export your ATS PDF"),
        ("Full Mock Simulation", f"Run a complete 6-turn Hands-Free mock interview for {track}"),
    ]

    roadmap: list[RoadmapDay] = []
    for day in range(1, 8):
        if day <= len(ranked_cats):
            cat, avg = ranked_cats[day - 1]
            priority: Literal["High", "Medium", "Reinforce"] = (
                "High" if avg < 65 else ("Medium" if avg < 80 else "Reinforce")
            )
            topic_note = f" (focus: {weak_topics[day - 1]})" if day - 1 < len(weak_topics) else ""
            roadmap.append(
                RoadmapDay(
                    day=day,
                    focus_area=cat,
                    task=f"Target weak competency ({avg}/100){topic_note}: drill concepts, review model answers & practice 1 live turn.",
                    duration_minutes=45 if priority == "High" else 30,
                    priority=priority,
                )
            )
        else:
            area, task = fallback_areas[day - 1]
            roadmap.append(
                RoadmapDay(
                    day=day,
                    focus_area=area,
                    task=task,
                    duration_minutes=35,
                    priority="High" if day in (1, 7) else "Medium",
                )
            )
    return roadmap


@router.get(
    "/roadmap",
    response_model=list[RoadmapDay],
    summary="Generate an adaptive 7-day learning roadmap from weak scorecard competencies",
)
async def get_adaptive_roadmap(
    track: str = "Off-Campus SDE-1",
    db: AsyncSession = Depends(get_db),
) -> list[RoadmapDay]:
    sessions = list(
        (
            await db.execute(
                select(InterviewSession)
                .where(InterviewSession.status == "completed")
                .order_by(InterviewSession.completed_at.desc())
                .limit(10)
            )
        )
        .scalars()
        .all()
    )
    cat_totals: dict[str, list[int]] = defaultdict(list)
    weak_topics: list[str] = []
    for s in sessions:
        sc = s.final_scorecard or {}
        for k, v in (sc.get("category_scores") or {}).items():
            try:
                cat_totals[str(k)].append(int(v))
            except (TypeError, ValueError):
                continue
        for t in (sc.get("study_topics") or []):
            if t not in weak_topics:
                weak_topics.append(str(t))

    avgs = {k: int(round(sum(v) / len(v))) for k, v in cat_totals.items() if v}
    return build_adaptive_roadmap(avgs, weak_topics, track=track)
