"""Live code execution route for the Interview Room Code & Notes Sandbox.

Executes Python (and JavaScript via Node.js if installed) locally with a strict
5-second timeout and 8 KB output cap. Other languages & structured notes are
accepted and forwarded cleanly to the AI interviewer on submit.
"""

from __future__ import annotations

import asyncio
import shutil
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


def _truncate(text: str) -> str:
    if len(text) <= _MAX_OUTPUT_CHARS:
        return text
    return text[:_MAX_OUTPUT_CHARS] + "\n... [output truncated at 8 KB]"


def _execute_cmd_sync(cmd: list[str], language: str) -> CodeRunResponse:
    started = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="prepforge_run_") as tmpdir:
        try:
            completed = subprocess.run(
                cmd,
                cwd=tmpdir,
                capture_output=True,
                text=True,
                timeout=_TIMEOUT_SECONDS,
                stdin=subprocess.DEVNULL,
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
            )


@router.post(
    "/run",
    response_model=CodeRunResponse,
    summary="Execute Python or JavaScript snippets inside the Interview Sandbox",
)
async def run_code(payload: CodeRunRequest) -> CodeRunResponse:
    if payload.language == "python":
        return await asyncio.to_thread(
            _execute_cmd_sync, [sys.executable, "-I", "-c", payload.code], "python"
        )

    if payload.language == "javascript":
        node_bin = shutil.which("node")
        if node_bin:
            return await asyncio.to_thread(
                _execute_cmd_sync, [node_bin, "-e", payload.code], "javascript"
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
    )
