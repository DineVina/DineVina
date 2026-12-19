# Actionable Tasks: Functional Group F7 — Availability & Partner Dashboard

**Performed by:** Lương Thiện Nhân | **Reviewed by:** Nguyễn Trung Kiên | **Edited by:** Lương Thiện Nhân

**Spec Reference:** [spec.md](./spec.md)  
**Plan Reference:** [plan.md](./plan.md)  
**Implementation Branch:** `feat/PA4_F7_Nhan`  
**Related Issues:** `#67`, `#87`, `#88`, `#89`, `#93`, `#94`, `#95`, `#96`, `#97`, `#98`

---

## Task Execution Checklist *(Reconciled 2026-12-18 against code, SQLite, PostgreSQL 17, & Playwright E2E — #98)*

**Performed by:** Lương Thiện Nhân | **Reviewed by:** Nguyễn Trung Kiên | **Edited by:** Lương Thiện Nhân

- [ ] **TASK-F7-01: Lock F5/F7 Schema and State Contract (`#93`, `#94`)**
  * **Files:** `src/specs/004-f7-availability-partner-dashboard/spec.md`, archived `PA4-Tasks.md` in [DineVina-artifacts Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts)
  * **Description:** Confirm active capacity-holding states (`Pending confirmation`, `Confirmed`), shared reservation table shape, response-deadline behavior, and the boundary that F7 does not implement F5 decision endpoints.
  * **Evidence & Gap:** Table schemas and state names are aligned, but runtime slot capacity/blocked-slot enforcement and PostgreSQL row locking between F5 and F7 are still misaligned (`#93`, `#94`).

- [x] **TASK-F7-02: Add Availability Persistence Models and PostgreSQL Migration**
  * **Files:** `backend/app/models.py`, `backend/app/migrate.py`, `backend/app/migration_baseline.json`, `backend/migrations/002_f7_availability_dashboard.sql`, `backend/migrations/README.md`
  * **Description:** Add `venue_availability_settings`, `venue_operating_hours`, `venue_blocked_slots`, F5-compatible reservation read models, and `event_inquiries` with indexes/constraints.
  * **Verification:** Verified on 2026-12-18: `Base.metadata.create_all()` succeeds on SQLite and `postgres:17-alpine`; `test_migration_runner.py` passes `10/10` on `postgres:17-alpine`.

- [ ] **TASK-F7-03: Define F7 Pydantic Contracts and Actor Guardrails (`#96`, `PERF-04`)**
  * **Files:** `backend/app/schemas.py`, `backend/app/auth.py`, `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Add typed schemas for settings, hours, blocks, availability, dashboard rows/summary, validation errors, and header-based actor resolution with `partner_staff` role enforcement.
  * **Evidence & Gap:** Schemas and `401 AUTH_REQUIRED` / `403 FORBIDDEN_ROLE` work, **but** venue ownership denial emits `VENUE_ACCESS_DENIED` instead of spec `FORBIDDEN_VENUE` (`#96`), and dashboard `page_size` allows `le=100` instead of `le=50` (`main.py:714`).

