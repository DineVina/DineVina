# Actionable Tasks: Functional Group F5 — Table Reservation Requests & Lifecycle

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch:** `003-f5-table-reservation` (`research/PA4_Kien`)  
**Plan Reference:** [plan.md](./plan.md)  
**Spec Reference:** [spec.md](./spec.md)  
**Related Issues:** `#65`, `#67`, `#79`, `#85`, `#87`, `#93`, `#94`, `#98`, `#99`, `#225` (PR `#236`)

---

## Task Execution Checklist *(Reconciled 2026-12-26 against `dev` code, tests, & Playwright E2E)*

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

- [x] **TASK-F5-01: Confirm Sprint Scope, Role Contracts & F5/F7 Schema Boundary (`#93`, `#94`)**
  * **Participants:** Nguyễn Trung Kiên, Lương Thiện Nhân, Võ Mỹ Ngọc, Trương Khánh Duy
  * **Description**: Confirm F5 & F7 scope from PA3 Project Plan §3.1 at Sprint Planning. Lock `Customer` / `Partner Staff` / `Administrator` session/role dependency with Ngọc & Duy, and finalize shared slot capacity, blocked-slot lookup, and transaction boundary with Nhân (F7).
  * **Verification**: Reconciled via DB-backed `auth.py` (F1, ADR 0005) and shared `availability_service.py` / `reservations_service.py` `SELECT ... FOR UPDATE` locking across F5 & F7 (`#93`, `#94`, [ADR 0010](../../../docs/adr/0010-availability-scope-and-recovery.md)).

- [ ] **TASK-F5-02: Extend Relational Models & Migration/Seed Setup**
  * **Files**: `backend/app/models.py`, `backend/app/seed.py`, `backend/app/fixtures/f5_reservations_fixture.json`, `backend/app/migrate.py`, `backend/app/migration_baseline.json`, `backend/migrations/001_f5_reservations.sql`
  * **Description**: Add `ReservationModel` (`reservations`) and `ReservationStatusHistoryModel` (`reservation_status_history`) with composite `(venue_id, reserved_date, reserved_time, status)` indexing, foreign keys, and idempotent demo fixture records spanning all 8 reservation states.
  * **Evidence & Gap**: Schema initializes cleanly on SQLite and `postgres:17-alpine` (`test_migration_runner.py`); however `f5_reservations_fixture.json` still only seeds 3 states (`Confirmed`, `Pending confirmation`, `Completed`), not all 8 states.

- [x] **TASK-F5-03: Define F5 Pydantic v2 Schemas & Error Envelopes**
  * **Files**: `backend/app/schemas.py`
  * **Description**: Author typed request/response contracts for slot availability (`SlotAvailabilityOut`), reservation creation/detail/list (`ReservationCreateIn`, `ReservationOut`, `ReservationStatusHistoryOut`), decision/cancel payloads (`ReasonActionIn`), admin support search, and `STD-01` structured error responses (including `suggested_slots` and `venue_hotline`).
  * **Verification**: Verified via `ruff check` and `backend/tests/test_f5_reservations.py`.

- [x] **TASK-F5-04: Implement Atomic Slot Availability & Customer Reservation Flow (`UC-C08`–`UC-C11`) (`#93`)**
  * **Files**: `backend/app/reservations_service.py`, `backend/app/availability_service.py`, `backend/app/auth.py`, `backend/app/main.py`
  * **Description**: Implement `GET /api/venues/{venue_id}/availability`, `POST /api/reservations` (idempotency + atomic slot capacity hold + adjacent slot suggestions on `409`), pending withdrawal ([ADR 0011](../../../docs/adr/0011-pending-reservation-withdrawal.md)), `GET /api/reservations`, `GET /api/reservations/{id}`, and `POST /api/reservations/{id}/cancel` (enforcing exact 2-hour cutoff and hotline return).
  * **Verification**: `create_reservation` and `get_venue_availability` delegate to F7 `availability_service.py` enforcing `operating_hours`, `default_slot_capacity`, and `venue_blocked_slots` (`#93`, `#95`). Verified via `test_f5_reservations.py`, `test_f7_availability_dashboard.py`, `tests-e2e/f5-reservations.spec.ts`, and `tests-e2e/f5-time-picker.spec.ts`.

