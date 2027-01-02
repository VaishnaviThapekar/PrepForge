"""Hardened code execution route for the Interview Room Sandbox.

Security controls implemented:
- Production guard: local subprocess execution is disabled when APP_ENV=production
  unless ALLOW_LOCAL_CODE_EXECUTION=true or JUDGE0_API_URL is configured.
- Isolated environment: strips ALL server environment variables (API keys, JWT secret,
  DATABASE_URL) before spawning Python/Node.
- Static guardrails: blocks obvious high-risk OS/network/subprocess primitives in local mode.
- Resource limits: 5s wall timeout, 8 KB output cap, POSIX CPU/memory limits when supported.
- Per-IP rate limiting (20 req/min).
- Optional Judge0 CE proxy support via JUDGE0_API_URL for true multi-tenant sandboxing.
"""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from typing import Literal

import httpx
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import code_run_rate_limiter, get_client_ip

router = APIRouter(prefix="/api/code", tags=["Code Sandbox"])

_MAX_OUTPUT_CHARS = 8000
_TIMEOUT_SECONDS = 5.0
_MAX_MEMORY_BYTES = 192 * 1024 * 1024  # 192 MB soft limit on POSIX

SupportedLang = Literal[
    "python",
    "javascript",
    "cpp",
    "c",
    "java",
    "sql",
    "bash",
    "r",
    "plaintext",
]

LANG_LABELS: dict[str, str] = {
    "python": "Python",
    "javascript": "JavaScript",
    "cpp": "C++",
    "c": "C",
    "java": "Java",
    "sql": "SQL",
    "bash": "Bash",
    "r": "R",
    "plaintext": "Notes / Equations",
}

_JUDGE0_LANG_IDS: dict[str, int] = {
    "python": 71,
    "javascript": 63,
    "cpp": 54,
    "c": 50,
    "java": 62,
    "sql": 82,
    "bash": 46,
    "r": 80,
}

# Defense-in-depth static screening for local single-user mode (NOT a substitute for containers/Judge0)
_BLOCKED_PY_PATTERNS = re.compile(
    r"\b(?:subprocess|shutil|ctypes|socket|urllib|requests|httpx|ftplib|smtplib|pty|fcntl|signal|multiprocessing)\b"
    r"|\bos\.(?:system|popen|exec\w*|spawn\w*|remove|unlink|rmdir|environ|fork|kill)\b"
    r"|\bopen\s*\("
    r"|\b__import__\s*\(",
    re.IGNORECASE,
)

_BLOCKED_JS_PATTERNS = re.compile(
    r"\b(?:child_process|fs|net|http|https|dgram|tls|cluster|worker_threads)\b"
    r"|\bprocess\.(?:env|exit|kill|binding|dlopen)\b"
    r"|\bglobalThis\.process\b",
    re.IGNORECASE,
)


class CodeRunRequest(BaseModel):
    language: SupportedLang = "python"
    code: str = Field(..., min_length=1, max_length=25000)


class CodeRunResponse(BaseModel):
    supported: bool
    language: str
    stdout: str = ""
    stderr: str = ""
    exit_code: int = 0
    timed_out: bool = False
    duration_ms: int = 0
    runner: str = "local"


def _truncate(text: str) -> str:
    if len(text) <= _MAX_OUTPUT_CHARS:
        return text
    return text[:_MAX_OUTPUT_CHARS] + "\n... [output truncated at 8 KB]"


def _minimal_env() -> dict[str, str]:
    """Return a clean minimal environment with ZERO secrets leaked."""
    env: dict[str, str] = {
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONNOUSERSITE": "1",
        "NO_COLOR": "1",
    }
    if os.name == "nt":
        for key in ("SYSTEMROOT", "WINDIR"):
            val = os.environ.get(key)
            if val:
                env[key] = val
    else:
        env["PATH"] = "/usr/local/bin:/usr/bin:/bin"
    return env


def _apply_posix_limits() -> None:
    """Apply CPU and address-space limits on Linux/macOS child processes."""
    try:
        import resource  # POSIX only

        resource.setrlimit(resource.RLIMIT_CPU, (4, 5))
        resource.setrlimit(resource.RLIMIT_AS, (_MAX_MEMORY_BYTES, _MAX_MEMORY_BYTES))
    except Exception:
        pass


def check_local_safety(language: str, code: str) -> str | None:
    """Return a rejection reason if code matches restricted OS/env/network patterns."""
    if language == "python" and _BLOCKED_PY_PATTERNS.search(code):
        return (
            "Blocked in local sandbox: file I/O, network, OS command, and process-env "
            "APIs are disabled for security. Configure JUDGE0_API_URL for full sandboxing."
        )
    if language == "javascript" and _BLOCKED_JS_PATTERNS.search(code):
        return (
            "Blocked in local sandbox: fs, child_process, network, and process.env "
            "APIs are disabled for security. Configure JUDGE0_API_URL for full sandboxing."
        )
    return None


