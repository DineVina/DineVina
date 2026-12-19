# DineVina

**Group 8 · Introduction to Software Engineering (CSC13002)**  
Smart Restaurant Reservation & Event Booking System

DineVina is a planned restaurant marketplace for customers to discover restaurants, view menus and promotions, reserve tables, and request event services. Restaurant partners will manage their own listings, menus, availability, and bookings. AI features will be added in stages; the initial repository is a runnable scaffold, not a finished product.

## Team

| Student ID | Member | Scrum / Engineering role | Email |
| --- | --- | --- | --- |
| 24127486 | Hoàng Cao Phong (group leader) | Scrum Master; MLOps engineer | hcphong2425@clc.fitus.edu.vn |
| 24127294 | Võ Mỹ Ngọc | Product Owner; Frontend engineer | vmngoc2433@clc.fitus.edu.vn |
| 24127475 | Lương Thiện Nhân | Data Engineer | ltnhan2433@clc.fitus.edu.vn |
| 24127068 | Nguyễn Trung Kiên | Backend Engineer | ntkien2418@clc.fitus.edu.vn |
| 24127160 | Trương Khánh Duy | AI Engineer | tkduy2414@clc.fitus.edu.vn |

## Environment variables (Infisical)

Team secrets and `.env` configuration are synced through **Infisical Cloud** (`https://app.infisical.com`, organization `DineVina`, linked via `.infisical.yaml`). See [the Infisical sync guide](deployment/infisical-env-sync.md) for onboarding, access and troubleshooting.

```bash
# 1. First-time setup (isolated from any other Infisical profile you use)
infisical login --domain https://app.infisical.com --save-as dinevina
infisical profile bind dinevina

# 2. Pull / validate / push .env (dev or prod)
./scripts/sync-env.sh              # pull 'dev' -> .env (chmod 600, backs up previous .env)
./scripts/sync-env.sh -e prod      # pull 'prod' -> .env
./scripts/sync-env.sh --check      # verify local .env keys against .env.example
./scripts/sync-env.sh --push       # only after confirmation; writes non-empty keys to 'dev'

# 3. Or inject in memory without writing .env
infisical run --env=dev -- env PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload
```

## Start with Docker

Requirements: Docker and Docker Compose.

```bash
./scripts/sync-env.sh   # or: cp .env.example .env
docker compose up --build
```

Open <http://localhost:8080> for the web scaffold, <http://localhost:8000/docs> for API documentation, and <http://localhost:8000/api/health> for the health check. The database runs inside Compose and is not yet used by the API. Before using any shared environment, change the example password in both `POSTGRES_PASSWORD` and `DATABASE_URL`. Stop with `docker compose down`; this preserves database data in a named volume.

## Start without Docker

Use Python 3.12+ and Node.js 22+ in two terminals. Choose either `pip` or `uv` for the Python environment.

### Using pip

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --app-dir backend --reload
```

### Using uv

Install `uv` with the [official instructions](https://docs.astral.sh/uv/getting-started/installation/), then run:

```bash
uv sync --extra dev
uv run uvicorn app.main:app --app-dir backend --reload
```

`uv sync` creates or updates `.venv` from `pyproject.toml` and the committed `uv.lock` file. The `requirements*.txt` files remain available for the pip and Docker workflows.

```bash
cd frontend
npm ci
npm run dev
```

The Vite development server is at <http://localhost:5173> and proxies `/api` to the local backend.

### Localhost fullstack with PostgreSQL (without full Compose)

To run PostgreSQL 17 in a local container (`127.0.0.1:5432`) alongside hot-reloading FastAPI (`127.0.0.1:8000`) and Vite (`localhost:5173`) — for example across separate git worktrees — follow [the localhost fullstack setup skill](.devin/skills/localhost-fullstack-setup/SKILL.md):

1. Start `postgres:17-alpine` via `podman` or `docker` exposing `127.0.0.1:5432:5432` with `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` from `.env`.
2. Start Uvicorn with `DATABASE_URL` pointing to `127.0.0.1:5432` (do not use `@db:5432` from Compose `.env` when running on the host), then hit `/api/health` and apply `backend/migrations/001_f5_reservations.sql` and `backend/migrations/002_f7_availability_dashboard.sql`.
3. Start the frontend via `./scripts/frontend.sh dev -- --port 5173 --strictPort`.

Run checks from the repository root:

```bash
ruff check backend       # pip environment (uses SQLite fallback when DATABASE_URL is unset)
pytest
# or, without activating .venv:
uv run ruff check backend
uv run pytest
cd frontend && npm run build
cd frontend && npm run test:e2e
```

When `DATABASE_URL` is unset locally, the backend falls back to a local SQLite file (`dinevina_f3.db`) for zero-daemon development. In GitHub Actions (`.github/workflows/ci.yml`), both `backend` (`pytest` + migration runner tests) and `e2e` (Playwright Chromium against FastAPI + Vite) run against disposable `postgres:17-alpine` service containers.

Notes on backend test isolation and skipped tests:

- **F7 dashboard pending tests:** `backend/tests/test_f7_availability_dashboard.py` isolates `f7-test-*` rows (`_isolate_f7_test_data`) and freezes `availability_service._now` (`monkeypatch`) so `test_dashboard_summary_filters_and_admin_access` and `test_dashboard_pending_expiration_boundary` pass deterministically on both clean databases and long-lived/reused databases where seeded 10/25-minute demo reservations have already expired.
- **Skipped tests by environment:**
  - `test_f3_discovery.py` (2 Supabase rollout tests) and `test_f5_reservations.py::test_supabase_reservations_table_reachability` (1 test) skip when `SUPABASE_URL` / Supabase keys are not configured in `.env` (or Supabase is unreachable).
  - `test_migration_runner.py` (10 tests) skips when `MIGRATION_TEST_DATABASE_URL` is not set to a disposable PostgreSQL database (expected on local SQLite runs; executed in PostgreSQL CI).

## Repository map

```text
backend/app/              FastAPI endpoints and future domain modules
backend/tests/            Backend tests
frontend/src/             React/TypeScript client
docs/product-scope.md     Actors, functional groups, AI stages, MVP
docs/architecture.md      Planned architecture and data boundaries
docs/roadmap.md           Suggested delivery slices
docs/weekly-reports/      Weekly report source and evidence links
docs/adr/                 Architecture decision records
.github/workflows/        CI and container publishing
```

See [contribution workflow](CONTRIBUTING.md) before opening a pull request. Project reports and PDFs belong in `docs/`; screenshots used as evidence may be committed there if they contain no secrets or personal customer data.

## Documentation archive

The public [Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts) contains a copy of `docs/`. To upload updates, join the DineVina organization with write access, install the [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli), authenticate with your own write-enabled token, and run:

```bash
bash scripts/upload-docs-hf.sh
```

Review files before uploading: the dataset is public. The script excludes local drafts in `docs/ans/`, dependencies, and common secret and database file names. It uploads new and changed files but does not delete files removed locally.

## Delivery status

The current API only exposes `/api/health`. The UI is an informational placeholder. CI checks Python lint/tests, builds the frontend, and validates Docker builds. On a push to `main`, GitHub Actions can publish API and web images to GitHub Container Registry (GHCR). A push to `dev` can also deploy to a configured AWS VPS after CI passes; see the [deployment guide](deployment/README.md) for setup, limitations, and rollback.
