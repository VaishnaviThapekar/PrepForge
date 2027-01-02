"""Coding Assessment Engine with visible & hidden test cases + isolated execution."""

from __future__ import annotations

import asyncio
import json
import sys
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.api.routes.code_runner import _execute_cmd_sync, check_local_safety
from app.core.config import settings
from app.core.security import code_run_rate_limiter, get_client_ip

router = APIRouter(prefix="/api/assessments", tags=["Coding Assessments"])


class CodingTestCase(BaseModel):
    input_repr: str
    expected: str
    hidden: bool = False


class CodingChallenge(BaseModel):
    id: str
    title: str
    difficulty: Literal["Easy", "Medium", "Hard"]
    track: str
    prompt: str
    function_name: str
    starter_python: str
    target_time_complexity: str
    target_space_complexity: str
    visible_tests: list[CodingTestCase]


_CHALLENGES: list[tuple[CodingChallenge, list[CodingTestCase]]] = [
    (
        CodingChallenge(
            id="two-sum",
            title="Two Sum Indices",
            difficulty="Easy",
            track="Off-Campus SDE-1",
            prompt="Return the pair of 0-based indices [i, j] such that nums[i] + nums[j] == target (assume exactly one solution).",
            function_name="two_sum",
            starter_python="def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n    return []\n",
            target_time_complexity="O(n)",
            target_space_complexity="O(n)",
            visible_tests=[
                CodingTestCase(input_repr="([2, 7, 11, 15], 9)", expected="[0, 1]"),
                CodingTestCase(input_repr="([3, 2, 4], 6)", expected="[1, 2]"),
            ],
        ),
        [
            CodingTestCase(input_repr="([2, 7, 11, 15], 9)", expected="[0, 1]"),
            CodingTestCase(input_repr="([3, 2, 4], 6)", expected="[1, 2]"),
            CodingTestCase(input_repr="([3, 3], 6)", expected="[0, 1]", hidden=True),
            CodingTestCase(input_repr="([-3, 4, 3, 90], 0)", expected="[0, 2]", hidden=True),
        ],
    ),
    (
        CodingChallenge(
            id="valid-parens",
            title="Valid Parentheses",
            difficulty="Easy",
            track="Off-Campus SDE-1",
            prompt="Given a string containing '(', ')', '{', '}', '[', ']', return True iff brackets close in valid LIFO order.",
            function_name="is_valid",
            starter_python="def is_valid(s):\n    stack = []\n    pairs = {')': '(', ']': '[', '}': '{'}\n    for ch in s:\n        if ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n        else:\n            stack.append(ch)\n    return not stack\n",
            target_time_complexity="O(n)",
            target_space_complexity="O(n)",
            visible_tests=[
                CodingTestCase(input_repr="('()[]{}',)", expected="True"),
                CodingTestCase(input_repr="('(]',)", expected="False"),
            ],
        ),
        [
            CodingTestCase(input_repr="('()[]{}',)", expected="True"),
            CodingTestCase(input_repr="('(]',)", expected="False"),
            CodingTestCase(input_repr="('{[()]}',)", expected="True", hidden=True),
            CodingTestCase(input_repr="('(((',)", expected="False", hidden=True),
        ],
    ),
    (
        CodingChallenge(
            id="top-k-freq",
            title="Top K Frequent Elements",
            difficulty="Medium",
            track="Backend Engineer",
            prompt="Return the k most frequent integers sorted in descending frequency order.",
            function_name="top_k_frequent",
            starter_python="def top_k_frequent(nums, k):\n    counts = {}\n    for x in nums:\n        counts[x] = counts.get(x, 0) + 1\n    return [x for x, _ in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:k]]\n",
            target_time_complexity="O(n log n) or O(n)",
            target_space_complexity="O(n)",
            visible_tests=[
                CodingTestCase(input_repr="([1, 1, 1, 2, 2, 3], 2)", expected="[1, 2]"),
            ],
        ),
        [
            CodingTestCase(input_repr="([1, 1, 1, 2, 2, 3], 2)", expected="[1, 2]"),
            CodingTestCase(input_repr="([4], 1)", expected="[4]", hidden=True),
            CodingTestCase(input_repr="([5, 5, 6, 6, 6, 7], 1)", expected="[6]", hidden=True),
        ],
    ),
]


class AssessmentSubmitRequest(BaseModel):
    code: str = Field(..., min_length=5, max_length=25000)