def _execute_cmd_sync(cmd: list[str], language: str) -> CodeRunResponse:
    started = time.perf_counter()
    popen_kwargs: dict[str, object] = {}
    if os.name != "nt":
        popen_kwargs["preexec_fn"] = _apply_posix_limits

    with tempfile.TemporaryDirectory(prefix="prepforge_run_") as tmpdir:
        try:
            completed = subprocess.run(
                cmd,
                cwd=tmpdir,
                env=_minimal_env(),
                capture_output=True,
                text=True,
                timeout=_TIMEOUT_SECONDS,
                stdin=subprocess.DEVNULL,
                **popen_kwargs,  # type: ignore[arg-type]
            )
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language=language,
                stdout=_truncate(completed.stdout),
                stderr=_truncate(completed.stderr),
                exit_code=completed.returncode,
                timed_out=False,
                duration_ms=elapsed_ms,
                runner="local-isolated",
            )
        except subprocess.TimeoutExpired as exc:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language=language,
                stdout=_truncate((exc.stdout or "") if isinstance(exc.stdout, str) else ""),
                stderr=f"Execution timed out after {_TIMEOUT_SECONDS:.0f}s.",
                exit_code=124,
                timed_out=True,
                duration_ms=elapsed_ms,
                runner="local-isolated",
            )
        except Exception as exc:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language=language,
                stdout="",
                stderr=str(exc),
                exit_code=1,
                timed_out=False,
                duration_ms=elapsed_ms,
                runner="local-isolated",
            )


async def _run_via_judge0(language: str, code: str) -> CodeRunResponse:
    lang_id = _JUDGE0_LANG_IDS.get(language)
    if not lang_id:
        return CodeRunResponse(
            supported=False,
            language=language,
            stderr=f"{LANG_LABELS.get(language, language)} is evaluated by the AI reviewer on submit.",
            runner="judge0",
        )
    headers = {"Content-Type": "application/json"}
    if settings.JUDGE0_API_KEY:
        headers["X-RapidAPI-Key"] = settings.JUDGE0_API_KEY
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            f"{settings.JUDGE0_API_URL.rstrip('/')}/submissions?base64_encoded=false&wait=true",
            headers=headers,
            json={"source_code": code, "language_id": lang_id, "cpu_time_limit": 5},
        )
        resp.raise_for_status()
        data = resp.json()
    stdout = _truncate(data.get("stdout") or "")
    stderr = _truncate(data.get("stderr") or data.get("compile_output") or "")
    status_id = int((data.get("status") or {}).get("id", 3))
    timed_out = status_id == 5
    exit_code = 0 if status_id == 3 else (124 if timed_out else 1)
    ms = int(float(data.get("time") or 0) * 1000)
    return CodeRunResponse(
        supported=True,
        language=language,
        stdout=stdout,
        stderr=stderr,
        exit_code=exit_code,
        timed_out=timed_out,
        duration_ms=ms,
        runner="judge0",
    )


@router.post(
    "/run",
    response_model=CodeRunResponse,
    summary="Execute Python/JS (isolated local) or multi-language (Judge0 CE) snippets",
)
async def run_code(payload: CodeRunRequest, request: Request) -> CodeRunResponse:
    code_run_rate_limiter.check(get_client_ip(request))

    if settings.JUDGE0_API_URL:
        try:
            return await _run_via_judge0(payload.language, payload.code)
        except Exception as exc:
            return CodeRunResponse(
                supported=True,
                language=payload.language,
                stderr=f"Judge0 sandbox request failed: {exc}",
                exit_code=1,
                runner="judge0",
            )

    if settings.APP_ENV.lower() == "production" and not settings.ALLOW_LOCAL_CODE_EXECUTION:
        return CodeRunResponse(
            supported=False,
            language=payload.language,
            stderr="Local code execution is disabled in production. Configure JUDGE0_API_URL for sandboxed runs.",
            runner="disabled",
        )

    blocked_reason = check_local_safety(payload.language, payload.code)
    if blocked_reason:
        return CodeRunResponse(
            supported=True,
            language=payload.language,
            stderr=blocked_reason,
            exit_code=126,
            runner="blocked",
        )

    if payload.language == "python":
        return await asyncio.to_thread(
            _execute_cmd_sync, [sys.executable, "-I", "-S", "-c", payload.code], "python"
        )

    if payload.language == "javascript":
        node_bin = shutil.which("node")
        if node_bin:
            return await asyncio.to_thread(
                _execute_cmd_sync,
                [node_bin, "--max-old-space-size=128", "-e", payload.code],
                "javascript",
            )

    label = LANG_LABELS.get(payload.language, payload.language.upper())
    return CodeRunResponse(
        supported=False,
        language=payload.language,
        stdout="",
        stderr=(
            f"Live execution supports Python and JavaScript locally. Your {label} "
            "content will still be evaluated by the AI interviewer when you submit your answer."
        ),
        exit_code=0,
        duration_ms=0,
        runner="info",
    )
