"""Live Python code execution route for the Interview Room Code Sandbox.

Note: Runs snippets in an isolated temp directory with a strict timeout and
output cap for local single-user interview practice. For multi-tenant public
deployments, replace subprocess execution with a sandboxed runner (e.g. Judge0).
"""

from __future__ import annotations

import asyncio
import subprocess
import sys
import tempfile
import time
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/code", tags=["Code Sandbox"])

_MAX_OUTPUT_CHARS = 8000
_TIMEOUT_SECONDS = 5.0


class CodeRunRequest(BaseModel):
    language: Literal["python", "cpp", "java", "sql"] = "python"
    code: str = Field(..., min_length=1, max_length=25000)


class CodeRunResponse(BaseModel):
    supported: bool
    language: str
    stdout: str = ""
    stderr: str = ""
    exit_code: int = 0
    timed_out: bool = False
    duration_ms: int = 0


def _truncate(text: str) -> str:
    if len(text) <= _MAX_OUTPUT_CHARS:
        return text
    return text[:_MAX_OUTPUT_CHARS] + "\n... [output truncated at 8 KB]"


def _execute_python_sync(code: str) -> CodeRunResponse:
    started = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="prepforge_run_") as tmpdir:
        try:
            completed = subprocess.run(
                [sys.executable, "-I", "-c", code],
                cwd=tmpdir,
                capture_output=True,
                text=True,
                timeout=_TIMEOUT_SECONDS,
                stdin=subprocess.DEVNULL,
            )
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language="python",
                stdout=_truncate(completed.stdout),
                stderr=_truncate(completed.stderr),
                exit_code=completed.returncode,
                timed_out=False,
                duration_ms=elapsed_ms,
            )
        except subprocess.TimeoutExpired as exc:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language="python",
                stdout=_truncate((exc.stdout or "") if isinstance(exc.stdout, str) else ""),
                stderr=f"Execution timed out after {_TIMEOUT_SECONDS:.0f}s.",
                exit_code=124,
                timed_out=True,
                duration_ms=elapsed_ms,
            )
        except Exception as exc:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return CodeRunResponse(
                supported=True,
                language="python",
                stdout="",
                stderr=str(exc),
                exit_code=1,
                timed_out=False,
                duration_ms=elapsed_ms,
            )


@router.post(
    "/run",
    response_model=CodeRunResponse,
    summary="Execute a Python snippet inside the Interview Code Sandbox",
)
async def run_code(payload: CodeRunRequest) -> CodeRunResponse:
    if payload.language != "python":
        label = {"cpp": "C++", "java": "Java", "sql": "SQL"}.get(
            payload.language, payload.language.upper()
        )
        return CodeRunResponse(
            supported=False,
            language=payload.language,
            stdout="",
            stderr=(
                f"Live execution supports Python locally. Your {label} "
                "snippet will still be evaluated by the AI interviewer when you submit your answer."
            ),
            exit_code=0,
            duration_ms=0,
        )
    return await asyncio.to_thread(_execute_python_sync, payload.code)