class TestCaseResult(BaseModel):
    label: str
    hidden: bool
    passed: bool
    expected: Optional[str] = None
    actual: Optional[str] = None


class AssessmentSubmitResponse(BaseModel):
    challenge_id: str
    passed: int
    total: int
    all_passed: bool
    duration_ms: int
    error: Optional[str] = None
    results: list[TestCaseResult]
    target_time_complexity: str
    target_space_complexity: str


@router.get("/challenges", response_model=list[CodingChallenge])
async def list_challenges() -> list[CodingChallenge]:
    return [c for c, _ in _CHALLENGES]


@router.post("/challenges/{challenge_id}/submit", response_model=AssessmentSubmitResponse)
async def submit_challenge(
    challenge_id: str,
    payload: AssessmentSubmitRequest,
    request: Request,
) -> AssessmentSubmitResponse:
    code_run_rate_limiter.check(get_client_ip(request))
    pair = next(((c, t) for c, t in _CHALLENGES if c.id == challenge_id), None)
    if pair is None:
        raise HTTPException(status_code=404, detail="Challenge not found.")
    challenge, tests = pair

    if settings.APP_ENV.lower() == "production" and not settings.ALLOW_LOCAL_CODE_EXECUTION:
        raise HTTPException(
            status_code=503,
            detail="Local assessment runner disabled in production. Configure JUDGE0_API_URL.",
        )

    blocked = check_local_safety("python", payload.code)
    if blocked:
        return AssessmentSubmitResponse(
            challenge_id=challenge.id,
            passed=0,
            total=len(tests),
            all_passed=False,
            duration_ms=0,
            error=blocked,
            results=[],
            target_time_complexity=challenge.target_time_complexity,
            target_space_complexity=challenge.target_space_complexity,
        )

    # Build isolated test harness serializing JSON results to stdout
    harness_cases = [
        {"args_expr": tc.input_repr, "expected": tc.expected, "hidden": tc.hidden}
        for tc in tests
    ]
    harness = (
        payload.code
        + "\nimport json\n"
        + f"_CASES = json.loads({repr(json.dumps(harness_cases))})\n"
        + "_OUT = []\n"
        + "for _i, _c in enumerate(_CASES):\n"
        + "    try:\n"
        + f"        _res = {challenge.function_name}(*eval(_c['args_expr'], {{'__builtins__': {{}}}}))\n"
        + "        _act = repr(_res)\n"
        + "        _OUT.append({'i': _i + 1, 'hidden': _c['hidden'], 'ok': _act == _c['expected'], 'actual': _act, 'expected': _c['expected']})\n"
        + "    except Exception as _e:\n"
        + "        _OUT.append({'i': _i + 1, 'hidden': _c['hidden'], 'ok': False, 'actual': str(_e), 'expected': _c['expected']})\n"
        + "print('__RESULT__' + json.dumps(_OUT))\n"
    )
    run = await asyncio.to_thread(
        _execute_cmd_sync, [sys.executable, "-I", "-S", "-c", harness], "python"
    )
    marker = "__RESULT__"
    if marker not in run.stdout:
        return AssessmentSubmitResponse(
            challenge_id=challenge.id,
            passed=0,
            total=len(tests),
            all_passed=False,
            duration_ms=run.duration_ms,
            error=run.stderr or "Submission failed to produce test output.",
            results=[],
            target_time_complexity=challenge.target_time_complexity,
            target_space_complexity=challenge.target_space_complexity,
        )
    raw_json = run.stdout.split(marker, 1)[1].strip().splitlines()[0]
    parsed = json.loads(raw_json)
    results = [
        TestCaseResult(
            label=f"Test #{item['i']}" + (" (Hidden)" if item["hidden"] else ""),
            hidden=bool(item["hidden"]),
            passed=bool(item["ok"]),
            expected=None if item["hidden"] else str(item["expected"]),
            actual=None if item["hidden"] else str(item["actual"]),
        )
        for item in parsed
    ]
    passed_cnt = sum(1 for r in results if r.passed)
    return AssessmentSubmitResponse(
        challenge_id=challenge.id,
        passed=passed_cnt,
        total=len(results),
        all_passed=passed_cnt == len(results),
        duration_ms=run.duration_ms,
        error=None,
        results=results,
        target_time_complexity=challenge.target_time_complexity,
        target_space_complexity=challenge.target_space_complexity,
    )
