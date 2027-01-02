"""Fast zero-API-key smoke tests for PrepForge FastAPI backend.

Run directly with:
    python -m unittest discover -s tests -v
or with pytest:
    pytest -v
"""

from __future__ import annotations

import asyncio
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient

from app.api.routes.analytics import compute_streaks
from app.api.routes.auth import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.api.routes.star_evaluator import evaluate_star_heuristic
from app.core.config import Settings
from app.main import app
from app.services.demo_engine import (
    DEMO_QUESTION_BANKS,
    analyze_resume_demo,
    evaluate_turn_demo,
    generate_final_scorecard_demo,
    get_demo_opening_question,
)
from app.services.embedding_service import cosine_similarity, generate_local_embedding
from app.services.resume_pdf_generator import (
    ResumeBuilderPayload,
    ResumeEducationItem,
    ResumeExperienceItem,
    ResumeProjectItem,
    generate_ats_resume_pdf,
)


class ConfigAndEmbeddingTests(unittest.TestCase):
    def test_database_url_normalization(self) -> None:
        s_sqlite = Settings(DATABASE_URL="sqlite:///./tmp.db")
        self.assertEqual(s_sqlite.DATABASE_URL, "sqlite+aiosqlite:///./tmp.db")
        self.assertTrue(s_sqlite.is_sqlite)

        s_neon = Settings(
            DATABASE_URL="postgres://u:p@ep-test.neon.tech/neondb?sslmode=require&channel_binding=require"
        )
        self.assertEqual(
            s_neon.DATABASE_URL,
            "postgresql+asyncpg://u:p@ep-test.neon.tech/neondb?ssl=require",
        )
        self.assertTrue(s_neon.is_postgres)

    def test_provider_resolution(self) -> None:
        self.assertEqual(
            Settings(AI_PROVIDER="auto", OPENAI_API_KEY="", GEMINI_API_KEY="", GROQ_API_KEY="").active_ai_provider,
            "demo",
        )
        self.assertEqual(
            Settings(AI_PROVIDER="auto", OPENAI_API_KEY="", GEMINI_API_KEY="AIzaTestKey123").active_ai_provider,
            "gemini",
        )
        self.assertEqual(
            Settings(AI_PROVIDER="auto", OPENAI_API_KEY="", GEMINI_API_KEY="", GROQ_API_KEY="gsk_TestKey123").active_ai_provider,
            "groq",
        )
        self.assertEqual(
            Settings(AI_PROVIDER="demo", OPENAI_API_KEY="sk-RealKey123").active_ai_provider,
            "demo",
        )

    def test_local_embedding_and_cosine_similarity(self) -> None:
        v1 = generate_local_embedding("PostgreSQL MVCC B+ tree indexing")
        v2 = generate_local_embedding("PostgreSQL MVCC B+ tree indexing")
        v3 = generate_local_embedding("Concrete slump ratio IS 456 beams")
        self.assertEqual(len(v1), 1536)
        self.assertAlmostEqual(cosine_similarity(v1, v2), 1.0, places=5)
        self.assertLess(cosine_similarity(v1, v3), 0.9)


