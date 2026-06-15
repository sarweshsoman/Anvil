# API Visualizer & Creator

A desktop-first visual API builder that introspects PostgreSQL and SQLite databases, scans existing Django REST Framework projects, lets you wire tables to CRUD endpoints on a workflow canvas, and merges changes back into your project.

## Features

- **Desktop app** (Tauri) with native folder picker and in-place file writes
- **Open Django project** — scans `models.py`, `views.py`, `serializers.py`, `urls.py`
- **Visualize existing APIs** — routes, viewsets, and models on the workflow canvas
- **PostgreSQL + SQLite** — connect directly or auto-detect from `settings.py`
- **Live Django DRF codegen** — preview merged code with diff view
- **Apply to project** — patches files in-place with `.apiviz_backup/` backup

## Architecture

Three-panel layout:

| Panel | Purpose |
|-------|---------|
| **Left** | Models + API Routes tabs, database connection |
| **Center** | Workflow canvas (Table → CRUD → Endpoint) |
| **Right** | Code preview: Existing / Merged / Diff |

```
Tauri Desktop → React UI → FastAPI sidecar → PostgreSQL / SQLite / Django scan
```

## Quick Start

### Desktop app (recommended)

**Prerequisites:** Node.js 20+, Python 3.11+, Rust (for Tauri)

```bash
# Install backend deps
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Install frontend + Tauri CLI
cd ../frontend && npm install
cd .. && npm install

# Run desktop app (starts backend sidecar + UI)
npm run tauri:dev
```

### Web dev mode

```bash
# Optional: PostgreSQL demo
docker compose up -d

# Terminal 1 — backend
cd backend && source .venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend && npm run dev
```

Open http://localhost:5173

### Demo databases

**PostgreSQL** (Docker):
```
postgresql://apiviz:apiviz@localhost:5433/apiviz
```

**SQLite** (no Docker needed):
```
sqlite:///<project-root>/seed/demo.sqlite3
```

## Usage

### Open an existing Django project
1. Click **Open Project** and select the folder containing `manage.py`
2. The app scans models, API routes, and database config
3. If `db.sqlite3` or PostgreSQL settings are found, schema is synced from the live DB
4. Edit the workflow canvas and preview changes in the **Diff** tab
5. Click **Apply** to write merged files (backup created automatically)

### Connect to a database directly
1. Choose **PostgreSQL** or **SQLite** in the left panel
2. Enter a connection string or browse for a `.sqlite3` file
3. Drag tables onto the canvas and export or generate code

## API Endpoints (sidecar backend)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/schema/introspect` | Introspect PostgreSQL or SQLite |
| POST | `/api/schema/scan-project` | Scan Django project directory |
| POST | `/api/codegen/django` | Generate greenfield Django DRF project |
| POST | `/api/codegen/django/merge` | Merge workflow changes into existing files |

## Build desktop installer

```bash
npm run tauri:build
```

Output in `src-tauri/target/release/bundle/`

## Tech Stack

- **Desktop:** Tauri 2 (Rust)
- **Frontend:** React, Vite, TypeScript, React Flow, Monaco Editor, Zustand, Tailwind
- **Backend:** FastAPI, SQLAlchemy, aiosqlite, asyncpg, Jinja2
- **Output:** Django REST Framework
