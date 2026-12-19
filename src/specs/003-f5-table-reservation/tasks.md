# Actionable Tasks: Functional Group F5 — Table Reservation Requests & Lifecycle

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch:** `003-f5-table-reservation` (`research/PA4_Kien`)  
**Plan Reference:** [plan.md](./plan.md)  
**Spec Reference:** [spec.md](./spec.md)  
**Related Issues:** `#65`, `#67`, `#79`, `#85`, `#87`, `#93`, `#94`, `#98`, `#99`

---

## Task Execution Checklist *(Reconciled 2026-12-18 against code, SQLite, PostgreSQL 17, & Playwright E2E — #98)*

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

- [ ] **TASK-F5-01: Confirm Sprint Scope, Role Contracts & F5/F7 Schema Boundary (`#93`, `#94`)**
  * **Participants:** Nguyễn Trung Kiên, Lương Thiện Nhân, Võ Mỹ Ngọc, Trương Khánh Duy
  * **Description**: Confirm F5 & F7 scope from PA3 Project Plan §3.1 at Sprint Planning. Lock `Customer` / `Partner Staff` / `Administrator` session/role dependency with Ngọc & Duy, and finalize shared slot capacity, blocked-slot lookup, and transaction boundary with Nhân (F7).
  * **Evidence & Gap**: Header contract (`auth.py`) and table schemas are implemented, but F5/F7 slot capacity, operating hours, blocked-slot enforcement, and shared PostgreSQL locking are not yet unified (`#93`, `#94`).

- [ ] **TASK-F5-02: Extend Relational Models & Migration/Seed Setup**
  * **Files**: `backend/app/models.py`, `backend/app/seed.py`, `backend/app/fixtures/f5_reservations_fixture.json`, `backend/app/migrate.py`, `backend/app/migration_baseline.json`, `backend/migrations/001_f5_reservations.sql`
  * **Description**: Add `ReservationModel` (`reservations`) and `ReservationStatusHistoryModel` (`reservation_status_history`) with composite `(venue_id, reserved_date, reserved_time, status)` indexing, foreign keys, and idempotent demo fixture records spanning all 8 reservation states.
  * **Evidence & Gap**: Schema initializes cleanly on SQLite and `postgres:17-alpine` (`test_migration_runner.py`: 10/10 pass on PostgreSQL 17); however `f5_reservations_fixture.json` only seeds 3 states (`Confirmed`, `Pending confirmation`, `Completed`), not all 8 states.

- [x] **TASK-F5-03: Define F5 Pydantic v2 Schemas & Error Envelopes**
  * **Files**: `backend/app/schemas.py`
  * **Description**: Author typed request/response contracts for slot availability (`SlotAvailabilityOut`), reservation creation/detail/list (`ReservationCreateIn`, `ReservationOut`, `ReservationStatusHistoryOut`), decision/cancel payloads (`ReasonActionIn`), admin support search, and `STD-01` structured error responses (including `suggested_slots` and `venue_hotline`).
  * **Verification**: Verified via `ruff check` and 15/15 `test_f5_reservations.py` tests on SQLite and `postgres:17-alpine`.

- [ ] **TASK-F5-04: Implement Atomic Slot Availability & Customer Reservation Flow (`UC-C08`–`UC-C11`) (`#93`)**
  * **Files**: `backend/app/reservations_service.py`, `backend/app/auth.py`, `backend/app/main.py`
  * **Description**: Implement `GET /api/venues/{venue_id}/availability`, `POST /api/reservations` (idempotency + atomic slot capacity hold + adjacent slot suggestions on `409`), `GET /api/reservations`, `GET /api/reservations/{id}`, and `POST /api/reservations/{id}/cancel` (enforcing exact 2-hour cutoff and hotline return).
  * **Evidence & Gap**: Customer booking, idempotency, 2h cutoff, and closed-day `VENUE_CLOSED` pass 15/15 pytest and 9/9 customer Playwright E2E on `postgres:17-alpine`. **Not yet complete:** `create_reservation` still reads `venue.max_capacity` and `venue.opening_hours` instead of F7 `default_slot_capacity`, per-day operating hours, and `venue_blocked_slots` (`#93`).