class DomainEngineTests(unittest.TestCase):
    def test_all_10_tracks_complete_6_turn_bank(self) -> None:
        self.assertEqual(len(DEMO_QUESTION_BANKS), 10)
        for track, bank in DEMO_QUESTION_BANKS.items():
            with self.subTest(track=track):
                self.assertEqual(len(bank), 6)
                q, topic = get_demo_opening_question(track)
                self.assertTrue(q and topic)
                ev = evaluate_turn_demo(track, 1, " ".join(bank[0]["keywords"][:3]), None, 3)
                self.assertGreaterEqual(ev.score, 1)
                self.assertLessEqual(ev.score, 10)
                sc = generate_final_scorecard_demo(track, [])
                self.assertEqual(len(sc.category_scores), 5)

    def test_demo_resume_analysis_non_cs_track(self) -> None:
        _, _, _, res = analyze_resume_demo(
            "Skills: STM32, Verilog, KiCad, Embedded C\n- Built PID motor controller on STM32.",
            "Looking for ECE engineer with RTOS, FPGA, SPI, I2C, DSP.",
            "Electronics & Embedded (ECE)",
        )
        self.assertGreaterEqual(res.match_score, 0.0)
        self.assertLessEqual(res.match_score, 100.0)
        self.assertTrue(res.missing_keywords)
        self.assertTrue(res.rewritten_bullets)

    def test_ats_pdf_templates(self) -> None:
        for tpl in ("classic", "modern", "compact"):
            payload = ResumeBuilderPayload(
                full_name="Test Candidate",
                headline="Engineer",
                email="test@example.com",
                summary="Building reliable systems.",
                skills=["Python", "SQL", "Docker"],
                experience=[
                    ResumeExperienceItem(
                        role="Intern",
                        company="Labs",
                        duration="2025",
                        highlights=["Cut latency by 40% using composite indexes."],
                    )
                ],
                projects=[
                    ResumeProjectItem(
                        name="PrepForge",
                        tech_stack=["Next.js", "FastAPI"],
                        highlights=["Built streaming AI mock interview engine."],
                    )
                ],
                education=[
                    ResumeEducationItem(
                        institution="Tech Institute",
                        degree="B.Tech CSE",
                        graduation_year="2026",
                        grade="8.8",
                    )
                ],
                certifications=["Solved 450+ DSA problems"],
                template=tpl,
            )
            pdf = generate_ats_resume_pdf(payload)
            self.assertTrue(pdf.startswith(b"%PDF-1.4"))
            self.assertTrue(pdf.endswith(b"%%EOF\n"))
            self.assertIn(b"Test Candidate", pdf)

    def test_auth_scrypt_and_jwt(self) -> None:
        hashed = hash_password("StrongPass123!")
        self.assertTrue(verify_password("StrongPass123!", hashed))
        self.assertFalse(verify_password("WrongPass!", hashed))

        token = create_access_token("123e4567-e89b-12d3-a456-426614174000", "u@example.com", "Alex")
        claims = decode_access_token(token)
        self.assertEqual(claims["email"], "u@example.com")
        with self.assertRaises(ValueError):
            decode_access_token(token + "tamper")

    def test_streak_calculations(self) -> None:
        today = date(2027, 1, 1)
        self.assertEqual(compute_streaks(set(), today), (0, 0))
        self.assertEqual(compute_streaks({today}, today), (1, 1))
        self.assertEqual(
            compute_streaks({today - timedelta(days=1), today - timedelta(days=2)}, today),
            (2, 2),
        )
        past = {today - timedelta(days=i) for i in (10, 11, 12, 13, 14)}
        cur = {today, today - timedelta(days=1)}
        self.assertEqual(compute_streaks(past | cur, today), (2, 5))

    def test_star_evaluator(self) -> None:
        res = evaluate_star_heuristic(
            "Tell me about a hard bug",
            "During my internship last year, I was responsible for a release deadline. "
            "I analyzed SQL query plans and added an index, which reduced latency by 45%.",
            "Backend Engineer",
        )
        self.assertGreaterEqual(res.overall_score, 0)
        self.assertLessEqual(res.overall_score, 100)
        self.assertTrue(res.improved_answer)


class FastAPIRouteSmokeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_practice_and_extras_endpoints(self) -> None:
        self.assertEqual(len(self.client.get("/api/practice/questions").json()), 30)
        self.assertEqual(len(self.client.get("/api/practice-extras/packs").json()), 9)
        self.assertEqual(len(self.client.get("/api/practice-extras/aptitude").json()), 9)

        gen = self.client.post(
            "/api/practice-extras/generate",
            json={
                "topic": "Thermodynamics",
                "source_text": (
                    "Carnot efficiency depends solely on hot and cold reservoir temperatures in Kelvin. "
                    "Entropy always increases for real irreversible processes. "
                    "Heat transfer happens through conduction, convection, and radiation."
                ),
                "count": 3,
            },
        )
        self.assertEqual(gen.status_code, 200)
        self.assertEqual(len(gen.json()), 3)

    def test_star_and_code_runner_and_pdf_export(self) -> None:
        star = self.client.post(
            "/api/star/evaluate",
            json={
                "prompt": "Conflict with teammate?",
                "answer": "During our project semester I needed to resolve an API schema mismatch so I led a quick review and reduced bugs by 30%.",
            },
        )
        self.assertEqual(star.status_code, 200)
        self.assertIn("overall_score", star.json())

        run_py = self.client.post(
            "/api/code/run", json={"language": "python", "code": "print(21 * 2)"}
        )
        self.assertEqual(run_py.status_code, 200)
        self.assertEqual(run_py.json()["stdout"].strip(), "42")

        pdf = self.client.post(
            "/api/resume/export-pdf",
            json={"full_name": "Smoke User", "skills": ["Python", "SQL"], "template": "modern"},
        )
        self.assertEqual(pdf.status_code, 200)
        self.assertTrue(pdf.content.startswith(b"%PDF-1.4"))

    def test_security_hardening_and_headers(self) -> None:
        from app.api.routes.code_runner import _minimal_env
        from app.core.security import SlidingWindowRateLimiter
        from fastapi import HTTPException

        # 1. Server secrets are never passed to code runner subprocesses
        env = _minimal_env()
        self.assertNotIn("OPENAI_API_KEY", env)
        self.assertNotIn("JWT_SECRET", env)
        self.assertNotIn("DATABASE_URL", env)

        # 2. High-risk Python/JS APIs are blocked in local mode
        blocked_py = self.client.post(
            "/api/code/run", json={"language": "python", "code": "import os\nprint(os.environ)"}
        )
        self.assertEqual(blocked_py.json()["runner"], "blocked")
        blocked_js = self.client.post(
            "/api/code/run", json={"language": "javascript", "code": "console.log(process.env)"}
        )
        self.assertEqual(blocked_js.json()["runner"], "blocked")

        # 3. Security headers + X-Request-ID present
        health = self.client.get("/")
        self.assertEqual(health.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(health.headers.get("x-frame-options"), "DENY")
        self.assertTrue(health.headers.get("x-request-id"))

        # 4. JWT 'alg: none' forgery rejected
        import base64, json
        fake_h = base64.urlsafe_b64encode(json.dumps({"alg": "none"}).encode()).rstrip(b"=").decode()
        fake_p = base64.urlsafe_b64encode(json.dumps({"sub": "x", "exp": 9999999999}).encode()).rstrip(b"=").decode()
        with self.assertRaises(ValueError):
            decode_access_token(f"{fake_h}.{fake_p}.sig")

        # 5. Rate limiter enforces 429
        limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
        limiter.check("ip-1")
        limiter.check("ip-1")
        with self.assertRaises(HTTPException) as ctx:
            limiter.check("ip-1")
        self.assertEqual(ctx.exception.status_code, 429)

    def test_coding_assessments_and_adaptive_roadmap(self) -> None:
        from app.api.routes.analytics import build_adaptive_roadmap

        challenges = self.client.get("/api/assessments/challenges")
        self.assertEqual(challenges.status_code, 200)
        self.assertGreaterEqual(len(challenges.json()), 3)

        sub = self.client.post(
            "/api/assessments/challenges/two-sum/submit",
            json={
                "code": (
                    "def two_sum(nums, target):\n"
                    "    seen = {}\n"
                    "    for i, n in enumerate(nums):\n"
                    "        if target - n in seen:\n"
                    "            return [seen[target - n], i]\n"
                    "        seen[n] = i\n"
                    "    return []\n"
                )
            },
        )
        self.assertEqual(sub.status_code, 200)
        data = sub.json()
        self.assertTrue(data["all_passed"], data)
        self.assertEqual(data["passed"], data["total"])

        roadmap = build_adaptive_roadmap({"DSA": 55, "System Design": 72}, ["Graphs", "Caching"], "Off-Campus SDE-1")
        self.assertEqual(len(roadmap), 7)
        self.assertEqual(roadmap[0].focus_area, "DSA")
        self.assertEqual(roadmap[0].priority, "High")

    def test_rubric_and_embedding_transparency(self) -> None:
        ev = evaluate_turn_demo("Off-Campus SDE-1", 1, "Use hash map and heap with O(n log k) complexity", None, 3)
        self.assertIsNotNone(ev.rubric)
        self.assertGreaterEqual(ev.rubric.complexity_analysis, 1)
        _, _, _, res = analyze_resume_demo("Skills: Python, SQL", "Need Python, Redis", "Off-Campus SDE-1")
        self.assertEqual(res.embedding_source, "local-hash-1536d")
        self.assertIn("NOT guarantee ATS", res.ats_disclaimer)


if __name__ == "__main__":
    unittest.main()
