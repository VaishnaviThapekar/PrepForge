"""Application settings with multi-provider AI (OpenAI, Gemini, Groq, Demo)."""

from functools import lru_cache
from typing import List, Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

AIProviderMode = Literal["auto", "demo", "openai", "gemini", "groq"]


class Settings(BaseSettings):
    """Centralized runtime configuration for the FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "PrepForge"
    APP_ENV: str = "development"
    DEBUG: bool = False

    # Database (SQLite zero-setup default; supports Neon/Supabase/local Postgres)
    DATABASE_URL: str = Field(
        default="sqlite+aiosqlite:///./local_prepforge.db",
        description="Async SQLAlchemy database URI (SQLite or PostgreSQL with asyncpg).",
    )

    # AI Provider selection: auto | demo | openai | gemini | groq
    AI_PROVIDER: AIProviderMode = Field(
        default="auto",
        description="auto picks the first configured API key, or falls back to demo mode.",
    )

    # Provider API keys (optional in demo/auto mode!)
    OPENAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    GROQ_API_KEY: str = ""

    # Provider chat models
    OPENAI_CHAT_MODEL: str = "gpt-4o-mini"
    GEMINI_CHAT_MODEL: str = "gemini-2.0-flash"
    GROQ_CHAT_MODEL: str = "llama-3.3-70b-versatile"

    # Embedding model (OpenAI text-embedding-3-small by default; local fallback otherwise)
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"
    EMBEDDING_DIMENSIONS: int = 1536

    # CORS settings
    CORS_ORIGINS: List[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    # Security / Auth (change JWT_SECRET in production!)
    JWT_SECRET: str = "prepforge-dev-secret-change-in-production-2026"
    JWT_EXPIRE_HOURS: int = 72

    # Code execution controls (disable local subprocess execution in public production)
    ALLOW_LOCAL_CODE_EXECUTION: bool = True
    JUDGE0_API_URL: str = ""
    JUDGE0_API_KEY: str = ""

    # Platform constraints
    MAX_UPLOAD_SIZE_MB: int = 10
    MAX_INTERVIEW_TURNS: int = 6
    INITIAL_DIFFICULTY: int = 3
    RAG_TOP_K_CHUNKS: int = 4

    @field_validator("DATABASE_URL")
    @classmethod
    def normalize_async_driver(cls, value: str) -> str:
        """Normalize sync DB URLs (including Neon/Supabase sslmode) for async SQLAlchemy."""
        url = value.strip()
        if url.startswith("sqlite://") and "+aiosqlite" not in url:
            return url.replace("sqlite://", "sqlite+aiosqlite://", 1)

        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+asyncpg://", 1)
        elif url.startswith("postgresql://") and "+asyncpg" not in url:
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)

        if url.startswith("postgresql+asyncpg://") and "?" in url:
            parts = urlsplit(url)
            params = []
            for key, val in parse_qsl(parts.query, keep_blank_values=True):
                if key == "sslmode":
                    params.append(("ssl", val))
                elif key == "channel_binding":
                    continue
                else:
                    params.append((key, val))
            url = urlunsplit(parts._replace(query=urlencode(params)))
        return url

    @field_validator("AI_PROVIDER", mode="before")
    @classmethod
    def normalize_provider(cls, value: str) -> str:
        if isinstance(value, str):
            lowered = value.strip().lower()
            if lowered in ("auto", "demo", "openai", "gemini", "groq"):
                return lowered
        return "auto"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | List[str]) -> List[str]:
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                import json

                return json.loads(stripped)
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value

    @staticmethod
    def _has_real_key(key: str) -> bool:
        k = (key or "").strip()
        return bool(k) and not any(
            k.startswith(prefix) for prefix in ("sk-your-", "your-", "AIza-your-", "gsk_your-")
        )

    @property
    def active_ai_provider(self) -> Literal["demo", "openai", "gemini", "groq"]:
        """Resolve the actual AI provider used at runtime."""
        mode = self.AI_PROVIDER
        if mode == "demo":
            return "demo"
        if mode == "openai" and self._has_real_key(self.OPENAI_API_KEY):
            return "openai"
        if mode == "gemini" and self._has_real_key(self.GEMINI_API_KEY):
            return "gemini"
        if mode == "groq" and self._has_real_key(self.GROQ_API_KEY):
            return "groq"
        if mode == "auto":
            if self._has_real_key(self.OPENAI_API_KEY):
                return "openai"
            if self._has_real_key(self.GEMINI_API_KEY):
                return "gemini"
            if self._has_real_key(self.GROQ_API_KEY):
                return "groq"
        return "demo"

    @property
    def active_chat_model(self) -> str:
        provider = self.active_ai_provider
        if provider == "openai":
            return self.OPENAI_CHAT_MODEL
        if provider == "gemini":
            return self.GEMINI_CHAT_MODEL
        if provider == "groq":
            return self.GROQ_CHAT_MODEL
        return "local-demo-engine"

    @property
    def is_demo_mode(self) -> bool:
        return self.active_ai_provider == "demo"

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def database_backend_label(self) -> str:
        return "postgresql+pgvector" if self.is_postgres else "sqlite+numpy"

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings singleton instance."""
    return Settings()


settings = get_settings()