- [ ] **TASK-F5-05: Implement Partner Decisions, Operational Cancel & Attendance (`UC-P06`, `UC-P11`, `UC-P12`) (`#93`, `#94`, `#99`)**
  * **Files**: `backend/app/reservations_service.py`, `backend/app/main.py`
  * **Description**: Implement `confirm`, `decline` (mandatory reason), `cancel` (`Cancelled by restaurant` with mandatory reason + customer notification `FR-5.8`), `check-in` (`Completed`), and `no-show` (`No-show` after 30-min grace period), plus lazy 30-minute partner-response expiry (`Expired`). Enforce `partner_staff` venue ownership (`SEC-04`).
  * **Evidence & Gap**: State transitions and ownership checks pass on SQLite and `postgres:17-alpine`. **Not yet complete:** `partner_confirm` does not use F7 capacity/blocked slots (`#93`); `partner_cancel` lacks email notification via Google SMTP (`FR-5.8`, `#99`); 20-request concurrent PostgreSQL verification (`REL-01`, `#94`) is missing.

- [x] **TASK-F5-06: Implement Admin Support History Investigation (`UC-A04`)**
  * **Files**: `backend/app/main.py`, `backend/app/reservations_service.py`
  * **Description**: Implement `GET /api/admin/reservations/support` and `GET /api/admin/reservations/{id}` scoped strictly to `administrator` role (`403` for customer/partner), returning full chronological `reservation_status_history`.
  * **Verification**: Verified on 2026-12-18 via `test_f5_reservations.py` on both SQLite and `postgres:17-alpine`.

- [x] **TASK-F5-07: Generate & Retain Automated Pytest Integration Suite (`PA4 §E`)**
  * **Files**: `backend/tests/test_f5_reservations.py`
  * **Description**: Generate and retain automated `pytest` tests verifying slot availability, request creation + idempotency, 2-hour cancel cutoff boundary, 30-minute expiry window, capacity accounting, partner cancel/attendance transitions, role isolation (`401`/`403`), and admin history retrieval—while keeping all existing F3/health tests passing.
  * **Verification**: Verified on 2026-12-18: `15 passed, 1 skipped` (Supabase reachability skipped without `.env`) on both SQLite and `postgres:17-alpine`. *(Concurrency & load tests tracked in `TASK-F5-05` / `TASK-F5-09`.)*

- [ ] **TASK-F5-08: Verify Frontend Integration & Update Architecture/Demo Artifacts**
  * **Files**: `frontend/tests/f5-reservations.spec.ts`, `frontend/src/PartnerReservations.tsx`, `frontend/src/AdminReservations.tsx`, archived PA4 artifacts in [DineVina-artifacts Hugging Face dataset](https://huggingface.co/datasets/DineVina/DineVina-artifacts)
  * **Description**: Verify customer, partner, and admin screens operate end-to-end against persisted F5 & F7 backend data; cross-check C4 Level 2 & Level 3 diagrams against the integrated submission commit; record and upload the narrated PA4 YouTube demo video.
  * **Evidence & Gap**: Frontend builds cleanly (`bun run build`) and Customer E2E (`frontend/tests/f5-reservations.spec.ts`: 9/9) passes against `postgres:17-alpine`, but Partner and Admin UI flows have no Playwright E2E coverage yet.

- [ ] **TASK-F5-09: Verify `PERF-02` Latency & `REL-03` Fault Injection (Open)**
  * **Gap**: No `p95 <= 500 ms` load benchmark (`PERF-02`) and no database-outage `503` rollback test (`REL-03`) have been executed yet.