- [x] **TASK-F5-05: Implement Partner Decisions, Operational Cancel & Attendance (`UC-P06`, `UC-P11`, `UC-P12`) (`#93`, `#94`, `#99`, `#225`)**
  * **Files**: `backend/app/reservations_service.py`, `backend/app/cancellation_email.py`, `backend/app/reservation_expiry_sweeper.py`, `backend/app/reservation_expiry_email.py`, `backend/app/smtp_delivery.py`, `backend/app/main.py`
  * **Description**: Implement `confirm`, `decline` (mandatory reason), `cancel` (`Cancelled by restaurant` with mandatory reason + customer notification `FR-5.8`), `check-in` (`Completed`), and `no-show` (`No-show` after 30-min grace period), plus 60-minute partner-response expiry (`Expired`) with queued email to both sides. Enforce `partner_staff` venue ownership (`SEC-04`).
  * **Verification**: `partner_confirm` shares F7 capacity/blocked-slot checks and PostgreSQL row locking (`#93`, `#94`); `partner_cancel` queues verified-recipient cancellation email (`#99`, `0003_cancellation_email.sql`, `0009_verify_cancellation_recipients.sql`, [ADR 0004](../../../docs/adr/0004-cancellation-email.md)); 60-min expiry sweeper and dual-side email queue implemented (`#225`, PR `#236`, `0010_reservation_expiry_emails.sql`, [ADR 0012](../../../docs/adr/0012-reservation-expiry-notifications.md), `test_reservation_expiry_email.py`). Live SMTP delivery requires operator enablement and inbox check.

- [x] **TASK-F5-06: Implement Admin Support History Investigation (`UC-A04`)**
  * **Files**: `backend/app/main.py`, `backend/app/reservations_service.py`
  * **Description**: Implement `GET /api/admin/reservations/support` and `GET /api/admin/reservations/{id}` scoped strictly to `administrator` role (`403` for customer/partner), returning full chronological `reservation_status_history`.
  * **Verification**: Verified via `test_f5_reservations.py` and `tests-e2e/admin-support.spec.ts`.

- [x] **TASK-F5-07: Generate & Retain Automated Pytest Integration Suite (`PA4 §E`)**
  * **Files**: `backend/tests/test_f5_reservations.py`, `backend/tests/test_reservation_expiry_email.py`
  * **Description**: Generate and retain automated `pytest` tests verifying slot availability, request creation + idempotency, 2-hour cancel cutoff boundary, 60-minute expiry window + email queue, capacity accounting, partner cancel/attendance transitions, role isolation (`401`/`403`), and admin history retrieval—while keeping all existing F3/health tests passing.
  * **Verification**: Verified on `dev` (see [src/specs/README.md](../README.md) for current `pytest` run results).

- [x] **TASK-F5-08: Verify Frontend Integration & Update Architecture/Demo Artifacts**
  * **Files**: `tests-e2e/f5-reservations.spec.ts`, `tests-e2e/f5-time-picker.spec.ts`, `tests-e2e/f5-uc-p06.spec.ts`, `tests-e2e/partner-portal.spec.ts`, `tests-e2e/admin-portal.spec.ts`, `tests-e2e/admin-support.spec.ts`, `src/specs/003-f5-table-reservation/pa5-uc-p06-execution.md`
  * **Description**: Verify customer, partner, and admin screens operate end-to-end against persisted F5 & F7 backend data; cross-check C4 Level 2 & Level 3 diagrams against the integrated submission commit; record PA5 execution notes.
  * **Verification**: Customer, Partner, and Admin Playwright E2E suites are present and maintained on `dev` (`tests-e2e/f5-*.spec.ts`, `partner-portal.spec.ts`, `admin-portal.spec.ts`, `admin-support.spec.ts`).

- [ ] **TASK-F5-09: Verify `PERF-02` Latency & `REL-03` Fault Injection (Open)**
  * **Gap**: No `p95 <= 500 ms` load benchmark (`PERF-02`) and no database-outage `503` rollback test (`REL-03`) have been executed yet.
