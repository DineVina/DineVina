---
name: localhost-fullstack-setup
description: Set up and verify local PostgreSQL, FastAPI backend, and the customer, partner and admin Vite portals on localhost for testing in any DineVina git worktree.
---

# DineVina Localhost Fullstack Setup

Use this skill when asked to run or set up the full DineVina stack (PostgreSQL + FastAPI backend + Vite frontend) on `localhost` for manual testing, QA, or E2E verification in any worktree.

## Non-Negotiable Rules

1. **Never print or commit secrets.** Never read `.env` or `.env.bak` into output or echo `POSTGRES_PASSWORD`, `DATABASE_URL`, `SUPABASE_*`, or `HF_TOKEN`.
2. **Do not overwrite `.env` for localhost hostnames.** `.env` typically sets `DATABASE_URL=...@db:5432/...` for Compose (`db` does not resolve on the host). Keep `.env` intact and override `DATABASE_URL` only in the backend process environment to point at `127.0.0.1`.
3. **Handle git worktree isolation.** A fresh git worktree does not contain `.env`, `.venv/`, or `frontend/node_modules/`. Check for existing ports (`5432`, `8000`, `5173`, `5174`, `5175`) before starting services so parallel worktrees do not collide silently.

## Step 1: Preflight Checks (Worktree & Ports)

Check available tools, environment files, and occupied ports:

```bash
command -v podman docker psql pg_isready uv bun npm python3
ss -tlnp 2>/dev/null | grep -E ':(5432|8000|5173|5174|5175)\b' || true
```

Ensure `.env` exists (if missing in a new worktree, pull from Infisical or copy `.env.example` as fallback):

```bash
if [ ! -f .env ]; then
  ./scripts/sync-env.sh || cp .env.example .env
fi
./scripts/sync-env.sh --check || true
```

Ensure Python `.venv` and root `node_modules` exist in the current worktree:

```bash
if [ ! -x .venv/bin/python ]; then
  if command -v uv >/dev/null 2>&1; then
    uv sync --extra dev
  else
    python3 -m venv .venv
    .venv/bin/pip install -r requirements-dev.txt
  fi
fi

if [ ! -d node_modules ]; then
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

## Step 4: Initialize the local schema

For a fresh, isolated development database, the backend startup creates the current SQLAlchemy schema and seeds demo data when `AUTO_CREATE_SCHEMA` is enabled. Verify `/api/health` and the seed data. Do not apply the historical `001_f5_reservations.sql` or `002_f7_availability_dashboard.sql` to a fresh current schema. For an existing database that needs upgrading, follow `backend/migrations/README.md`; do not reset or mutate another worktree's database.

## Step 5: Start all three role portals

Run each command in its own long-running terminal from the repository root. Use the workspace's installed Vite binary so host and port arguments reach Vite directly. Bind to loopback and use strict ports; if any port is occupied, identify the process before choosing a different port.

```bash
(cd apps/web && ../../node_modules/.bin/vite --host 127.0.0.1 --port 5173 --strictPort)
(cd apps/partner && ../../node_modules/.bin/vite --host 127.0.0.1 --port 5174 --strictPort)
(cd apps/admin && ../../node_modules/.bin/vite --host 127.0.0.1 --port 5175 --strictPort)
```

The portals' Vite configurations proxy `/api` to `http://127.0.0.1:8000`. If testing cancellation email, use a separate disposable local database and explicitly start the SMTP worker only when the user has authorized real delivery; see `deployment/cancellation-email.md`. Never start it with shared or production data just to test locally.

## Step 6: Verify and share the links

Check the backend and all three proxy paths, then confirm each portal returns HTML:

```bash
for port in 8000 5173 5174 5175; do
  curl -fsS "http://127.0.0.1:${port}/api/health"
done
for port in 5173 5174 5175; do
  curl -fsS "http://127.0.0.1:${port}/" >/dev/null
done
```

Report the actual links and roles: customer `http://localhost:5173/`, partner `http://localhost:5174/`, admin `http://localhost:5175/`, and backend `http://localhost:8000/docs`. Explain how to stop the processes without deleting the database. If available, open the customer preview.
