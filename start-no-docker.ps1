# Launches backend (SQLite zero-setup by default) and frontend WITHOUT Docker.
# Prerequisites: Python 3.11+, Node.js 18+, and backend/.env with OPENAI_API_KEY set.

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"

if (-not (Test-Path (Join-Path $BackendDir ".env"))) {
    Copy-Item (Join-Path $BackendDir ".env.example") (Join-Path $BackendDir ".env")
    Write-Host "Created backend/.env from .env.example (default: SQLite, zero Docker)." -ForegroundColor Yellow
    Write-Host "Add your OPENAI_API_KEY to backend/.env before analyzing resumes or starting interviews." -ForegroundColor Yellow
}

if (-not (Test-Path (Join-Path $FrontendDir ".env.local"))) {
    Copy-Item (Join-Path $FrontendDir ".env.local.example") (Join-Path $FrontendDir ".env.local")
    Write-Host "Created frontend/.env.local from .env.local.example." -ForegroundColor Yellow
}

Write-Host "Starting FastAPI backend on http://localhost:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$BackendDir'; if (Test-Path '.venv\Scripts\Activate.ps1') { .\.venv\Scripts\Activate.ps1 }; uvicorn app.main:app --reload --port 8000"

Write-Host "Starting Next.js 15 frontend on http://localhost:3000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$FrontendDir'; npm run dev"

Write-Host "Done! Open http://localhost:3000/dashboard in Chrome or Edge." -ForegroundColor Green
