#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "Starting PostgreSQL (optional demo)..."
docker compose -f "$ROOT/docker-compose.yml" up -d 2>/dev/null || true

echo "Starting backend on :8000..."
cd "$ROOT/backend"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -r requirements.txt
fi
.venv/bin/uvicorn app.main:app --reload --port 8000 &
BACKEND_PID=$!

echo "Starting frontend on :5173..."
cd "$ROOT/frontend"
if [ ! -d node_modules ]; then npm install; fi
npm run dev &
FRONTEND_PID=$!

trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null' EXIT

echo ""
echo "API Visualizer (web dev mode):"
echo "  Frontend: http://localhost:5173"
echo "  Backend:  http://localhost:8000"
echo "  PostgreSQL: postgresql://apiviz:apiviz@localhost:5433/apiviz"
echo "  SQLite:     sqlite:///$ROOT/seed/demo.sqlite3"
echo ""
echo "For desktop app run: npm run tauri:dev"
echo ""
wait
