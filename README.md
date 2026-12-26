# DineVina

**Group 8 · Introduction to Software Engineering (CSC13002)**  
Smart Restaurant Reservation & Event Booking System

DineVina is a restaurant marketplace. Customers discover restaurants, view menus and promotions, reserve tables, and request event services. Restaurant partners manage their own listings, menus, availability, and bookings. Administrators moderate content and support both sides. Feature groups F1–F9 are implemented and run on the three portals below.

## Team

| Student ID | Member | Scrum / Engineering role | Email |
| --- | --- | --- | --- |
| 24127486 | Hoàng Cao Phong (group leader) | Scrum Master; MLOps engineer | hcphong2425@clc.fitus.edu.vn |
| 24127294 | Võ Mỹ Ngọc | Product Owner; Frontend engineer | vmngoc2433@clc.fitus.edu.vn |
| 24127475 | Lương Thiện Nhân | Data Engineer | ltnhan2433@clc.fitus.edu.vn |
| 24127068 | Nguyễn Trung Kiên | Backend Engineer | ntkien2418@clc.fitus.edu.vn |
| 24127160 | Trương Khánh Duy | AI Engineer | tkduy2414@clc.fitus.edu.vn |

## Architecture

See the [PA5 C4 architecture diagrams](docs/architecture.md) for system context, containers, portal and backend components, and documented deployment topology.

## Features

| Group | What it does | Guide |
| --- | --- | --- |
| F1 | Accounts, email verification, password reset, role-based access | [Guide](docs/f1-account-auth.md) |
| F2 | Restaurant onboarding by partners, review by administrators | [Guide](docs/f2-venue-onboarding.md) |
| F3 | Restaurant search, filters, sorting, and details | [Test cases](docs/test-cases/f3-venue-discovery.md) |
| F4 | Partner menu management and public menus | [Guide](docs/f4-menu-management.md) |
| F5 | Table reservations: request, confirm, cancel, expire | [Guide](docs/f5-reservation-concurrency-and-lifecycle.md) |
| F6 | Event inquiries, versioned proposals, slot allocation | [Guide](docs/f6-event-inquiry-guide.md) |
| F7 | Availability settings, blocked slots, partner dashboard | [Guide](docs/f7-availability-and-dashboard-invariants.md) |
| F8 | Promotions and content moderation | [Guide](docs/f8-promotions.md) |
| F9 | Explained restaurant recommendations and guide lookup | [Guide](docs/f9-recommendations.md) |

F9 ranks restaurants with fixed rules and works without an AI key. An external model only rewrites the explanation when configured. Guide lookup needs a Gemini key and a local index; see [the RAG guide](docs/f9-rag-ocr.md). Menu OCR is not implemented.

## Role-separated web portals

