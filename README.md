# AI-Powered Technical Interview & Resume Tailoring Platform (`PrepForge AI`)

Full-stack monorepo for engineering students targeting **Off-Campus SDE-1** roles, **Backend Engineer** roles, and competitive CS interviews (**BARC/ISRO**).

## Run **Without Docker** (3 Options)

You do **not** need Docker to run this project. Pick whichever database setup fits you best by setting `DATABASE_URL` in `backend/.env`:

### Option 1 — Zero-Setup Local Mode (Fastest, SQLite + NumPy Cosine Search)
Works immediately on Windows/macOS/Linux with **no database server to install**. This is the default in `backend/.env.example`:
```env
DATABASE_URL=sqlite+aiosqlite:///./local_prepforge.db
```
On startup, FastAPI automatically creates `backend/local_prepforge.db`, and RAG vector search computes exact cosine distance (`1 - cosine_similarity`) using NumPy.

### Option 2 — Free Cloud PostgreSQL + `pgvector` (Neon or Supabase)
Get real production **PostgreSQL + `pgvector` HNSW `<=>` cosine distance** with zero Docker and zero local DB installation:
1. Create a free database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) (`pgvector` is built in).
2. Copy your connection string and paste it into `backend/.env`:
   ```env
   DATABASE_URL=postgresql+asyncpg://USER:PASSWORD@HOST/DBNAME?ssl=require
   ```
   *(You can even paste a raw `postgres://` or `postgresql://...?sslmode=require` URL — `app/core/config.py` auto-normalizes it to `postgresql+asyncpg` and `ssl=require`!)*

### Option 3 — Local PostgreSQL Installer (No Docker)
Install PostgreSQL 16 natively via the [EDB Windows installer](https://www.enterprisedb.com/downloads/postgres-postgresql-downloads) + `pgvector`, create database `ai_interview_platform`, and set:
```env
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/ai_interview_platform
```

---

## Step-by-Step Start (No Docker)

### 1. Backend (`http://localhost:8000`)

```powershell
cd C:\Users\vaish\.gemini\antigravity\scratch\ai-interview-platform\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env and add your real OPENAI_API_KEY
python -m scripts.seed_knowledge   # Optional: seeds 12 CS knowledge chunks
uvicorn app.main:app --reload --port 8000
```

OpenAPI docs: `http://localhost:8000/docs`

### 2. Frontend (`http://localhost:3000`)

Open a **second terminal**:
```powershell
cd C:\Users\vaish\.gemini\antigravity\scratch\ai-interview-platform\frontend
copy .env.local.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000/dashboard` in Chrome or Edge for full Web Speech API voice-to-text support.

---

## Optional: Run with Docker (PostgreSQL + `pgvector`)

If you prefer Docker later:
```powershell
docker compose up -d
```
Then uncomment Option 3 in `backend/.env`.
