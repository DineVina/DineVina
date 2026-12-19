---
name: localhost-fullstack-setup
description: Set up and verify local PostgreSQL, FastAPI backend, and Vite frontend on localhost for testing in any DineVina git worktree.
triggers:
  - user
  - model
---

# DineVina Localhost Fullstack Setup

Use this skill when asked to run or set up the full DineVina stack (PostgreSQL + FastAPI backend + Vite frontend) on `localhost` for manual testing, QA, or E2E verification in any worktree.

## Non-Negotiable Rules

1. **Never print or commit secrets.** Never read `.env` or `.env.bak` into output or echo `POSTGRES_PASSWORD`, `DATABASE_URL`, `SUPABASE_*`, or `HF_TOKEN`.
2. **Do not overwrite `.env` for localhost hostnames.** `.env` typically sets `DATABASE_URL=...@db:5432/...` for Compose (`db` does not resolve on the host). Keep `.env` intact and override `DATABASE_URL` only in the backend process environment to point at `127.0.0.1`.
3. **Handle git worktree isolation.** A fresh git worktree does not contain `.env`, `.venv/`, or `frontend/node_modules/`. Check for existing ports (`5432`, `8000`, `5173`) before starting services so parallel worktrees do not collide silently.

## Step 1: Preflight Checks (Worktree & Ports)

Check available tools, environment files, and occupied ports:

```bash
command -v podman docker psql pg_isready uv bun npm python3
ss -tlnp 2>/dev/null | grep -E ':(5432|8000|5173)\b' || true
```

Ensure `.env` exists (if missing in a new worktree, pull from Infisical or copy `.env.example` as fallback):

```bash
if [ ! -f .env ]; then
  ./scripts/sync-env.sh || cp .env.example .env
fi
./scripts/sync-env.sh --check || true
```

Ensure Python `.venv` and `frontend/node_modules` exist in the current worktree:

```bash
if [ ! -x .venv/bin/python ]; then
  if command -v uv >/dev/null 2>&1; then
    uv sync --extra dev
  else
    python3 -m venv .venv
    .venv/bin/pip install -r requirements-dev.txt
  fi
fi

if [ ! -d frontend/node_modules ]; then
  ./scripts/frontend.sh install
fi
```

## Step 2: Start PostgreSQL 17 on `127.0.0.1:5432`

Pick `podman` if installed, otherwise `docker`. Use `postgres:17-alpine` matching `compose.yaml`.
If another worktree already runs PostgreSQL on `5432` and you want an isolated database, set `DB_PORT` (for example `5433`), `DB_CONTAINER`, and `DB_VOLUME` accordingly.

```bash
set -euo pipefail
set -a
source .env
set +a

CONTAINER_RT="${CONTAINER_RT:-$(command -v podman || command -v docker)}"
DB_CONTAINER="${DB_CONTAINER:-dinevina-postgres}"
DB_VOLUME="${DB_VOLUME:-dinevina_pgdata}"
DB_PORT="${DB_PORT:-5432}"

if ! pg_isready -h 127.0.0.1 -p "$DB_PORT" -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}" >/dev/null 2>&1; then
  if "$CONTAINER_RT" container exists "$DB_CONTAINER" 2>/dev/null || "$CONTAINER_RT" ps -a --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
    "$CONTAINER_RT" start "$DB_CONTAINER"
  else
    "$CONTAINER_RT" run -d \
      --name "$DB_CONTAINER" \
      -e POSTGRES_DB="${POSTGRES_DB:-dinevina}" \
      -e POSTGRES_USER="${POSTGRES_USER:-dinevina}" \
      -e POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-change-me-for-local-development}" \
      -p "127.0.0.1:${DB_PORT}:5432" \
      -v "${DB_VOLUME}:/var/lib/postgresql/data" \
      docker.io/library/postgres:17-alpine
  fi

  for _ in $(seq 1 30); do
    if pg_isready -h 127.0.0.1 -p "$DB_PORT" -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi
pg_isready -h 127.0.0.1 -p "$DB_PORT" -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}"
```

## Step 3: Start FastAPI Backend (`127.0.0.1:8000`)

Launch Uvicorn in the background (`timeout: 0` when using the `exec` tool) with `DATABASE_URL` pointed at `127.0.0.1:${DB_PORT:-5432}`:

```bash
bash -c '
set -euo pipefail
set -a
source .env
set +a
DB_PORT="${DB_PORT:-5432}"
export DATABASE_URL="postgresql://${POSTGRES_USER:-dinevina}:${POSTGRES_PASSWORD:-change-me-for-local-development}@127.0.0.1:${DB_PORT}/${POSTGRES_DB:-dinevina}"
export PYTHONPATH=backend
exec .venv/bin/uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
'
```

## Step 4: Initialize Seed & Apply Idempotent SQL Migrations

Hit `/api/health` first so `ensure_db_seeded()` creates base SQLAlchemy tables and loads F3/F5/F7 demo fixtures, then apply the idempotent SQL migrations so PostgreSQL partial unique indexes and check constraints match production:

```bash
curl -sS -f http://127.0.0.1:8000/api/health
"$CONTAINER_RT" exec -i "${DB_CONTAINER:-dinevina-postgres}" psql -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}" < backend/migrations/001_f5_reservations.sql
"$CONTAINER_RT" exec -i "${DB_CONTAINER:-dinevina-postgres}" psql -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}" < backend/migrations/002_f7_availability_dashboard.sql
```

## Step 5: Start Frontend Dev Server (`http://localhost:5173`)

Launch Vite in the background (`timeout: 0` when using `exec`) using the Bun-first wrapper (`frontend/vite.config.ts` proxies `/api` to `http://127.0.0.1:8000`):

```bash
./scripts/frontend.sh dev -- --port 5173 --strictPort
```

## Step 6: Verify Full Stack & Open Preview

Verify direct backend, Vite `/api` proxy, seeded data, and database row counts:

```bash
curl -sS -f http://127.0.0.1:8000/api/health
curl -sS -f http://127.0.0.1:5173/api/health
curl -sS -f http://127.0.0.1:8000/api/venues | python3 -c "import json,sys; d=json.load(sys.stdin); print('approved_venues:', d.get('total'))"
"$CONTAINER_RT" exec "${DB_CONTAINER:-dinevina-postgres}" psql -U "${POSTGRES_USER:-dinevina}" -d "${POSTGRES_DB:-dinevina}" -c "
SELECT 'venues' AS tbl, COUNT(*) FROM venues
UNION ALL SELECT 'dishes', COUNT(*) FROM dishes
UNION ALL SELECT 'reservations', COUNT(*) FROM reservations
UNION ALL SELECT 'venue_availability_settings', COUNT(*) FROM venue_availability_settings
UNION ALL SELECT 'venue_operating_hours', COUNT(*) FROM venue_operating_hours
UNION ALL SELECT 'venue_blocked_slots', COUNT(*) FROM venue_blocked_slots
UNION ALL SELECT 'event_inquiries', COUNT(*) FROM event_inquiries
ORDER BY tbl;
"
```

If available, call `browser_preview` on `http://localhost:5173` so the user can test immediately, and report:
- DB host/port/container name
- Backend URL (`http://127.0.0.1:8000`, `/docs`, `/api/health`)
- Frontend URL (`http://localhost:5173/`)
- How to stop the container (`podman stop dinevina-postgres` / `docker stop dinevina-postgres`) without losing data.
