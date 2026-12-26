# Test Cases — F5: Table Reservation Requests (`UC-C09` & Lifecycle Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

**Scope:** Dedicated **10 `UC-C09` functional test cases** (`TC-C09-01`..`TC-C09-10`, aligned 1-to-1 with `DineVina PA5 - Test Cases.xlsx` and `DineVina PA5 - Test Report.xlsx`) plus **8 F5 lifecycle regression cases** covering `UC-C08`, `UC-C10`, `UC-C11`, `UC-P06`, `UC-P11`, `UC-P12`, and `UC-A04`.

**Pinned Release:** `DineVina/DineVina` branch `dev` commit `06b6d83` (`2026-12-22`, ICT).  
**Current status:** re-checked on `dev` `e477c8f` on `2026-12-26`; see [section 7](#7-re-check-on-2026-12-26-dev-e477c8f). The result tables below stay as recorded on `2026-12-22`.  
**Automated Suites:** `backend/tests/test_f5_reservations.py` (`26 passed, 1 PostgreSQL-only concurrency test skipped`), `backend/tests/test_rbac_roles.py` (`24 passed`), `tests-e2e/f5-reservations.spec.ts` (`7 passed`), and `tests-e2e/f5-uc-p06.spec.ts` (`2 passed`).  
**Spec:** `src/specs/003-f5-table-reservation/spec.md` (`FR-5.1`–`FR-5.10`, `FR-7.3`). Related issues: `#79`, `#85`, `#109`.

## 1. `UC-C09` — Submit a Table Reservation Request (10 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

| Function/Feature ID | Case ID | Test case name | Test step | Expected Result (ER) | Actual Result | Status | Tester | Tested Date | Remark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-C09 | **TC-C09-01** | Create a pending table request | Sign in as a customer. Pick an available future `19:00` slot for two guests. Enter valid contact data and submit. | HTTP `201`. A single reservation code appears with `Pending confirmation`, a response deadline (60 minutes since `2026-12-24`; 30 minutes in the build tested here), and capacity held. | API returned `201` with code `DV-E0021F`, status `Pending confirmation`, `response_deadline` set, and remaining capacity decremented `24 → 22`. Playwright `f5-reservations.spec.ts` also passed creation, tracking, and reload flow. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Verified via `verify_uc_c09.py` & Playwright Chrome on `dev` `06b6d83`. |
| UC-C09 | **TC-C09-02** | Require a customer session to submit | With no session (and separately with spoofed `X-User-Id`/`X-User-Role` headers), submit the valid fixture payload to `POST /api/reservations`. | HTTP `401 AUTH_REQUIRED` and no reservation is created. | Both unauthenticated and spoofed-header requests returned `401 AUTH_REQUIRED` with no reservation created (also verified live on `https://dinevina.duckdns.org/api/reservations`). | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Real F1 auth replaced demo headers (PR `#125`). |
| UC-C09 | **TC-C09-03** | Prevent a partner from placing a customer request | Repeat the valid create request authenticated as a dedicated `partner_staff` account. | HTTP `403 FORBIDDEN_ROLE` and no reservation is created. | `POST /api/reservations` with `partner_staff` bearer token returned `403 FORBIDDEN_ROLE` and created no reservation. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Verified via `verify_uc_c09.py` and `test_f5_reservations.py`. |
| UC-C09 | **TC-C09-04** | Reject a missing phone number | Open an available slot, leave the contact phone blank (`"   "`), and attempt to submit. | HTTP `422` at API; in UI, the required-phone message appears, the phone receives focus, and the form does not submit. | Blank `customer_phone` (`"   "`) returned `422 string_too_short`. Vietnamese required-phone UI validation (PR `#197`) passed in `f5-reservations.spec.ts`. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Localized validation added in PR `#197`. |
| UC-C09 | **TC-C09-05** | Reject an invalid phone number | Enter a phone value that cannot be accepted (`"abc"`), then submit. | A Vietnamese phone-format validation message appears in the UI and the request is not sent. At the API, a value shorter than 6 characters returns `422`. | `customer_phone="abc"` returned `422 string_too_short` without creating a reservation; Playwright `f5-reservations.spec.ts` passed phone validation. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | The API checks length only; see `BUG-F5-01` in section 7. |
| UC-C09 | **TC-C09-06** | Preserve idempotency after a lost response | Repeat `POST /api/reservations` with the same `idempotency_key`; in Playwright, lose the first response after creation and retry from the UI. | The same key returns the existing reservation without double-holding capacity. | Repeating `POST /api/reservations` with `idempotency_key=c09-idem-01` returned `200` with the same ID (`DV-E0021F`) and kept remaining capacity at `22`. Playwright retry scenario passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | `UC-C09` A6. |
| UC-C09 | **TC-C09-07** | Offer another slot after a capacity conflict | Fill the target slot (`20:00`) to capacity, then submit another request for `2` guests with adjacent slots open. | HTTP `409 SLOT_FULL` with adjacent `suggested_slots`; UI indicates the conflict, offers suggestions, and retains contact data. | Returned `409 SLOT_FULL` with `suggested_slots=['19:30', '20:30']`. Playwright conflict-and-suggestion test passed while retaining contact details. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | `UC-C09` A4. |
| UC-C09 | **TC-C09-08** | Reject a blocked slot | Create a future active block in F7 (`18:00–18:30`), then submit a booking for that overlapping slot through the customer API. | HTTP `409 SLOT_BLOCKED`. No request is created. | Booking overlapping active F7 block `18:00–18:30` on `v-hcmc-001` returned `409 SLOT_BLOCKED` and created no reservation. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Shared F5/F7 guardrail (PR `#124`). |
| UC-C09 | **TC-C09-09** | Reject a closed-day reservation | Use `v-hcmc-001` (closed Monday) and `v-hcmc-002` (open Monday). Submit a request for an upcoming Monday at `19:00` on both venues. | `v-hcmc-001` returns `409 VENUE_CLOSED`; `v-hcmc-002` returns `201`. | `v-hcmc-001` Monday request returned `409 VENUE_CLOSED`; `v-hcmc-002` Monday request returned `201`. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Verified via `verify_uc_c09.py` and `test_reservation_respects_closed_days`. |
| UC-C09 | **TC-C09-10** | Write the initial status history | Create a valid request and inspect `GET /api/reservations/{id}` (and customer history view). | First entry records `to_state = "Pending confirmation"`, `actor_role = "customer"`, and an ISO timestamp. | `GET /api/reservations/{id}` returned `200` with 1 entry: `to_state="Pending confirmation"`, `actor_role="customer"`, `created_at="2026-12-22T02:58:49.331193"`. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Immutable history (`FR-5.4`). |

## 2. Additional F5 Lifecycle Regression (8 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

| Function/Feature ID | Case ID | Test case name | Test step | Expected Result (ER) | Actual Result | Status | Tester | Tested Date | Remark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-A04 | **TC-F5-01** | Seeded F5 demo reservations exist for admin lookup | Authenticate as `administrator` and call `GET /api/admin/reservations/support`. | Returns `200`, `total >= 3`, containing `DV-F50001`, `DV-F50002`, and `DV-F50003`. | `test_seeded_f5_demo_reservations_exist` passed on `06b6d83`. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest (`SQLite`). |
| UC-C08 | **TC-F5-02** | Availability lookup returns open slots and hides unapproved venues | Call `GET /api/venues/v-hcmc-001/availability` for a future date and `v-unapproved-001`. | Open venue returns `200` with `>= 10` 30-min slots; unapproved returns `404`. | `test_availability_lookup_and_unapproved_guardrail` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest (`SQLite`). |
| UC-C08 | **TC-F5-03** | Reject past dates and handle party-size boundary | Query availability with date 2 days in the past and with `party_size=50` on `v-hcmc-004`. | Past date returns `422`; capacity boundary handled safely. | `test_availability_rejects_past_date_and_invalid_party_size` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest (`SQLite`). |
| UC-C10 | **TC-F5-08** | Customer ownership isolation on reservation list and detail | `CUST_1` creates a booking and lists reservations; `CUST_2` requests `CUST_1`'s reservation ID. | `CUST_1` sees `200` with own row; `CUST_2` receives `403`. | `test_customer_track_ownership_isolation` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest (`SQLite`). |
| UC-P06 | **TC-F5-09** | Partner confirm, decline with mandatory reason, venue ownership, and queue filters | Foreign partner attempts confirm; owning partner confirms booking 1, tests blank/valid decline on booking 2, and checks queue filters. Also verify E2E `f5-uc-p06.spec.ts`. | Foreign `403`, confirm `200 Confirmed`, blank decline `422`, valid decline `200 Declined` releasing capacity; E2E passes both confirm and decline flows. | All `test_f5_reservations.py` UC-P06 tests and Playwright `f5-uc-p06.spec.ts` (`2 passed`: confirm `5.7s`, decline `5.2s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Complements Hoàng Cao Phong PR `#136`. |
| UC-C11 | **TC-F5-10** | Enforce 2-hour customer cancellation cutoff with hotline fallback | Confirm a reservation at `19:00`; cancel at `T - 119 min`, then at `T - 121 min`. | `409 CANCELLATION_CUTOFF_PASSED` with `venue_hotline`; `200 Cancelled by customer` outside cutoff. | `test_customer_cancel_2h_cutoff_and_hotline_fallback` and Playwright hotline cutoff test (`4.1s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P11 | **TC-F5-11** | Enforce response-window expiry, operational cancel, and email queue retry | Confirm a stale booking after its response deadline (`T + 31 min` in this build, 60-minute window since `2026-12-24`); operationally cancel confirmed booking; verify verified-email guard (PR `#184`), retry, and STARTTLS. | Expired returns `409 RESERVATION_EXPIRED`; cancel `200 Cancelled by restaurant` with queued email for verified recipients only. | All runnable email/expiry tests in `test_f5_reservations.py` and Playwright email message test (`3.9s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | `test_concurrent_partner_cancellations_queue_one_email` skipped (PG-only). |
| UC-P12 / UC-A04 | **TC-F5-12** | Partner check-in, 30-minute no-show grace period, and admin audit history | Check in booking 1; attempt `no-show` at `T + 25 min` and `T + 31 min`; customer and admin inspect `GET /api/admin/reservations/{id}`. | Check-in `200 Completed`; `no-show` `409` at `T + 25 min`, `200 No-show` at `T + 31 min`; customer `403`, admin `200` with full history. | `test_partner_checkin_and_30m_no_show_grace_and_admin_support` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest (`SQLite`). |

## 3. Execution Notes

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

- **`verify_uc_c09.py`** was a local script and is not in the repository. Section 7 maps each `UC-C09` case to a check that can be run from the repository.
- **Precondition:** Fresh SQLite database seeded via `ensure_db_seeded()` on `dev` commit `06b6d83` (`2026-12-22`, ICT), Python `3.13.3`, `pytest 9.1.1`, `FastAPI TestClient`, and Playwright with installed system Chrome.
- **Playwright E2E runs (`2026-12-22`):**
  - `tests-e2e/f5-reservations.spec.ts` — `7 passed` (creation/tracking/cancellation, lost-response idempotent retry, availability error & `SLOT_FULL` suggestions, 2h cutoff hotline, no-match criteria preservation, nearest slot ordering, partner cancellation email note).
  - `tests-e2e/f5-uc-p06.spec.ts` — `2 passed` (partner confirm `5.7s`, partner decline `5.2s`).
- **PostgreSQL-only note:** `test_concurrent_partner_cancellations_queue_one_email` is skipped on local SQLite because it requires PostgreSQL row-level locking (`SELECT ... FOR UPDATE`). Full PostgreSQL 17 validation runs in GitHub Actions CI.

## 4. Traceability to Spec Kit Acceptance Scenarios

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

Source: `src/specs/003-f5-table-reservation/spec.md` (`US-F5-02`). Review changes recorded during PA5 test design and verification:

| Spec scenario | Test case(s) | Review & Refinement Record |
| --- | --- | --- |
| `US-F5-02` – AS1 (valid request creates `Pending confirmation` with a response deadline and held capacity; 60 minutes since `2026-12-24`) | `TC-C09-01`, `TC-C09-10` | **Refined:** Replaced legacy demo `X-User-*` preconditions with F1 signed bearer/cookie sessions (PR `#125`) and added explicit remaining-capacity assertion (`24 → 22`). |
| `US-F5-02` – AS2 (idempotent retry with `idempotency_key`, `UC-C09` A6) | `TC-C09-06` | **Kept & extended:** Verified both API replay (`200`, same reservation ID, no double-hold) and Playwright lost-response retry flow. |
| `US-F5-02` – AS3 (insufficient capacity returns `409` with adjacent $\pm 30$-min suggestions, `UC-C09` A4) | `TC-C09-07` | **Kept & extended:** Added exact assertion for `suggested_slots=['19:30', '20:30']` and UI retention of contact fields. |
| `US-F5-02` – AS4 (customer history ownership) | `TC-C09-10`, `TC-F5-08` | **Kept:** Verified initial history entry on creation plus cross-customer `403` isolation. |
| `SEC-01` / `SEC-04` (auth & role enforcement) | `TC-C09-02`, `TC-C09-03` | **Added:** Explicit unauthenticated, spoofed-header (`401 AUTH_REQUIRED`), and `partner_staff` (`403 FORBIDDEN_ROLE`) negative cases. |
| Input validation (PR `#197`) | `TC-C09-04`, `TC-C09-05` | **Added:** Dedicated blank-phone and invalid-phone validation cases aligned with localized Vietnamese error feedback. |
| `FR-7.3` (F7 closed days & blocked slots) | `TC-C09-08`, `TC-C09-09` | **Added:** Cross-feature `409 SLOT_BLOCKED` and `409 VENUE_CLOSED` enforcement checks reconciled with PR `#124`. |

## 5. Bug Report (Retained Fixed & Retested F5/F7-Sync Defects)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

| Defect ID | Defect Title | Description & Fix Commit | Linked Test Case | Severity | Status | Retest Evidence (`06b6d83`, `2026-12-22`) |
| --- | --- | --- | --- | --- | --- | --- |
| **BUG-F7-FIX-01** | F5 booking/confirm did not enforce F7 hours, capacity, or blocked slots | Unified F5 booking and confirm paths with F7 settings/blocked slots (`INVALID_SLOT`, `SLOT_FULL`, `SLOT_BLOCKED`) (PR `#124`, `116bf20`). | `TC-C09-08`, `TC-C09-09` | High | **Fixed & Retested** | `verify_uc_c09.py` (`409 SLOT_BLOCKED`, `409 VENUE_CLOSED`) and `test_f7_availability_dashboard.py` passed. |
| **BUG-FE-FIX-01** | Booking modal party-size clamp and reload on `INVALID_SLOT` / `PAST_DATETIME` | Updated `apps/web/src/BookingModal.tsx` and removed hardcoded `DV-FB5CC7` filter (PR `#126`, `1b16f1c`). | `TC-C09-01`, `TC-F5-03` | Medium | **Fixed & Retested** | Playwright `f5-reservations.spec.ts` (`7 passed`). |
| **BUG-F5-FIX-01** | Missing/unlocalized phone validation and status labels | Localized Vietnamese required-phone validation and generated reservation/availability status messages (PR `#197`, `0ab1113`). | `TC-C09-04`, `TC-C09-05` | Low | **Fixed & Retested** | `verify_uc_c09.py` (`422`), `test_f5_reservations.py` (`26 passed`), and `f5-reservations.spec.ts` passed. |
| **BUG-F5-FIX-02** | Cancellation email queued for unverified recipients | Enforced verified email recipients prior to queuing cancellation email (PR `#184`, `cceab5b`, migration `0009_verify_cancellation_recipients.sql`). | `TC-F5-11` | Medium | **Fixed & Retested** | `test_f5_reservations.py` (`26 passed, 1 skipped PG-only`). |

## 6. Test Summary

_Performed by: Nguyễn Trung Kiên · Reviewed by: Lương Thiện Nhân · Edited by: Nguyễn Trung Kiên_

| Scope | Use Cases | Designed Cases | Passed | Failed | Not Run | Notes |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **`UC-C09` (PA5 workbook alignment)** | `UC-C09` | **10** | **10** | 0 | 0 | Matches `DineVina PA5 - Test Cases.xlsx` (`TC-C09-01`..`10`). |
| **Additional F5 Lifecycle Regression** | `UC-C08`, `UC-C10`, `UC-C11`, `UC-P06`, `UC-P11`, `UC-P12`, `UC-A04` | **8** | **8** | 0 | 0 | `26/26` runnable pytest + `9/9` Playwright E2E (`f5-reservations` + `f5-uc-p06`). |
| **F5 Total** | — | **18** | **18** | **0** | **0** | 1 PostgreSQL-only concurrency test skipped on SQLite. |

## 7. Re-check on 2026-12-26 (`dev` `e477c8f`)

This section adds to the results above and does not replace them.

### 7.1 Behaviour changed since `06b6d83`

- **Response window:** new requests now expire after **60 minutes** instead of 30 (`RESERVATION_RESPONSE_MINUTES` in `backend/app/constants.py`, PR `#236`). The slot length and the no-show grace period are still 30 minutes.
- **Expiry emails:** an expired request queues an email for the customer and the restaurant (PR `#236`, [issue-225-test-cases.md](../../src/specs/003-f5-table-reservation/issue-225-test-cases.md)).
- **Pending withdrawal:** a customer can withdraw a request that is still pending (PR `#232`, [ADR 0011](../adr/0011-pending-reservation-withdrawal.md)). The 18 cases above do not cover this flow; `test_withdraw_*` and `tests-e2e/f5-uc-p06.spec.ts` do.

### 7.2 Automated results

| Suite | SQLite, local (`2026-12-26`) | PostgreSQL 17, [CI run](https://github.com/DineVina/DineVina/actions/runs/51826788653) |
| --- | --- | --- |
| `test_f5_reservations.py` | 34 passed, 5 skipped | 38 passed, 1 skipped (Supabase credentials) |
| `test_reservation_expiry_email.py` | 24 passed, 1 skipped | 25 passed |
| `test_rbac_roles.py` | 24 passed | 24 passed |
| `f5-reservations.spec.ts` | not run locally | 7 passed |
| `f5-uc-p06.spec.ts` | not run locally | 7 passed |
| `f5-time-picker.spec.ts` | not run locally | 2 passed |

The CI run tested commit `d834765`, whose file tree is identical to `e477c8f`. The concurrency test that section 3 lists as skipped ran and passed there.

### 7.3 `UC-C09` cases

All 10 cases were repeated through the API on a fresh SQLite database.

| Case | API result on `e477c8f` | Repeatable check in the repository |
| --- | --- | --- |
| `TC-C09-01` | `201 Pending confirmation`, deadline 60 minutes after creation, capacity `24 → 22` | `test_create_reservation_holds_capacity_and_supports_idempotency`; `f5-reservations.spec.ts` (create, track, cancel) |
| `TC-C09-02` | `401 AUTH_REQUIRED` without a session and with spoofed headers | `test_customer_auth_and_role_isolation` |
| `TC-C09-03` | `403 FORBIDDEN_ROLE` | `test_customer_auth_and_role_isolation` |
| `TC-C09-04` | `422` | `f5-reservations.spec.ts` (required-phone message and focus) |
| `TC-C09-05` | `abc` returns `422`; `abcdef` returns `201` (`BUG-F5-01`) | `f5-reservations.spec.ts` (UI rejects `123`) |
| `TC-C09-06` | `200`, same reservation, capacity stays `22` | `test_create_reservation_holds_capacity_and_supports_idempotency`; `f5-reservations.spec.ts` (lost response) |
| `TC-C09-07` | `409 SLOT_FULL`, suggestions `19:30` and `20:30` | `test_full_slot_rejects_with_409_and_adjacent_suggestions`; `f5-reservations.spec.ts` (conflict) |
| `TC-C09-08` | `409 SLOT_BLOCKED` | `test_f5_booking_and_confirm_enforce_f7_hours_capacity_and_blocks` |
| `TC-C09-09` | `v-hcmc-001` `409 VENUE_CLOSED`, `v-hcmc-002` `201` | `test_reservation_respects_closed_days` |
| `TC-C09-10` | one entry, `Pending confirmation`, actor `customer` | `f5-reservations.spec.ts` (create, track, cancel) |

### 7.4 Open defect found in this re-check

| Defect ID | Description | Linked case | Severity | Status |
| --- | --- | --- | --- | --- |
| **BUG-F5-01** | `POST /api/reservations` checks only the phone length (6–32 characters), so a direct API call with `customer_phone="abcdef"` creates a reservation. The booking form blocks this value, so customers using the web page are not affected. | `TC-C09-05` | Low | **Open** |
