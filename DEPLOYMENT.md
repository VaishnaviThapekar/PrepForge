# Deploying PrepForge to Production (Free Tier Friendly)

Deploy all 3 layers cleanly with zero Docker required:
- **Database:** [Neon](https://neon.tech) PostgreSQL + `pgvector` (free tier)
- **Backend API:** [Render](https://render.com) or [Railway](https://railway.app) (uses `render.yaml` / `backend/Dockerfile`)
- **Frontend:** [Vercel](https://vercel.com) (uses `frontend/vercel.json`)

## 1. Create Neon PostgreSQL (`pgvector`) Database
1. Sign up at https://neon.tech and create a free project (`prepforge`).
2. Copy the connection string (`postgresql://USER:PASS@HOST/neondb?sslmode=require`).
   PrepForge automatically converts `sslmode=require` to `ssl=require` for `asyncpg` and enables `CREATE EXTENSION IF NOT EXISTS vector` on startup!

## 2. Deploy Backend on Render
1. Go to https://dashboard.render.com → **New** → **Blueprint** → select `VaishnaviThapekar/PrepForge`.
2. Render auto-reads `render.yaml`. Fill in:
   - `DATABASE_URL`: your Neon Postgres URL
   - `AI_PROVIDER`: `auto` (or `gemini` / `groq` / `openai` / `demo`)
   - `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENAI_API_KEY` (leave empty for free Demo mode!)
   - `CORS_ORIGINS`: `["https://YOUR-VERCEL-APP.vercel.app"]`
3. Wait for `/health` to return `healthy` and copy your Render URL (e.g. `https://prepforge-api.onrender.com`).

*(Optional: run `python -m scripts.seed_knowledge` once locally pointed at `DATABASE_URL` to populate the 12 core CS RAG chunks.)*

## 3. Deploy Frontend on Vercel
1. Go to https://vercel.com/new → import `VaishnaviThapekar/PrepForge`.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://prepforge-api.onrender.com`
4. Click **Deploy**!
5. Update `CORS_ORIGINS` on Render with your final Vercel domain.

## Security Checklist Before Public Launch
- Set a strong random `JWT_SECRET` in Render env vars.
- For multi-tenant public execution of user Python/JS code, swap local subprocess execution in `backend/app/api/routes/code_runner.py` with a sandboxed runner (e.g. Judge0 CE API).
