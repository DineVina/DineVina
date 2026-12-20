# Actionable Tasks: Functional Group F7 — Availability & Partner Dashboard

**Performed by:** Lương Thiện Nhân | **Reviewed by:** Nguyễn Trung Kiên | **Edited by:** Lương Thiện Nhân

**Spec Reference:** [spec.md](./spec.md)  
**Plan Reference:** [plan.md](./plan.md)  
**Implementation Branch:** `feat/PA4_F7_Nhan`  
**Related Issues:** `#67`, `#87`, `#88`, `#89`, `#93`, `#94`, `#95`, `#96`, `#97`, `#98`

---

## Task Execution Checklist *(Reconciled 2026-12-20 for Issue #88 UC-P04 & #93–#96)*

**Performed by:** Lương Thiện Nhân | **Reviewed by:** Nguyễn Trung Kiên | **Edited by:** Lương Thiện Nhân

- [x] **TASK-F7-01: Lock F5/F7 Schema and State Contract (`#93`, `#94`)**
  * **Files:** `src/specs/004-f7-availability-partner-dashboard/spec.md`, `backend/app/reservations_service.py`, `backend/app/availability_service.py`
  * **Description:** Confirm active capacity-holding states (`Pending confirmation`, `Confirmed`), shared reservation table shape, response-deadline behavior, and shared `venues` + `venue_availability_settings` `SELECT ... FOR UPDATE` enforcement across F5 and F7.
  * **Verification:** Verified on 2026-12-20: F5 `create_reservation` and `partner_confirm` enforce F7 operating hours, `default_slot_capacity`, and `venue_blocked_slots` under shared PostgreSQL row locking.

- [x] **TASK-F7-02: Add Availability Persistence Models and PostgreSQL Migration**
  * **Files:** `backend/app/models.py`, `backend/app/migrate.py`, `backend/app/migration_baseline.json`, `backend/migrations/002_f7_availability_dashboard.sql`, `backend/migrations/README.md`
  * **Description:** Add `venue_availability_settings`, `venue_operating_hours`, `venue_blocked_slots`, F5-compatible reservation read models, and `event_inquiries` with indexes/constraints.
  * **Verification:** Verified on 2026-12-18: `Base.metadata.create_all()` succeeds on SQLite and `postgres:17-alpine`; `test_migration_runner.py` passes `10/10` on `postgres:17-alpine`.

- [x] **TASK-F7-03: Define F7 Pydantic Contracts and Actor Guardrails (`#96`, `PERF-04`)**
  * **Files:** `backend/app/schemas.py`, `backend/app/auth.py`, `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Add typed schemas for settings, hours, blocks, availability, dashboard rows/summary, validation errors, and role enforcement (`partner_staff` for writes; `administrator` read-only).
  * **Verification:** Verified on 2026-12-20: Reconciled `VENUE_ACCESS_DENIED` with F2/F4/F8, added `_PARTNER_WRITE_DEPENDENCY` blocking admin writes (`403 FORBIDDEN_ROLE`), and capped dashboard `page_size` at `50` (`PERF-04`).

- [x] **TASK-F7-04: Implement Availability Settings and Blocked-slot Service/API (`#94`, `#96`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Implement GET/PUT availability settings with revision checking and transactional operating-hour updates; implement create/list/cancel blocked slots with overlap, past-range, editable-venue, and confirmed-reservation conflict validation.
  * **Verification:** Verified on 2026-12-20: Added PostgreSQL `SELECT ... FOR UPDATE` on `venues` + `venue_availability_settings`, `409 VENUE_NOT_EDITABLE`, 7-day completeness (`422 MISSING_OPERATING_DAYS`), non-past blocks in `Asia/Ho_Chi_Minh`, and reconciled spec error codes (`REVISION_CONFLICT`, `CONFIRMED_RESERVATION_CONFLICT`, `CAPACITY_REDUCTION_CONFLICT`).

