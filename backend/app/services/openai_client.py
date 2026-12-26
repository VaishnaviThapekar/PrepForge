"""Multi-provider AsyncOpenAI-compatible client factory (OpenAI, Gemini, Groq)."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from openai import AsyncOpenAI

from app.core.config import settings


class OpenAIConfigError(RuntimeError):
    """Raised when a live LLM operation is explicitly requested without an API key."""


@lru_cache
def _build_client(provider: str, api_key: str, base_url: str | None) -> AsyncOpenAI:
    if base_url:
        return AsyncOpenAI(api_key=api_key, base_url=base_url)
    return AsyncOpenAI(api_key=api_key)


def get_active_provider() -> Literal["demo", "openai", "gemini", "groq"]:
    return settings.active_ai_provider


def get_openai_client() -> AsyncOpenAI:
    """
    Return an AsyncOpenAI client pointed at the active provider:
    - openai: api.openai.com
    - gemini: generativelanguage.googleapis.com/v1beta/openai/
    - groq:   api.groq.com/openai/v1
    """
    provider = settings.active_ai_provider
    if provider == "openai":
        return _build_client("openai", settings.OPENAI_API_KEY, None)
    if provider == "gemini":
        return _build_client(
            "gemini",
            settings.GEMINI_API_KEY,
            "https://generativelanguage.googleapis.com/v1beta/openai/",
        )
    if provider == "groq":
        return _build_client(
            "groq",
            settings.GROQ_API_KEY,
            "https://api.groq.com/openai/v1",
        )
    raise OpenAIConfigError(
        "Running in Demo mode — no live API key configured. "
        "Set OPENAI_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY in backend/.env."
    )


def get_active_chat_model() -> str:
    return settings.active_chat_model
