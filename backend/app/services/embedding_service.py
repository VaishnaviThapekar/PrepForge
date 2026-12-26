"""Embeddings service supporting OpenAI, Gemini, and deterministic local 1536-dim vectors."""

from __future__ import annotations

import hashlib
import math
import re
from typing import Sequence

import numpy as np

from app.core.config import settings
from app.services.openai_client import get_active_provider, get_openai_client

_MAX_EMBEDDING_CHARS = 24000
_TOKEN_RE = re.compile(r"[a-zA-Z0-9\+\#\.]{2,}")


def _prepare_text(text: str) -> str:
    normalized = " ".join(text.strip().split())
    if not normalized:
        return "empty"
    return normalized[:_MAX_EMBEDDING_CHARS]


def generate_local_embedding(text: str, dims: int | None = None) -> list[float]:
    """
    Generate a deterministic, L2-normalized signed-hash bag-of-tokens embedding.
    Used automatically in Demo mode and Groq mode (since Groq doesn't host embeddings)
    so cosine similarity and pgvector storage work identically with zero network calls.
    """
    target_dims = dims or settings.EMBEDDING_DIMENSIONS
    vec = np.zeros(target_dims, dtype=np.float32)
    tokens = _TOKEN_RE.findall(text.lower())
    if not tokens:
        return vec.tolist()

    # Include unigrams and bigrams for richer semantic overlap
    features: list[tuple[str, float]] = [(tok, 1.0) for tok in tokens]
    for i in range(len(tokens) - 1):
        features.append((f"{tokens[i]}_{tokens[i + 1]}", 0.65))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        val = int.from_bytes(digest, "little")
        idx = val % target_dims
        sign = 1.0 if ((val >> 32) & 1) == 0 else -1.0
        vec[idx] += sign * weight

    # Log-dampen high-frequency tokens (sublinear TF)
    vec = np.sign(vec) * np.log1p(np.abs(vec))
    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    return vec.tolist()


def _fit_dimensions(vector: list[float], target_dims: int) -> list[float]:
    """Pad or truncate provider vectors (e.g. Gemini 768-dim) cleanly to target_dims."""
    if len(vector) == target_dims:
        return vector
    if len(vector) > target_dims:
        arr = np.asarray(vector[:target_dims], dtype=np.float32)
    else:
        arr = np.zeros(target_dims, dtype=np.float32)
        arr[: len(vector)] = np.asarray(vector, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm > 0.0 and not math.isnan(norm):
        arr /= norm
    return arr.tolist()


async def generate_embedding(text: str) -> list[float]:
    """Generate a 1536-dim embedding using active provider or deterministic local fallback."""
    provider = get_active_provider()
    cleaned = _prepare_text(text)

    if provider in ("demo", "groq"):
        return generate_local_embedding(cleaned)

    try:
        client = get_openai_client()
        if provider == "gemini":
            response = await client.embeddings.create(
                model=settings.GEMINI_EMBEDDING_MODEL,
                input=cleaned,
            )
            return _fit_dimensions(
                response.data[0].embedding, settings.EMBEDDING_DIMENSIONS
            )

        response = await client.embeddings.create(
            model=settings.OPENAI_EMBEDDING_MODEL,
            input=cleaned,
            dimensions=settings.EMBEDDING_DIMENSIONS,
        )
        return _fit_dimensions(
            response.data[0].embedding, settings.EMBEDDING_DIMENSIONS
        )
    except Exception:
        # Graceful fallback so interviews/resume studio stay responsive if embedding quota fails
        return generate_local_embedding(cleaned)


async def generate_embeddings_batch(texts: Sequence[str]) -> list[list[float]]:
    """Generate embeddings for multiple texts in a single batched call or locally."""
    if not texts:
        return []
    provider = get_active_provider()
    cleaned = [_prepare_text(t) for t in texts]

    if provider in ("demo", "groq"):
        return [generate_local_embedding(t) for t in cleaned]

    try:
        client = get_openai_client()
        if provider == "gemini":
            response = await client.embeddings.create(
                model=settings.GEMINI_EMBEDDING_MODEL,
                input=cleaned,
            )
        else:
            response = await client.embeddings.create(
                model=settings.OPENAI_EMBEDDING_MODEL,
                input=cleaned,
                dimensions=settings.EMBEDDING_DIMENSIONS,
            )
        ordered = sorted(response.data, key=lambda item: item.index)
        return [
            _fit_dimensions(item.embedding, settings.EMBEDDING_DIMENSIONS)
            for item in ordered
        ]
    except Exception:
        return [generate_local_embedding(t) for t in cleaned]


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity in [-1.0, 1.0] between two equal-length vectors."""
    a = np.asarray(vec_a, dtype=np.float64)
    b = np.asarray(vec_b, dtype=np.float64)

    if a.shape != b.shape:
        raise ValueError(f"Vector shape mismatch: {a.shape} vs {b.shape}")

    norm_a = float(np.linalg.norm(a))
    norm_b = float(np.linalg.norm(b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0

    score = float(np.dot(a, b) / (norm_a * norm_b))
    return max(-1.0, min(1.0, score))
