"""Hardened user authentication routes using stdlib scrypt + HS256 JWT.

Includes:
- Strict header alg=='HS256' verification (blocks 'alg: none' & confusion attacks)
- Expiration validation
- Per-IP sliding-window rate limiting on /register & /login
- Optional current-user dependency for multi-user row ownership while preserving Guest mode
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import auth_rate_limiter, get_client_ip
from app.db.models import User
from app.db.session import get_db

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("ascii"),
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${salt}${digest.hex()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or not stored_hash.startswith("scrypt$"):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 3:
        return False
    _, salt, expected_hex = parts
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("ascii"),
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return hmac.compare_digest(digest.hex(), expected_hex)


def create_access_token(user_id: str, email: str, full_name: str) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    exp = int(time.time()) + settings.JWT_EXPIRE_HOURS * 3600
    payload = _b64url_encode(
        json.dumps(
            {"sub": user_id, "email": email, "name": full_name, "exp": exp}
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(
        settings.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, object]:
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed token")
    header_b64, payload_b64, sig_b64 = parts

    # Explicitly validate header algorithm to prevent 'alg: none' attacks
    header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
    if header.get("alg") != "HS256":
        raise ValueError("Unsupported token algorithm")

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = _b64url_encode(
        hmac.new(
            settings.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
    )
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise ValueError("Invalid token signature")
    payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    if int(payload.get("exp", 0)) < int(time.time()):
        raise ValueError("Token expired")
    return payload


async def get_optional_user_id(
    authorization: Optional[str] = Header(default=None),
) -> Optional[uuid.UUID]:
    """Extract authenticated user UUID when Bearer token is provided; None in Guest mode."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    raw_token = authorization.split(" ", 1)[1].strip()
    try:
        claims = decode_access_token(raw_token)
        return uuid.UUID(str(claims["sub"]))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authorization token: {exc}",
        ) from exc


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    target_track: str = "Off-Campus SDE-1"


class LoginRequest(BaseModel):
    email: str
    password: str


class UserProfileResponse(BaseModel):
    id: str
    email: str
    full_name: str
    target_track: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileResponse


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    auth_rate_limiter.check(f"register:{get_client_ip(request)}")
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    existing = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        target_track=payload.target_track.strip() or "Off-Campus SDE-1",
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(str(user.id), user.email, user.full_name)
    return AuthResponse(
        access_token=token,
        user=UserProfileResponse(
            id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            target_track=user.target_track,
        ),
    )


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    auth_rate_limiter.check(f"login:{get_client_ip(request)}")
    email = payload.email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(str(user.id), user.email, user.full_name)
    return AuthResponse(
        access_token=token,
        user=UserProfileResponse(
            id=str(user.id),
            email=user.email,
            full_name=user.full_name,
            target_track=user.target_track,
        ),
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_me(
    authorization: Optional[str] = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token.")
    raw_token = authorization.split(" ", 1)[1].strip()
    try:
        claims = decode_access_token(raw_token)
        user_id = uuid.UUID(str(claims["sub"]))
    except Exception as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    return UserProfileResponse(
        id=str(user.id),
        email=user.email,
        full_name=user.full_name,
        target_track=user.target_track,
    )