- [x] **TASK-F7-05: Implement Public Slot Calculation (`#93`, `#95`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/reservations_service.py`, `backend/app/main.py`
  * **Description:** Implement `GET /api/venues/{venue_id}/availability` using weekly hours, blocked ranges, active reservation holds, closed weekdays, past slots, and non-negative capacity calculation.
  * **Verification:** Verified on 2026-12-20: `_now()` uses `Asia/Ho_Chi_Minh`, today's past slots emit `"Past"`, and slot statuses follow PascalCase (`"Available"`, `"Sold out"`, `"Blocked"`, `"Past"`).

- [x] **TASK-F7-06: Implement Partner Dashboard Aggregation API (`PERF-04`)**
  * **Files:** `backend/app/availability_service.py`, `backend/app/main.py`
  * **Description:** Implement dashboard summary, paginated reservation/event queues, filters, sorting, nearest deadline, and owned-venue isolation.
  * **Verification:** Verified on 2026-12-20: `page_size` capped at `le=50` (`422` above 50) and timestamps serialized in `Asia/Ho_Chi_Minh`.

- [x] **TASK-F7-07: Seed Idempotent F7 Demo Data**
  * **Files:** `backend/app/seed.py`, `backend/app/fixtures/f7_availability_dashboard_fixture.json`
  * **Description:** Seed availability settings/hours for approved venues plus demo blocked slots, reservations in meaningful states, and event inquiries using future relative dates in `Asia/Ho_Chi_Minh`.
  * **Verification:** Idempotent seeding works on SQLite and `postgres:17-alpine`.

- [x] **TASK-F7-08: Generate and Retain Backend Test Suite (`#88`, `#93`–`#96`)**
  * **Files:** `backend/tests/test_f7_availability_dashboard.py`, `backend/tests/test_rbac_roles.py`
  * **Description:** Implement pytest coverage derived from all Spec Kit acceptance scenarios while preserving existing health/F3/F5 tests.
  * **Verification:** Verified on 2026-12-20: covers UC-P04 edge rules, `#93` F5/F7 sync, `#94` PostgreSQL concurrency, `#95` Vietnam clock past-slot tests, and `#96` reconciled error contracts.

- [x] **TASK-F7-09: Implement React Availability Management UI**
  * **Files:** `apps/partner/src/PartnerF7Panel.tsx`, `apps/partner/src/PartnerAvailabilityTab.tsx`, `packages/shared/src/styles/base.css`, `apps/web/src/BookingModal.tsx`
  * **Description:** Build weekly hours/capacity editor, blocked-slot creation/cancellation, revision/timestamp display, conflict details & navigation, stale-revision refresh CTA, cancelled-block audit toggle, and responsive accessible layout.
  * **Verification:** Verified on 2026-12-20: `check:files`, `build`, and Playwright E2E CRUD + reload persistence + `360px` viewport pass.

- [x] **TASK-F7-10: Implement React Partner Dashboard UI**
  * **Files:** `apps/partner/src/PartnerF7Panel.tsx`, `apps/partner/src/PartnerDashboardTab.tsx`, `packages/shared/src/api/partnerAvailabilityApi.ts`
  * **Description:** Build summary cards, reservation/event queues, `status`/`date`/`query` filters, empty/error/retry states, and responsive layout.
  * **Verification:** Verified on 2026-12-20: `PartnerDashboardTab.tsx` extracted under 20 KB with `date` filter support.

- [ ] **TASK-F7-11: Final Integration Verification and Evidence (`#88`, `#93`–`#96`)**
  * **Files:** `tests-e2e/f7-partner-dashboard.spec.ts`, `backend/tests/test_f7_availability_dashboard.py`, `docs/f7-uc-p04-availability.md`
  * **Description:** Run backend tests, lint, frontend build, E2E suite on PostgreSQL, inspect git diff, and verify `PERF-02` load benchmark.
  * **Evidence & Gap:** Code, tests, and Playwright E2E for `#88` and `#93`–`#96` are complete; `PERF-02` (`p95 <= 500 ms`) formal load benchmark remains outside this UC-P04 PR.
