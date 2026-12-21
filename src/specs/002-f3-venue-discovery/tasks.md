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

- [ ] **TASK-F3-08: Align Frontend Discovery Filter Bar with `/api/venues` & `/api/venues/filters` (`#59`, `#53`, `#82`)**
  * **Files**: `frontend/src/App.tsx`, `frontend/src/DiscoveryFilters.tsx`, `backend/app/schemas.py`
  * **Gap**: Frontend hardcodes filter options instead of reading `available_filters`, and `offer` / `serviceType` dropdowns are no-ops against `VenueSummaryOut`.
- [ ] **TASK-F3-09a: Add F3 Playwright E2E (`#82`)**
  * **Gap**: A dedicated Playwright suite for discovery, filters and detail is tracked separately.
- [x] **TASK-F3-09b: Execute the `PERF-01` benchmark (`#148`)**
  * **Result**: Ran the five-minute local 50 req/s workload with 1,000 labeled venues on PostgreSQL 17. The baseline missed the latency target. After shortening connection lifetimes and reducing reads, p95 reached 20.93 ms with 0% errors. See the [workload, before/after results and bottleneck notes](../../../docs/test-cases/f3-perf-01.md).
- [ ] **TASK-F3-10: Verify Optional Supabase Rollout Sync Tests**
  * **Gap**: `test_supabase_rollout_venues_and_approval_status_guardrail` and `test_supabase_rollout_menu_categories_and_dishes_integrity` remain `SKIPPED` in offline/CI environments without Supabase credentials.
