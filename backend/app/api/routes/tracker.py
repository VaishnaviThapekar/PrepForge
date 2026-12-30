"""Kanban Job Application Tracker CRUD routes."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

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


@router.get("/applications", response_model=list[JobApplicationResponse])
async def list_applications(db: AsyncSession = Depends(get_db)) -> list[JobApplicationResponse]:
    rows = (
        await db.execute(select(JobApplication).order_by(JobApplication.updated_at.desc()))
    ).scalars().all()
    return [_to_response(r) for r in rows]


@router.post("/applications", response_model=JobApplicationResponse, status_code=status.HTTP_201_CREATED)
async def create_application(
    payload: JobApplicationCreate, db: AsyncSession = Depends(get_db)
) -> JobApplicationResponse:
    row = JobApplication(
        company=payload.company.strip(),
        role=payload.role.strip(),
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
    app_id: UUID, payload: JobApplicationUpdate, db: AsyncSession = Depends(get_db)
) -> JobApplicationResponse:
    row = await db.get(JobApplication, app_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(row, field, val)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


@router.delete("/applications/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(app_id: UUID, db: AsyncSession = Depends(get_db)) -> Response:
    row = await db.get(JobApplication, app_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    await db.delete(row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
