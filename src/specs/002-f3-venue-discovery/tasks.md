# Actionable Tasks: Functional Group F3 — Restaurant Discovery and Venue Details

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch**: `002-f3-venue-discovery`  
**Plan Reference**: `src/specs/002-f3-venue-discovery/plan.md`  

---

## Task Execution Checklist

- [x] **TASK-F3-01: Configure SQLAlchemy 2.0 & PostgreSQL Database Layer**
  * **Files**: `backend/app/database.py`, `backend/app/models.py`, `requirements.txt`, `pyproject.toml`
  * **Description**: Set up SQLAlchemy engine supporting `DATABASE_URL` (PostgreSQL 17 in Docker Compose and SQLite fallback for local CLI tests). Define `VenueModel` and `DishModel` with indexed filter columns (`status`, `district`, `cuisine`, `min_budget_vnd`, `max_capacity`).
  * **Verification**: Database tables create cleanly on startup without migration errors.

- [x] **TASK-F3-02: Define Pydantic v2 Data Contract Schemas**
  * **Files**: `backend/app/schemas.py`
  * **Description**: Author strict response schemas (`VenueSummaryOut`, `VenueDetailOut`, `MenuCategoryOut`, `DishOut`, `FilterOptionsOut`, `VenueListResponse`) aligned with Lương Thiện Nhân's F3 data contract and Hoàng Cao Phong's React UI props.
  * **Verification**: OpenAPI `/openapi.json` schema validates without warnings.

- [x] **TASK-F3-03: Author & Seed Validated F3 Venue/Menu Fixture**
  * **Files**: `backend/app/fixtures/f3_venues_fixture.json`, `backend/app/seed.py`
  * **Description**: Create idempotent seeder loading approved Ho Chi Minh City venues plus unapproved moderation fixtures (`pending`, `returned`, `rejected`), with explicit `is_sample` and `sample_label` fields. *(Expanded from initial 8+3 to 20 approved + 6 unapproved = 26 total venues.)*
  * **Verification**: Startup seed populates 26 total venues (20 approved, 6 unapproved) idempotently on both SQLite and PostgreSQL 17.

- [x] **TASK-F3-04: Implement `GET /api/venues` Search, Multi-Filter & Sort Endpoint**
  * **Files**: `backend/app/main.py`
  * **Description**: Implement keyword search (`q` matching venue name, cuisine, district, description, and dish names), multi-attribute filters (`district`, `cuisine`, `min_budget`, `max_budget`, `party_size`, `amenity`), sorting (`rating`, `price_asc`, `price_desc`, `capacity`, `name`), and pagination (`page`, `page_size`), strictly restricted to `status == 'approved'`.
  * **Verification**: Queries return only matching approved venues and validate invalid numeric bounds with `422 Unprocessable Entity`.

- [x] **TASK-F3-05: Implement `GET /api/venues/filters` & `GET /api/venues/{venue_id}` Endpoints**
  * **Files**: `backend/app/main.py`
  * **Description**: Implement dynamic filter metadata aggregation from approved venues and detailed single-venue retrieval (supporting both ID and slug lookup) with categorized menus (`menu_categories` and `dishes`). Return `404 Not Found` for non-existent or unapproved venues.
  * **Verification**: Approved venue returns `200 OK` with menu categories; unapproved venue returns `404 Not Found`.

- [x] **TASK-F3-06: Author & Execute Automated Integration Test Suite**
  * **Files**: `backend/tests/test_f3_discovery.py`, `backend/tests/test_health.py`
  * **Description**: Write automated `pytest` scenarios covering health status, approved-only isolation, keyword search across venues and dishes, each filter dimension, combined filters, sorting, empty result states, invalid parameter `422` errors, `404` on unapproved venue detail access, and `/api/v1/restaurants/*` aliases.
  * **Verification**: Verified on 2026-12-18: `24 passed, 2 skipped` (Supabase rollout tests skipped without `.env`) on both SQLite and `postgres:17-alpine`.

- [x] **TASK-F3-07: Prepare End-to-End Verification Log & Demo Video Narration Script**
  * **Files**: Archived in [DineVina-artifacts Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts) (originally `docs/weekly-reports/PA3_Week4-5/Kien/`, moved out of local git `docs/`)
  * **Description**: Document API contract, PostgreSQL schema, Spec Kit traceability, test outputs, and scene-by-scene narration script for the PA3 YouTube demo video.
  * **Verification**: Historical PA3 documentation archived in the public artifacts dataset.

---

## Remaining Open & Unverified Items (Reconciled 2026-12-18, #98)

- [x] **TASK-F3-08: Align Frontend Discovery Filter Bar with `/api/venues` & `/api/venues/filters` (`#59`, `#53`, `#82`)**
  * **Files**: `apps/web/src/App.tsx`, `apps/web/src/useDiscoveryState.ts`, `apps/web/src/DiscoveryFilters.tsx`, `apps/web/src/HeroSection.tsx`, `apps/web/src/discoveryConstants.ts`, `backend/app/schemas.py`
  * **Verification**: Filter dropdowns load deduplicated facets from `GET /api/venues/filters`, no-op `serviceType` dropdown removed, `offer` filters real `active_promotions`, and all 5 API sort modes are exposed. Verified via `tests-e2e/f3-bilingual-discovery.spec.ts`.
- [ ] **TASK-F3-09: Verify `PERF-01` Load Target & Add F3 Playwright E2E (`#82`)**
  * **Gap**: F3 Playwright E2E is now implemented and passing (`tests-e2e/f3-bilingual-discovery.spec.ts`), while `PERF-01` (`p95 <= 300 ms` at 50 req/s on 1,000 venues over 5 minutes) remains unverified.
- [ ] **TASK-F3-10: Verify Optional Supabase Rollout Sync Tests**
  * **Gap**: `test_supabase_rollout_venues_and_approval_status_guardrail` and `test_supabase_rollout_menu_categories_and_dishes_integrity` remain `SKIPPED` in offline/CI environments without Supabase credentials.

- [x] **TASK-F3-11: Support equivalent bilingual filter values**
  * **Files**: `backend/app/filter_taxonomy.py`, `backend/app/main.py`, `backend/app/schemas.py`, `backend/app/recommendation_service.py`, `backend/tests/test_f3_bilingual_filters.py`
  * **Verification**: Explicit exact-match district, cuisine, and amenity taxonomy preserves unknown values, raw-value queries, approved-only isolation, and F9 option compatibility. Verified on both SQLite and PostgreSQL (59 passed, 2 Supabase rollout tests skipped). Historical report `docs/test-cases/f3-venue-discovery.md` kept unchanged.

- [x] **TASK-F3-12: Localize the customer application**
  * **Files**: `packages/shared/src/i18n/`, `apps/web/src/i18n/`, `apps/web/src/*`, `tests-e2e/f3-bilingual-discovery.spec.ts`, `docs/adr/0006-bilingual-customer-i18n-and-f3-filter-taxonomy.md`
  * **Verification**: Customer portal supports VI (default) and EN across discovery, venue details/menu, booking, reservations, events, recommender, about, and auth flows; keyboard-accessible switcher in header, auth layout, and modals; `localStorage` persistence with session fallback; unchanged restaurant and dish names; verified via Playwright E2E.