| Portal | Live | Local | Used for |
| --- | --- | --- | --- |
| Customer | [Open](https://dinevina.duckdns.org) | [:5173](http://127.0.0.1:5173) | Search, table booking, event requests, recommendations |
| Partner | [Open](https://dinevina-partner.duckdns.org) | [:5174](http://127.0.0.1:5174) | Listings, menus, reservations, availability, promotions |
| Admin | [Open](https://dinevina-admin.duckdns.org) | [:5175](http://127.0.0.1:5175) | Moderation, support lookup, audit logs |

Code for each portal is in `apps/web`, `apps/partner`, and `apps/admin`. Partner APIs (`/api/partner/*`) require the `partner_staff` role, and admin APIs (`/api/admin/*`) require `administrator`.

See [the GCP multi-portal guide](deployment/gcp-frontend/README.md) and [ADR 0003](docs/adr/0003-monorepo-role-subdomains-and-cross-origin-auth.md) for Nginx virtual hosts, selective `ignoreCommand` builds, and cross-origin backend enforcement.

## Ngôn ngữ sản phẩm và dữ liệu demo

Giao diện khách hàng, đối tác và quản trị sử dụng tiếng Việt; dữ liệu nhà hàng và thực đơn demo được seed mới cũng dùng tiếng Việt. Tên thương hiệu và nội dung do đối tác nhập được giữ nguyên, không tự động dịch.

Seed thông thường chỉ thêm bản ghi demo còn thiếu và không cập nhật bản ghi đã tồn tại. Để xem bộ demo mới, dùng database thử nghiệm mới; không chạy tùy chọn `force_refresh` trên database chứa dữ liệu thật vì tùy chọn này xóa dữ liệu nhà hàng và món ăn. Các nhãn tiếng Anh cũ vẫn được ánh xạ khi lọc để tránh bỏ sót dữ liệu hiện có. Chi tiết và cách kiểm tra: [ADR 0007](docs/adr/0007-f3-bilingual-filter-taxonomy.md).

## Account authentication & local seed accounts (F1)

Demo header/login bypasses (`X-User-*`, `POST /api/auth/session`) have been removed. All portals authenticate with real PostgreSQL-backed accounts, `scrypt` password hashes, and DB-derived `user_venue_memberships` — see [docs/f1-account-auth.md](docs/f1-account-auth.md), [ADR 0005](docs/adr/0005-f1-real-authentication-and-venue-memberships.md), and [docs/test-cases/f1-account-auth.md](docs/test-cases/f1-account-auth.md).

Seeded accounts created automatically in local/dev (override via `SEED_CUSTOMER_PASSWORD`, `SEED_PARTNER_PASSWORD`, `SEED_PARTNER2_PASSWORD`, `SEED_ADMIN_PASSWORD`; skipped in production when unset):

| Role | Email | Venue scope |
| --- | --- | --- |
| `customer` | `minhanh@dinevina.vn` | — |
| `partner_staff` | `partner@dinevina.vn` | `v-hcmc-001`, `v-hcmc-002` |
| `partner_staff` | `partner2@dinevina.vn` | `v-hcmc-003` |
| `administrator` | `admin@dinevina.vn` | — |

In non-production environments, the local dev seed password defaults to `Demo12345` unless overridden via the `SEED_*_PASSWORD` environment variables. Never use this default in production.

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

Open <http://localhost:8080> for the customer portal, <http://localhost:8000/docs> for API documentation, and <http://localhost:8000/api/health> for the health check. The API stores its data in the PostgreSQL container, then creates the tables and demo data on first start. Compose does not include the partner and admin portals; run those with the commands in the next section. Before using any shared environment, change the example password in both `POSTGRES_PASSWORD` and `DATABASE_URL`. Stop with `docker compose down`; this preserves database data in a named volume.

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
./scripts/frontend.sh install
./scripts/frontend.sh dev:web      # http://127.0.0.1:5173
./scripts/frontend.sh dev:partner  # http://127.0.0.1:5174
./scripts/frontend.sh dev:admin    # http://127.0.0.1:5175
```

Each portal proxies `/api` to the local backend (`127.0.0.1:8000`).

### Localhost fullstack with PostgreSQL (without full Compose)

To run PostgreSQL 17 in a local container (`127.0.0.1:5432`) alongside hot-reloading FastAPI (`127.0.0.1:8000`) and Vite (`localhost:5173`) — for example across separate git worktrees — follow [the localhost fullstack setup skill](.devin/skills/localhost-fullstack-setup/SKILL.md):

1. Start `postgres:17-alpine` via `podman` or `docker` exposing `127.0.0.1:5432:5432` with `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` from `.env`.
2. Start Uvicorn with `DATABASE_URL` pointing to `127.0.0.1:5432` (do not use `@db:5432` from Compose `.env` when running on the host), then check `/api/health`. The API creates missing tables on an empty local database, so no SQL has to be run by hand. Deployed databases use versioned migrations instead; see the [migration guide](backend/migrations/README.md).
3. Start the portals via `./scripts/frontend.sh dev:web` (and `dev:partner`, `dev:admin`).

Run checks from the repository root:

```bash
ruff check backend       # pip environment (uses SQLite fallback when DATABASE_URL is unset)
pytest
# or, without activating .venv:
uv run ruff check backend
uv run pytest
./scripts/frontend.sh check:files
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```

When `DATABASE_URL` is unset locally, the backend falls back to a local SQLite file (`dinevina_f3.db`) for zero-daemon development. In GitHub Actions (`.github/workflows/ci.yml`), both `backend` (`pytest` + migration runner tests) and `e2e` (Playwright Chromium against FastAPI + all 3 Vite portals) run against disposable `postgres:17-alpine` service containers.

Some backend tests are skipped locally, which is expected:

- Migration runner tests need `MIGRATION_TEST_DATABASE_URL` set to a disposable PostgreSQL database, because they drop its `public` schema.
- Row-locking tests need PostgreSQL and are skipped on SQLite.
- Supabase and RustFS connection tests need `SUPABASE_URL` with its keys, or `TEST_RUSTFS_ENDPOINT`.

## Repository map

```text
apps/web/                 Customer SPA (https://dinevina.duckdns.org)
apps/partner/             Partner Portal SPA (https://dinevina-partner.duckdns.org)
apps/admin/               Admin Portal SPA (https://dinevina-admin.duckdns.org)
packages/shared/          Shared types, API clients, components, and styles
src/specs/                Spec Kit feature specifications
backend/migrations/       Versioned PostgreSQL migrations and guide
backend/app/              FastAPI endpoints, auth/CORS security, domain services
backend/tests/            Backend unit, RBAC, and integration tests
tests-e2e/                Cross-portal Playwright E2E suite
deployment/               EC2 backend, GCP database and portal hosting guides
docs/                     Engineering docs: ADRs, feature guides, test cases (index: docs/README.md)
.github/workflows/        CI, backend CD, and selective GCP frontend deployment
```

See [contribution workflow](CONTRIBUTING.md) before opening a pull request. Engineering docs (Markdown) belong in `docs/`; course reports, PDFs, screenshots, and videos belong in the Hugging Face dataset described below.

## Documentation archive

Documentation is split by type, and each file has one home:

- **GitHub `docs/`:** engineering docs that change with the code, such as ADRs, architecture, feature guides, and test cases. See the [index](docs/README.md).
- **[Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts):** course and media artifacts, such as PA submissions, weekly reports, meeting minutes, AI usage logs, and Git commit logs.

To upload course artifacts from your local `docs/` folder, join the DineVina organization with write access, install the [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli), authenticate with your own write-enabled token, and run:

```bash
bash scripts/upload-docs-hf.sh
```

The script uploads only `PAs/`, `weekly-reports/`, `meeting-minutes/`, `ai-usage/`, and `git-commit-log/`. It excludes dependencies and common secret and database file names. Review files first: the dataset is public. Also check that local folder names match the dataset, because a renamed folder is uploaded as a second copy. The script does not delete files removed locally.

## Delivery status

F1–F9 are implemented. Test results and known defects are in the [PA5 test report](docs/test-cases/pa5-test-execution-and-defect-report.md).

| Trigger | What runs |
| --- | --- |
| Push to `dev`, backend or deployment files | CI, then the API is deployed to AWS EC2 ([guide](deployment/README.md)) |
| Push to `dev`, portal files | Changed portals are built and deployed to GCP Nginx ([guide](deployment/gcp-frontend/README.md)) |
| Push to `main` | CI, then API and web images are published to GitHub Container Registry |
| Every 30 minutes | [Availability check](.github/workflows/availability-check.yml) of the portals and API |

PostgreSQL runs on GCP; see [the database guide](deployment/gcp-database.md).