- [ ] **TASK-F7-04: Implement Availability Settings and Blocked-slot Service/API (`#94`, `#96`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Implement GET/PUT availability settings with revision checking and transactional replacement of operating hours; implement create/list/cancel blocked slots with overlap and confirmed-reservation conflict validation.
  * **Evidence & Gap:** CRUD and conflict tests pass on SQLite and `postgres:17-alpine`, **but** error codes diverge from spec (`REVISION_CONFLICT` vs `STALE_AVAILABILITY_REVISION`, `CONFIRMED_RESERVATION_CONFLICT` vs `BLOCKED_SLOT_CONFLICT`, `CAPACITY_REDUCTION_CONFLICT` vs `CAPACITY_CONFLICT`, `#96`), and writes lack `SELECT ... FOR UPDATE` locking (`#94`).

- [ ] **TASK-F7-05: Implement Public Slot Calculation (`#93`, `#95`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Implement `GET /api/venues/{venue_id}/availability` using weekly hours, blocked ranges, active reservation holds, closed weekdays, past slots, and non-negative capacity calculation.
  * **Evidence & Gap:** Future-date slot generation, closed-day handling, and block overlays pass on SQLite and `postgres:17-alpine`, **but** `_now()` uses UTC instead of `Asia/Ho_Chi_Minh`, today's past slots are not marked unavailable (`#95`), and statuses are lowercase (`"available"`/`"unavailable"`/`"blocked"`) rather than `"Available"`/`"Sold out"`/`"Blocked"`/`"Past"`.

- [ ] **TASK-F7-06: Implement Partner Dashboard Aggregation API (`#97`, `PERF-04`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Implement dashboard summary, paginated reservation/event queues, filters, sorting, nearest deadline, and owned-venue isolation.
  * **Evidence & Gap:** Aggregation works on fresh `postgres:17-alpine`, **but** `page_size` allows up to `100` instead of `50` (`main.py:714`), and dashboard pending counts fail time-dependently on aged DBs (`#97`).

- [ ] **TASK-F7-07: Seed Idempotent F7 Demo Data (`#97`)**
  * **Files:** `backend/app/seed.py`, `backend/app/fixtures/f7_availability_dashboard_fixture.json`
  * **Description:** Seed availability settings/hours for approved venues plus demo blocked slots, reservations in meaningful states, and event inquiries using future relative dates.
  * **Evidence & Gap:** Idempotent seeding works on SQLite and `postgres:17-alpine`, **but** seeded pending reservations expire after `10`/`25` minutes, causing `test_dashboard_summary_filters_and_admin_access` to fail on DBs >30m old (`#97`).

- [ ] **TASK-F7-08: Generate and Retain Backend Test Suite (`#94`–`#97`)**
  * **Files:** `backend/tests/test_f7_availability_dashboard.py`
  * **Description:** Implement pytest coverage derived from all Spec Kit acceptance scenarios while preserving existing health/F3 tests.
  * **Evidence & Gap:** `9/9` pass on a fresh `postgres:17-alpine` DB and `ruff check` passes, **but** `test_dashboard_summary_filters_and_admin_access` fails on aged SQLite (`8 passed, 1 failed` — `#97`), and regression tests for `#94` (PostgreSQL concurrency), `#95` (past slots), and `#96` (spec error codes) are missing.

- [ ] **TASK-F7-09: Implement React Availability Management UI**
  * **Files:** `frontend/src/PartnerF7.tsx`, `frontend/src/staffReservations.css`, `frontend/src/WorkspaceModal.tsx`, `frontend/src/App.tsx`
  * **Description:** Build weekly hours/capacity editor, blocked-slot creation/cancellation, validation/conflict display, revision refresh behavior, and responsive accessible layout.
  * **Evidence & Gap:** Implemented in `PartnerF7.tsx`; `bun run build`, `check:files`, and read-only tab E2E pass against `postgres:17-alpine`, **but** saving settings (`PUT`) and creating/cancelling blocked slots (`POST`/`DELETE`) with reload persistence have not been verified in Playwright E2E.

- [ ] **TASK-F7-10: Implement React Partner Dashboard UI**
  * **Files:** `frontend/src/PartnerF7.tsx`, `frontend/src/staffReservations.css`, `frontend/src/App.tsx`
  * **Description:** Build summary cards, reservation/event queues, filters, empty/error/retry states, and responsive tables/cards.
  * **Evidence & Gap:** Implemented in `PartnerF7.tsx`; `bun run build` and `f7-partner-dashboard.spec.ts` read check (`DVF70001` visible) pass against `postgres:17-alpine`, **but** `date` filter control is absent from UI and filter/pagination/retry flows lack E2E coverage.

- [ ] **TASK-F7-11: Final Integration Verification and Evidence (`#93`–`#97`)**
  * **Files:** `frontend/tests-e2e/f7-partner-dashboard.spec.ts`, `backend/tests/test_f7_availability_dashboard.py`, archived PA4 artifacts in [DineVina-artifacts Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts)
  * **Description:** Run backend tests, lint, frontend build, E2E suite, inspect git diff, capture demo evidence, and verify `PERF-02` / F5+F7 integration on PostgreSQL.
  * **Evidence & Gap:** Blocked on `#93`–`#97`, `PERF-02` load testing, and F5+F7 mutation E2E tests.
