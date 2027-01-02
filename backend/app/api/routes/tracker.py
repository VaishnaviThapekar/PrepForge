"""Kanban Job Application Tracker CRUD routes with multi-user isolation & duplicate guard."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.auth import get_optional_user_id
from app.db.models import JobApplication
from app.db.session import get_db

router = APIRouter(prefix="/api/tracker", tags=["Job Tracker"])

StageLiteral = Literal["Saved", "Applied", "OA", "Technical", "HR", "Offer"]


class JobApplicationCreate(BaseModel):
    company: str = Field(..., min_length=1, max_length=255)
    role: str = Field(..., min_length=1, max_length=255)
    track: str = "Off-Campus SDE-1"
    stage: StageLiteral = "Saved"
    compensation: Optional[str] = None
    location: Optional[str] = None
    job_url: Optional[str] = None
    deadline: Optional[str] = None
    notes: Optional[str] = None


class JobApplicationUpdate(BaseModel):
    company: Optional[str] = None
    role: Optional[str] = None
    track: Optional[str] = None
    stage: Optional[StageLiteral] = None
    compensation: Optional[str] = None
    location: Optional[str] = None
    job_url: Optional[str] = None
    deadline: Optional[str] = None
    notes: Optional[str] = None


class JobApplicationResponse(BaseModel):
    id: UUID
    company: str
    role: str
    track: str
    stage: str
    compensation: Optional[str] = None
    location: Optional[str] = None
    job_url: Optional[str] = None
    deadline: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


def _to_response(row: JobApplication) -> JobApplicationResponse:
    return JobApplicationResponse(
        id=row.id,
        company=row.company,
        role=row.role,
        track=row.track,
        stage=row.stage,
        compensation=row.compensation,
        location=row.location,
        job_url=row.job_url,
        deadline=row.deadline,
        notes=row.notes,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _assert_owner(row: JobApplication, user_id: Optional[UUID]) -> None:
    """Prevent cross-user mutations when an authenticated user accesses another user's row."""
    if row.user_id is not None and user_id is not None and row.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this application.",
        )
    if row.user_id is not None and user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to access this application.",
        )


@router.get("/applications", response_model=list[JobApplicationResponse])
async def list_applications(
    user_id: Optional[UUID] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[JobApplicationResponse]:
    stmt = select(JobApplication).order_by(JobApplication.updated_at.desc())
    if user_id is not None:
        stmt = stmt.where(JobApplication.user_id == user_id)
    else:
        # Guest view only reads guest-scoped records (never leaks private user rows!)
        stmt = stmt.where(JobApplication.user_id.is_(None))
    rows = (await db.execute(stmt)).scalars().all()
    return [_to_response(r) for r in rows]


@router.post("/applications", response_model=JobApplicationResponse, status_code=status.HTTP_201_CREATED)
async def create_application(
    payload: JobApplicationCreate,
    allow_duplicate: bool = Query(default=False),
    user_id: Optional[UUID] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> JobApplicationResponse:
    company = payload.company.strip()
    role = payload.role.strip()

    if not allow_duplicate:
        dup_stmt = select(JobApplication).where(
            func.lower(JobApplication.company) == company.lower(),
            func.lower(JobApplication.role) == role.lower(),
        )
        dup_stmt = (
            dup_stmt.where(JobApplication.user_id == user_id)
            if user_id is not None
            else dup_stmt.where(JobApplication.user_id.is_(None))
        )
        existing = (await db.execute(dup_stmt)).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"'{company} — {role}' is already on your board (stage: {existing.stage}).",
            )

    row = JobApplication(
        user_id=user_id,
        company=company,
        role=role,
        track=payload.track.strip() or "Off-Campus SDE-1",
        stage=payload.stage,
        compensation=payload.compensation,
        location=payload.location,
        job_url=payload.job_url,
        deadline=payload.deadline,
        notes=payload.notes,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


@router.patch("/applications/{app_id}", response_model=JobApplicationResponse)
async def update_application(
    app_id: UUID,
    payload: JobApplicationUpdate,
    user_id: Optional[UUID] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> JobApplicationResponse:
    row = await db.get(JobApplication, app_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    _assert_owner(row, user_id)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(row, field, val)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


@router.delete("/applications/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(
    app_id: UUID,
    user_id: Optional[UUID] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> Response:
    row = await db.get(JobApplication, app_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    _assert_owner(row, user_id)
    await db.delete(row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
