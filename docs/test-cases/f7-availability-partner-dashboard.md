# Test Cases — F7: Availability Settings & Partner Dashboard

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

**Scope:** `UC-P04` (manage opening hours, default slot capacity, blocked slots, revision conflicts, and F5 cross-feature enforcement) and `UC-P05` (partner dashboard summary KPIs, pending expiration boundaries, filtered/searchable reservation and independently paginated event queues, and admin read-only access).

**Pinned Release:** `DineVina/DineVina` branch `dev` commit `06b6d83` (`2026-12-22`, ICT).  
**Current status:** re-checked on `dev` `e477c8f` on `2026-12-26`; see the last section. The result table below stays as recorded on `2026-12-22`.  
**Automated Suite:** `backend/tests/test_f7_availability_dashboard.py` (`17 passed, 1 PostgreSQL-only concurrency test skipped on SQLite`), `backend/tests/test_rbac_roles.py` (`24 passed`), and `tests-e2e/f7-partner-dashboard.spec.ts` (`4 passed`).  
**Spec:** `src/specs/004-f7-availability-partner-dashboard/spec.md`. Related issues: `#88`, `#109`.

## Test Cases & Execution Results

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Function/Feature ID | Case ID | Test case name | Test step | Expected Result (ER) | Actual Result | Status | Tester | Tested Date | Remark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-P04 | **TC-F7-01** | Require authentication on partner availability endpoints | 1. Call `GET /api/partner/venues/v-hcmc-001/availability-settings` without token/cookie. | Returns `401 AUTH_REQUIRED`. | `test_partner_endpoints_require_authentication` passed on `06b6d83`. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest on `06b6d83`. |
| UC-P04 | **TC-F7-02** | Reject customer role, foreign venue, admin write, and uneditable venue | 1. Customer calls `GET .../availability-settings`.<br>2. Partner owning `v-hcmc-002` calls `v-hcmc-001`.<br>3. Admin calls `PUT .../availability-settings`.<br>4. Partner calls `PUT` on unapproved `v-unapproved-001`. | 1. `403`.<br>2. `403 VENUE_ACCESS_DENIED`.<br>3. `403 FORBIDDEN_ROLE`.<br>4. `409 VENUE_NOT_EDITABLE`. | `test_partner_endpoints_reject_customer_role_and_foreign_venue`, `test_uc_p04_admin_write_blocked_and_uneditable_venue_rejected`, and Playwright admin-blocked check passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P04 | **TC-F7-03** | Availability settings round-trip and stale revision conflict | 1. Save `default_slot_capacity=20` with current `expected_revision`.<br>2. Re-submit using the old `expected_revision`. | 1. `200`, capacity updated to `20`, `revision` incremented by 1, `updated_by` recorded.<br>2. `409 REVISION_CONFLICT`. | `test_availability_settings_round_trip_and_revision_conflict` and Playwright reload/stale-revision checks passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P04 | **TC-F7-04** | Validate operating-hour ranges, max capacity, and all 7 days | 1. Set `close_time="09:00"` (`< open_time`).<br>2. Set `default_slot_capacity=999`.<br>3. Submit only 6 of 7 operating days. | 1. `422 INVALID_TIME_RANGE`.<br>2. `422 CAPACITY_EXCEEDS_MAXIMUM`.<br>3. `422 MISSING_OPERATING_DAYS`. | `test_availability_settings_validate_time_and_capacity_bounds` and `test_public_availability_clamps_capacity_to_venue_max_capacity` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest on `06b6d83`. |
| UC-P04 | **TC-F7-05** | Prevent capacity reduction below existing reserved seats | 1. Insert a confirmed booking for `12` seats at `19:00`.<br>2. Attempt `PUT` setting `default_slot_capacity=10`.<br>3. Re-read settings. | Returns `409 CAPACITY_REDUCTION_CONFLICT` with `reserved_seats >= 12`; capacity remains `24`. | `test_capacity_reduction_conflict_preserves_settings` and Playwright Case 3 conflict test (`6.5s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P04 | **TC-F7-06** | Blocked slot lifecycle, overlap rejection, and public slot visibility | 1. Create active block `18:00–19:30`.<br>2. Attempt overlapping block `19:00–20:00`.<br>3. Query `GET /api/venues/v-hcmc-001/availability`.<br>4. Cancel block twice via `DELETE`. | 1. `201 Active`.<br>2. `409 BLOCKED_SLOT_OVERLAP`.<br>3. `18:00` and `19:00` show `Blocked`; `19:30` shows `Available`.<br>4. Both `DELETE` calls return `200 Cancelled` (idempotent). | `test_blocked_slot_lifecycle_and_public_availability` and Playwright block persistence test (`6.6s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P04 | **TC-F7-07** | Reject past block ranges, warn on pending bookings, and block on confirmed bookings | 1. Attempt blocking yesterday (`PAST_DATE`) and already-started slot (`PAST_DATETIME`).<br>2. Block slot overlapping a `Pending confirmation` booking.<br>3. Block slot overlapping a `Confirmed` booking. | 1. `422 PAST_DATE` and `422 PAST_DATETIME`.<br>2. `201` with `affected_pending_reservation_ids` populated.<br>3. `409 CONFIRMED_RESERVATION_CONFLICT` listing conflicting booking ID/code. | `test_blocked_slot_rejects_past_range_and_warns_pending` and `test_confirmed_reservation_prevents_blocking` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest on `06b6d83`. |
| UC-P04 | **TC-F7-08** | Enforce F7 hours, capacity, closed days, past slots (VN TZ), and blocks in F5 booking/confirm | 1. Query open day, closed Monday, and today past slots in `Asia/Ho_Chi_Minh`.<br>2. Narrow hours to `17:00–21:00`, capacity `8`.<br>3. Attempt F5 booking at `11:00` and for `10` seats.<br>4. Create valid `19:00` pending booking, block `19:00–19:30`, attempt new booking & confirm, then cancel block and confirm. | 1. Closed day returns `slots=[]` + `closed_reason`; past slots marked `Past`.<br>2. `11:00` → `409`/`422 INVALID_SLOT`; `10` seats → `409 SLOT_FULL`.<br>3. Blocked new booking & confirm → `409 SLOT_BLOCKED`.<br>4. After block cancelled, confirm succeeds (`200 Confirmed`). | `test_public_availability_capacity_and_closed_day`, `test_public_availability_marks_today_past_slots_in_vietnam_time`, and `test_f5_booking_and_confirm_enforce_f7_hours_capacity_and_blocks` all passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | Automated pytest + E2E. |
| UC-P05 | **TC-F7-09** | Dashboard KPI summary, filters, search, independent event-queue pagination, and admin read-only access | 1. Insert active pending, today-confirmed, and event-inquiry rows.<br>2. Call `GET /api/partner/venues/v-hcmc-001/dashboard` as Partner.<br>3. Filter `status=Confirmed&page=1&page_size=1` and paginate `event_queue` independently (PR `#154`).<br>4. Search `query=DVF7T` as Admin. | 1–2. `200`, accurate KPI counts, `nearest_response_deadline`, reservation and event queues.<br>3. Filtered reservation page strictly contains `Confirmed` rows; `event_queue` pagination is decoupled.<br>4. Admin receives `200` with both matching bookings. | `test_dashboard_summary_filters_and_admin_access` and `test_partner_dashboard_paginates_event_queue_independently` passed; Playwright navigation (`2.9s`) passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | PR `#154` verified. |
| UC-P05 | **TC-F7-10** | Dashboard lazy expiration boundary and structured error responses | 1. Seed one active pending (`+2 min`) and one overdue pending (`-1 min`).<br>2. Call dashboard before and after advancing clock `+3 min`.<br>3. Call dashboard for `missing-venue` and `page_size=51`. | 1–2. Overdue row expires immediately (`Expired` + history row); active row expires after clock advances.<br>3. `404 VENUE_NOT_FOUND` and `422`. | `test_dashboard_pending_expiration_boundary` and `test_dashboard_invalid_auth_and_not_found_are_structured` passed. | **Pass** | Nguyễn Trung Kiên | 2026-12-22 | `test_postgresql_concurrent_revision_and_capacity_safety` skipped (requires PostgreSQL). |

## Summary

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Feature | Use Cases | Designed Cases | Passed | Failed | Not Run | Notes |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| F7 – Availability & Partner Dashboard | UC-P04, UC-P05 | 10 | 10 | 0 | 0 | `17/17` runnable pytest checks passed (1 PG-only skipped) + `4/4` Playwright E2E passed. |

## Re-check on 2026-12-26 (`dev` `e477c8f`)

| Suite | SQLite, local (`2026-12-26`) | PostgreSQL 17, [CI run](https://github.com/DineVina/DineVina/actions/runs/51826788653) |
| --- | --- | --- |
| `test_f7_availability_dashboard.py` | 18 passed, 1 skipped (PostgreSQL only) | 19 passed |
| `test_rbac_roles.py` | 24 passed | 24 passed |
| `f7-partner-dashboard.spec.ts` | not run locally | 4 passed |

- The CI run tested commit `d834765`, whose file tree is identical to `e477c8f`.
- `test_postgresql_concurrent_revision_and_capacity_safety`, skipped in the `2026-12-22` run, passed in CI on PostgreSQL 17.
- New since `06b6d83`: `test_first_availability_lookup_survives_concurrent_settings_creation` covers two visitors opening a venue's availability for the first time at the same moment.
- All tests named in the 10 cases above still exist and pass. No F7 defect is open.
