# PrepForge — AI-Powered Technical Interview & Resume Tailoring Platform

[![CI](https://github.com/VaishnaviThapekar/PrepForge/actions/workflows/ci.yml/badge.svg)](https://github.com/VaishnaviThapekar/PrepForge/actions/workflows/ci.yml)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![PostgreSQL + pgvector](https://img.shields.io/badge/pgvector-1536d-336791?logo=postgresql)](https://github.com/pgvector/pgvector)
[![Zero-Key Demo Mode](https://img.shields.io/badge/Demo%20Mode-No%20API%20Key%20Needed-10b981)](#ai-providers--demo-mode)
[![Production Build](https://img.shields.io/badge/next%20build-passing-10b981)](#verified-production-build)

<p align="center">
  <img src="./frontend/public/images/hero-interview-visual.jpg" alt="PrepForge AI Interview Studio" width="100%" />
</p>

**PrepForge** is a full-stack, multi-domain interview preparation and resume tailoring platform built for students and engineers targeting **Software/CS**, **Data & AI**, **Cloud/DevOps**, **Core Engineering (ECE, Mechanical, Civil)**, **Product/Business Analytics**, and **UI/UX Design** roles — including competitive exams like **BARC**, **ISRO**, and **GATE**.

Runs **with or without Docker** and **with or without an API key** (built-in Demo Engine).

---

## Feature Showcase

<table>
  <tr>
    <td width="33%" align="center">
      <img src="./frontend/public/images/feature-resume-studio.jpg" alt="Resume Diff Studio" />
      <br /><b>Resume Diff Studio</b><br />
      <sub>PyMuPDF extraction · 1536-dim cosine similarity · XYZ bullet diffs</sub>
    </td>
    <td width="33%" align="center">
      <img src="./frontend/public/images/feature-live-interview.jpg" alt="Voice & Code Interview" />
      <br /><b>Voice + Code Interview</b><br />
      <sub>SSE streaming · Hands-Free TTS · Whiteboard · Live Python/JS Runner</sub>
    </td>
    <td width="33%" align="center">
      <img src="./frontend/public/images/feature-cs-mastery.jpg" alt="Practice Hub & Analytics" />
      <br /><b>Practice Hub &amp; Prep Lab</b><br />
      <sub>30 domain Qs · 9 Exam/Company Packs · Timed Aptitude · STAR Lab</sub>
    </td>
  </tr>
</table>

### Key Capabilities

| Area | Features |
|---|---|
| **10 Multi-Domain Tracks + Custom Role** | `Off-Campus SDE-1`, `BARC/ISRO CS`, `Backend Engineer`, `Data Science & ML`, `Cloud & DevOps`, `Electronics & Embedded (ECE)`, `Mechanical & Aerospace`, `Civil & Structural`, `Product & Business Analyst`, `UI/UX & Product Design` + `+ Custom role` |
| **Resume Studio (`/resume-studio`)** | Drag-and-drop PDF upload, 1-click track-matched sample resumes, radial match gauge (`cos θ`), click-to-copy missing keywords, GitHub-style `− / +` bullet diffs with persisted **Accept** |
| **ATS Resume Builder (`/resume-builder`)** | Split editor + live A4 white-paper preview, 3 templates (`Classic`, `Modern`, `Compact`), one-click import of accepted bullets & missing keywords, live ATS readiness checklist, **Version History & Diff**, zero-dependency vector `.pdf` download & print |
| **Live Mock Interview (`/interview/[sessionId]`)** | Adaptive 6-turn questioning (`Level 1–5`), silent per-turn evaluation, SSE token streaming, Web Speech mic input, **Hands-Free Voice-to-Voice (TTS)**, **Interactive Whiteboard Canvas** (PNG export), and **9-mode Monaco Sandbox** (`Python` & `JS` runnable locally, `C++`, `C`, `Java`, `SQL`, `Bash`, `R`, `Notes`) |
| **Scorecard (`/scorecard/[sessionId]`)** | Overall readiness gauge, competency bars, strengths & focus areas, clickable study topic tags, expandable Q&A review with **Model Answers**, **Shareable Link**, `.md` report download & PDF print |
| **Practice Hub (`/practice`)** | 30 multi-domain **Flashcards** (`Space` flip, `←`/`→` nav, mastery tracking) & **Quiz Mode** across CS, ML, Cloud, ECE, Mechanical, Civil, Product & Design |
| **Prep Lab (`/hub`)** | **9 Company/Exam Packs** (`BARC`, `ISRO`, `GATE`, `Amazon`, `Google`, `TCS Prime`, `Infosys SP`, `L&T Core`, `Tata Motors`), **Timed Aptitude Drills** (60s Quant/Logical/Verbal), **HR STAR Evaluator**, and **AI / Offline Custom Quiz Generator** |
| **Job Tracker (`/tracker`)** | DB-persisted 6-stage Kanban board (`Saved → Applied → OA → Technical → HR → Offer`) with compensation, deadline, URL & Tailor shortcuts |
| **Analytics & Streaks (`/dashboard`)** | Interactive SVG **Score Progression Area Chart** (`All` / `Interview` / `Resume` hover tooltips), **12-Week Activity Heatmap**, live streak counters, Track Readiness & Competency Averages |
| **UI, Themes & Auth** | Flagship animated landing page (`/`), **5 live color templates** (**Aurora Emerald** default + Ocean, Sunset, Violet, Rose), Dark/Light mode, `⌘K` Command Palette, 3D tilt cards, cursor spotlight, scroll progress bar, and optional JWT Auth (`/auth` via stdlib `scrypt` + HS256) |

---

## AI Providers & Demo Mode

Switch providers via `AI_PROVIDER` in `backend/.env` — zero code changes required:

```env
AI_PROVIDER=auto   # auto | demo | openai | gemini | groq

OPENAI_API_KEY=    # gpt-4o-mini + text-embedding-3-small (1536d)
GEMINI_API_KEY=    # gemini-2.0-flash + text-embedding-004 (OpenAI-compatible)
GROQ_API_KEY=      # llama-3.3-70b-versatile + local 1536d hash embeddings
```

Leave all keys empty and `AI_PROVIDER=auto` automatically activates **Offline Demo Mode** — powering Resume Studio, streaming 6-turn interviews across all 10 tracks, STAR evaluations, custom quiz generation, and scorecards end-to-end.

---

## Quick Start (Without Docker — Recommended)

### 1. Database Options (`backend/.env`)
- **Option A — Zero-Setup Local SQLite (Default):**
  ```env
  DATABASE_URL=sqlite+aiosqlite:///./local_prepforge.db
  ```
  Automatically created on startup; RAG uses exact NumPy cosine distance.
- **Option B — Free Cloud PostgreSQL + `pgvector` (Neon / Supabase):**
  ```env
  DATABASE_URL=postgresql+asyncpg://USER:PASSWORD@HOST/DBNAME?ssl=require
  ```
  Uses native `pgvector` HNSW `<=>` cosine distance (raw `postgres://` and `sslmode=require` URLs are auto-normalized).
- **Option C — Local PostgreSQL + Docker:** Run `docker compose up -d` and point `DATABASE_URL` to `localhost:5432/ai_interview_platform`.

### 2. Backend (`http://localhost:8000`)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Optional: seed 12 core CS chunks into RAG store
python -m scripts.seed_knowledge
python -m uvicorn app.main:app --reload --port 8000
```

OpenAPI docs: http://localhost:8000/docs · Health: http://localhost:8000/health

### 3. Frontend (`http://localhost:3000`)

```powershell
cd frontend
copy .env.local.example .env.local
npm install
npm run dev
```

*(Windows shortcut: run `.\start-no-docker.ps1` from the repo root to launch both servers in separate windows.)*

---

## Monorepo Structure

```text
PrepForge/
├── docker-compose.yml              # Optional PostgreSQL 16 + pgvector
├── render.yaml                     # Render backend blueprint
├── DEPLOYMENT.md                   # Vercel + Render + Neon guide
├── start-no-docker.ps1             # One-click Windows launcher
├── backend/
│   ├── Dockerfile & Procfile
│   ├── requirements.txt
│   ├── scripts/seed_knowledge.py
│   └── app/
│       ├── main.py                 # FastAPI entrypoint (29 routes)
│       ├── core/config.py          # Multi-provider AI, DB normalizer, JWT settings
│       ├── db/ (session.py, models.py)
│       ├── schemas/ (ai_outputs.py, api.py)
│       ├── services/
│       │   ├── pdf_parser.py       # PyMuPDF text extraction
│       │   ├── resume_pdf_generator.py # Zero-dep ATS vector PDF writer
│       │   ├── embedding_service.py    # OpenAI, Gemini & local 1536d embeddings
│       │   ├── resume_analyzer.py
│       │   ├── interview_engine.py
│       │   └── demo_engine.py      # 10-track offline engine
│       └── api/routes/
│           ├── resume.py           # Analyze, demo, bullets, export-pdf
│           ├── interview.py        # Start, turn (SSE), scorecard
│           ├── code_runner.py      # Python & JS live execution
│           ├── practice.py         # 30 multi-domain Qs
│           ├── practice_extras.py  # Packs, aptitude & custom quiz gen
│           ├── star_evaluator.py   # Behavioral STAR scorer
│           ├── analytics.py        # Streaks, heatmap & score trends
│           ├── tracker.py          # Kanban CRUD
│           └── auth.py             # scrypt + HS256 JWT auth
└── frontend/
    ├── vercel.json
    ├── public/images/              # 4 bespoke 3D glassmorphic illustrations
    ├── app/
    │   ├── page.tsx                # Animated flagship landing page
    │   ├── dashboard/page.tsx      # Overview + Analytics + Streak Heatmap
    │   ├── resume-studio/page.tsx  # PDF upload + 10 tracks + bullet diffs
    │   ├── resume-builder/page.tsx # ATS A4 editor + Version Diff + PDF export
    │   ├── interview/[sessionId]/page.tsx # SSE + Voice + Whiteboard + Sandbox
    │   ├── scorecard/[sessionId]/page.tsx # Report + Share link + .md export
    │   ├── practice/page.tsx       # 30 Flashcards & MCQs
    │   ├── hub/page.tsx            # Packs, Aptitude, STAR Lab & AI Quiz Gen
    │   ├── tracker/page.tsx        # 6-stage Job Kanban board
    │   └── auth/page.tsx           # Optional Sign In / Sign Up
    ├── components/ (dashboard, interview, landing, layout, resume, ui)
    └── lib/ (api.ts, types.ts, utils.ts)
```

---

## Verified Production Build

`npm run build` passes cleanly with zero TypeScript or ESLint errors (`105 kB` shared First Load JS across all 11 static/dynamic routes).

## Deployment

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for step-by-step free-tier deployment on **Vercel** (`frontend/vercel.json`) + **Render** (`render.yaml`) + **Neon PostgreSQL (`pgvector`)**.

> **Security Note:** Set a strong `JWT_SECRET` in production. For public multi-tenant execution of untrusted code, swap local subprocess execution in `backend/app/api/routes/code_runner.py` with a sandboxed runner (e.g., Judge0 CE).
