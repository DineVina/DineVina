# Feature Specification: Table Reservation Requests & Lifecycle (Functional Group F5)

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch:** `003-f5-table-reservation` (`research/PA4_Kien`)  
**PA4 Target:** Section E (`F5 - Table Reservation Requests`) & [PA3 Vision §5.5](https://huggingface.co/datasets/DineVina/DineVina-artifacts/blob/main/docs/PAs/PA3/fin/PA3-Group08/Vision.md)  
**Status:** Implemented & Verified (SQLite + PostgreSQL 17 + Customer/Partner/Admin E2E); `PERF-02` Load Benchmark & `REL-03` Fault Injection Open  
**Functional Requirements Realized:** `FR-5.1` – `FR-5.10`, `FR-7.3`  
**Use Cases Covered:** `UC-C08`, `UC-C09`, `UC-C10`, `UC-C11`, `UC-P06`, `UC-P11`, `UC-P12`, `UC-A04`  
**Related Issues:** `#65`, `#67`, `#79`, `#85`, `#87`, `#93`, `#94`, `#98`, `#99`, `#225` (PR `#236`)  
**Related ADRs & Docs:** [ADR 0004 (cancellation email)](../../../docs/adr/0004-cancellation-email.md), [ADR 0011 (pending withdrawal)](../../../docs/adr/0011-pending-reservation-withdrawal.md), [ADR 0012 (expiry notifications)](../../../docs/adr/0012-reservation-expiry-notifications.md), [f5-reservation-concurrency-and-lifecycle.md](../../../docs/f5-reservation-concurrency-and-lifecycle.md)

---

**Policy update (2026-12-24):** The response window for new reservations is 60 minutes, superseding the 30-minute planning default in Vision FR-5.6 and the historical UC-C09/UC-P06 text. The slot duration and arrival grace period remain 30 minutes. Stored deadlines on existing requests are not changed.

## 1. Scope & Business Invariants

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

1. **Public Discovery Separation (`UC-C08`, `FR-5.1`):** Guests and signed-in Customers may inspect bookable 30-minute time slots and remaining capacity for any administrator-approved venue (`status == 'approved'`) without authentication. Unapproved venues (`pending`, `returned`, `rejected`, `suspended`) return `404 Not Found`.
2. **Customer-Initiated Request Lifecycle (`UC-C09`, `FR-5.2`):** Only signed-in Customers can create reservation requests, and only for themselves (using their profile contact identity, date, 30-minute time slot, party size within `1..50` and `<= venue.max_capacity`, and optional special requests). Newly created requests start strictly in **`Pending confirmation`** and are never treated as confirmed bookings until Partner Staff explicitly confirms them.
3. **Atomic Capacity & Concurrency Safety (`FR-7.3`, `REL-01`):** Slot availability checks (`UC-C08`), capacity holds on request creation (`UC-C09`), capacity rechecks on partner confirmation (`UC-P06`), and capacity releases on cancellation/decline/expiry execute inside atomic database transactions so no slot is ever confirmed beyond configured capacity even under 20+ overlapping concurrent requests.
4. **60-Minute Partner Response Window & Expiry (`FR-5.3`, `FR-5.6`, `UC-P06`):** Partner Staff may confirm or decline (with a mandatory reason) a `Pending confirmation` request within 60 minutes of creation. If 60 minutes elapse without a partner decision, the request transitions to **`Expired`** (`confirmed_by_deadline` passed), held capacity is released, and Partner Confirm/Decline actions are rejected. The boundary is inclusive: the request is still open strictly before `response_deadline` and expired at or after it. Existing stored deadlines are preserved; 60 minutes applies to newly created requests. Expiry notifies both sides by email (see [Expiry notification](#expiry-notification-issue-225)).
5. **Cancellation Rules & 2-Hour Cutoff (`FR-5.5`, `FR-5.8`, `UC-C11`, `UC-P11`):**
   * **Customer Cancellation (`UC-C11`):** A customer may cancel their own `Confirmed` reservation with a mandatory cancellation reason **at least 2 hours (120 minutes)** before the reserved date-time, transitioning it to **`Cancelled by customer`** and releasing slot capacity. Requests inside the 2-hour cutoff are rejected (`409` / `422`) and the response includes the venue hotline (`contact_phone`).
   * **Operational Partner Cancellation (`UC-P11`):** Partner Staff owning the venue may cancel an exceptional `Confirmed` reservation with a mandatory operational reason, transitioning it to **`Cancelled by restaurant`**, releasing slot capacity, and notifying the customer.
6. **Attendance & No-Show Tracking (`FR-5.9`, `FR-5.10`, `UC-P12`):** Partner Staff can validate check-in for a `Confirmed` reservation within the arrival check-in window, transitioning it to **`Completed`**. If the customer does not arrive within the 30-minute grace period after the reserved time, the booking transitions (explicitly or via lazy/scheduled check) to **`No-show`**.
7. **Immutable Status History & Support Investigation (`FR-5.4`, `FR-5.7`, `REL-02`, `UC-C10`, `UC-A04`):** Every state creation and transition appends an immutable entry containing `from_state`, `to_state`, `actor_id`, `actor_role`, `reason`, and ISO 8601 timestamp (`Asia/Ho_Chi_Minh` / UTC). Customers inspect their own history (`UC-C10`); Administrators inspect cross-venue reservation histories by ID or customer/venue filter during support investigations (`UC-A04`).
8. **Role & Ownership Enforcement (`SEC-01`, `SEC-04`):** Customer endpoints scope to the signed-in customer's ID; Partner endpoints scope strictly to venues owned/staffed by the partner; Admin support lookup requires the `administrator` role (`403 Forbidden` otherwise).

---

## 2. Reservation State Machine

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

```mermaid
stateDiagram-v2
    [*] --> Pending_confirmation : "UC-C09 Submit Request (hold capacity)"
    Pending_confirmation --> Confirmed : "UC-P06 Partner Confirm (atomic capacity recheck)"
    Pending_confirmation --> Declined : "UC-P06 Partner Decline (mandatory reason, release hold)"
    Pending_confirmation --> Expired : "UC-P06 AF-3 (at response deadline, release hold)"
    Pending_confirmation --> Cancelled_by_customer : "UC-C09 customer withdraws before deadline (release hold)"

    Confirmed --> Cancelled_by_customer : "UC-C11 Customer Cancel (>=2h before reserved time, release capacity)"
    Confirmed --> Cancelled_by_restaurant : "UC-P11 Partner Cancel (mandatory reason, release capacity)"
    Confirmed --> Completed : "UC-P12 Validate Check-In (within arrival window)"
    Confirmed --> No_show : "UC-P12 AF-1 (>30m past reserved time without check-in)"

    Declined --> [*]
    Expired --> [*]
    Cancelled_by_customer --> [*]
    Cancelled_by_restaurant --> [*]
    Completed --> [*]
    No_show --> [*]
```

---

## 3. User Scenarios & Given–When–Then Acceptance Criteria

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

### `US-F5-01`: Check Slot Availability (`UC-C08`, `FR-5.1`, `FR-7.3`)
* **Independent Test:** `GET /api/venues/{venue_id}/availability?date=YYYY-MM-DD&party_size=4`
* **Acceptance Scenarios:**
  1. **Given** an approved venue with open 30-minute slots on a future date and remaining capacity $\ge 4$, **When** a guest queries availability for `party_size=4`, **Then** HTTP `200 OK` returns each slot's time, `status` (`Available` or `Sold out`), `remaining_capacity`, and blocked status.
  2. **Given** a past date or `party_size` outside `1..50` or exceeding `venue.max_capacity`, **When** a guest queries availability, **Then** HTTP `422 Unprocessable Entity` returns a structured validation error (`STD-01`).
  3. **Given** an unapproved or missing `venue_id`, **When** a guest queries availability, **Then** HTTP `404 Not Found` is returned.

### `US-F5-02`: Submit & Track Table Reservation Requests (`UC-C09`, `UC-C10`, `FR-5.2`, `FR-5.4`)
* **Independent Test:** `POST /api/reservations` and `GET /api/reservations` / `GET /api/reservations/{reservation_id}`
* **Acceptance Scenarios:**
  0. **Given** an owned pending request before its response deadline, **When** the customer withdraws it with a reason and expected status, **Then** the request becomes `Cancelled by customer`, its held capacity is released, and the owning partner queue displays the withdrawal and history without confirm/decline actions. At or after the deadline it expires instead; a competing partner decision wins if committed first.
  1. **Given** a signed-in Customer and an available slot, **When** `POST /api/reservations` is submitted with valid date, 30-minute slot, `party_size`, and optional `idempotency_key`, **Then** a persistent record is created in state `Pending confirmation` with a 60-minute `response_deadline`, held slot capacity is recorded, and the first immutable status history entry is created.
  2. **Given** repeated network retries carrying the same `idempotency_key` (`UC-C09` A6), **When** `POST /api/reservations` is received again, **Then** the existing reservation summary is returned without creating a duplicate row or double-holding capacity.
  3. **Given** insufficient remaining capacity (including concurrent submissions), **When** `POST /api/reservations` runs, **Then** HTTP `409 Conflict` is returned with nearby $\pm 30$-minute available slot suggestions (`UC-C09` A4).
  4. **Given** a signed-in Customer viewing their reservations, **When** calling `GET /api/reservations` or `GET /api/reservations/{id}`, **Then** only that customer's records are returned alongside chronological status history, `response_deadline`, and `cancellation_deadline`.

### `US-F5-03`: Customer Cancellation with 2-Hour Cutoff (`UC-C11`, `FR-5.5`)
* **Independent Test:** `POST /api/reservations/{reservation_id}/cancel`
* **Acceptance Scenarios:**
  1. **Given** a `Confirmed` reservation belonging to the customer with $> 2$ hours remaining before reserved date-time, **When** the customer submits a non-empty cancellation reason, **Then** state changes to `Cancelled by customer`, slot capacity is released, and history appends the actor, reason, and timestamp.
  2. **Given** less than 2 hours remain before reserved date-time (`UC-C11` A1), **When** cancellation is attempted, **Then** HTTP `409 Conflict` (or `422`) rejects cancellation, keeps state `Confirmed`, and returns `venue_hotline` in the response payload.
  3. **Given** a reservation already in a terminal state (`Completed`, `Expired`, `Cancelled by restaurant`), **When** customer cancellation is attempted, **Then** HTTP `409 Conflict` is returned (`REL-01`).

### `US-F5-04`: Partner Reservation Decisions, Operational Cancel & Attendance (`UC-P06`, `UC-P11`, `UC-P12`, `FR-5.3`, `FR-5.6`, `FR-5.8`, `FR-5.9`, `FR-5.10`)
* **Independent Test:** Partner endpoints under `/api/partner/reservations/{reservation_id}/...`
* **Acceptance Scenarios:**
  1. **Given** a `Pending confirmation` reservation within the 60-minute response window and sufficient slot capacity, **When** owning Partner Staff confirms it, **Then** state atomically transitions to `Confirmed` with audit entry; if the 60-minute window has elapsed, lazy/scheduled expiry sets state to `Expired` and rejects confirmation (`409 Conflict`).
  2. **Given** a `Pending confirmation` reservation declined by owning Partner Staff, **When** no decline reason is supplied, **Then** HTTP `422` rejects the call; with a valid reason, state becomes `Declined` and held capacity is released.
  3. **Given** a `Confirmed` reservation canceled operationally by Partner Staff (`UC-P11`) with a mandatory reason, **Then** state becomes `Cancelled by restaurant` and capacity is released.
  4. **Given** a `Confirmed` reservation, **When** Partner Staff checks the guest in within the arrival window, state becomes `Completed`; **When** 30 minutes pass after reserved time without check-in (`UC-P12` A1), state becomes `No-show`.

### `US-F5-05`: Administrator Support Investigation (`UC-A04`, `FR-5.7`)
* **Independent Test:** `GET /api/admin/reservations/support` and `GET /api/admin/reservations/{reservation_id}`
* **Acceptance Scenarios:**
  1. **Given** an authenticated Administrator, **When** querying by reservation ID, customer, or venue, **Then** the reservation summary and full chronological status history (`from_state`, `to_state`, `actor_id`, `actor_role`, `reason`, `created_at`) are returned read-only.
  2. **Given** a Customer or Partner Staff token calling the admin endpoint, **Then** HTTP `403 Forbidden` is returned.

### `US-F5-06`: Expiry Notification to Both Sides (`UC-C09`, `UC-P06`, `FR-5.6`)
* **Independent Test:** `backend/tests/test_reservation_expiry_email.py`; test cases in [issue-225-test-cases.md](issue-225-test-cases.md)
* **Acceptance Scenarios:**
  1. **Given** a `Pending confirmation` request with no partner decision, **When** the current time reaches `response_deadline` (creation + 60 minutes), **Then** in one transaction the state becomes `Expired`, one history entry is added, held seats are released, and one email per recipient is queued, even if nobody opens the portals.
  2. **Given** a request that was confirmed, declined, or withdrawn before the deadline, **When** the deadline passes, **Then** no expiry email is queued.
  3. **Given** an already expired request or a failed email attempt, **When** expiry or delivery runs again, **Then** no second history entry or queue row is created, and only the undelivered email is retried.

---

## 4. Non-Functional & Error Contract Constraints

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

* **Latency (`PERF-02`):** Slot booking submission and partner decision endpoints target `p95 <= 500 ms` under relational locking (**unverified**: no load test recorded yet).
* **No Silent Fallback (`REL-03`):** When PostgreSQL/database persistence fails, mutations abort cleanly via transaction rollback and return `503 Service Unavailable`—never writing silently to a secondary in-memory store. *(Note: no dedicated `503` fault-injection test exists yet.)*
* **Standard Error Envelope (`STD-01`):** Error responses return structured fields (`code`, `message`, `request_id`, plus optional context such as `suggested_slots` or `venue_hotline`).

### Expiry notification (issue #225)

**Channel:** email, through the shared DineVina sender and mail worker already used for partner cancellations. SMS is out of scope.

| Side | Use case | Recipient | Not notified |
| --- | --- | --- | --- |
| Customer | `UC-C09`: request not answered within 60 minutes | The active booking customer's verified account email | Account inactive or unverified |
| Restaurant | `UC-P06` AF-3: partner did not decide within 60 minutes | Every active `partner_staff` account with a current membership of that venue and a verified email | Staff of other venues, revoked memberships, locked or unverified accounts |

The queue holds at most one row per reservation and recipient. The worker checks each recipient again before sending; pending messages remain queued until sent or retries are exhausted. SMTP acceptance is not proof of inbox delivery; a crash or timeout after acceptance can still produce a duplicate email. Design: [ADR 0012](../../../docs/adr/0012-reservation-expiry-notifications.md).

### Proposed: Partner cancellation email (issue #99)

When an authorized partner cancels a confirmed reservation, DineVina sends an email from one shared DineVina sender through Google SMTP. The email identifies the partner, includes the partner's entered message, and uses a shared system template with a customer action. DineVina queues the message only when the optional reservation contact matches the active booking customer's verified account email. The API checks the partner's current access to the venue. The cancellation and durable delivery request must commit together. SMTP acceptance is not proof of delivery to the inbox; retries after an ambiguous SMTP response can result in duplicate messages.

Reservations with no contact email or a contact that fails verification are cancelled without a queued message. The email links to the DineVina homepage, where customers can open their bookings. The worker checks recipient eligibility again before sending and fails legacy queued entries that lacked this check. SMTP credentials are provided by the operator and must not be committed.

Acceptance tests must cover authorized cancellation, the entered partner message and action in the email, recipient ownership, unauthorized partner and foreign venue, absent or unverified email, transaction failure, retry and concurrent requests, and the partner UI end to end. SMTP must be mocked in automated tests.

---

## 5. Verification Evidence & Known Limits (Reconciled 2026-12-26 against `dev`)

Verified against SQLite, PostgreSQL 17, and Playwright E2E suites on `dev`:

| Criterion / Requirement | Code & Test Evidence | Status & Known Limits |
| :--- | :--- | :--- |
| `FR-5.1` / `UC-C08` Public slot availability | Router `GET /api/venues/{id}/availability` and `reservations_service.get_venue_availability` delegate to `availability_service.calculate_public_availability`; `test_f5_reservations.py` & `test_f7_availability_dashboard.py` | **Verified (`#93`, `#95`):** Uses `Asia/Ho_Chi_Minh` clock, marks today's past slots as `Past`, and emits `Available` / `Sold out` / `Blocked` / `Past`. |
| `FR-5.2` / `UC-C09` Create request & idempotency | `create_reservation` in `backend/app/reservations_service.py`; `test_f5_reservations.py`, `test_f7_availability_dashboard.py`; `tests-e2e/f5-reservations.spec.ts`, `tests-e2e/f5-time-picker.spec.ts`, `tests-e2e/f7-partner-dashboard.spec.ts` | **Verified (`#93`):** Enforces F7 `operating_hours`, `default_slot_capacity`, `venue_blocked_slots` (`409 SLOT_BLOCKED`), idempotency, pending withdrawal ([ADR 0011](../../../docs/adr/0011-pending-reservation-withdrawal.md)), and `409 SLOT_FULL` adjacent non-blocked suggestions. |
| `FR-5.3` / `UC-P06` Partner confirm / decline | `partner_confirm`, `partner_decline` in `reservations_service.py`; `test_f5_reservations.py`, `test_f7_availability_dashboard.py`; `tests-e2e/f5-uc-p06.spec.ts`, `tests-e2e/partner-portal.spec.ts` | **Verified (`#93`, `#94`):** Rechecks F7 operating hours, `default_slot_capacity`, and active `venue_blocked_slots` (`409 SLOT_BLOCKED`) under shared PostgreSQL row locking. |
| `FR-5.4` / `UC-C10` Customer list & history | `list_customer_reservations`, `get_customer_reservation`; `test_customer_track_ownership_isolation`; `CustomerReservations.tsx` + E2E | **Verified (SQLite, PostgreSQL 17, Customer E2E):** `GET /api/reservations` and `/{id}` enforce owner scoping and chronological history. |
| `FR-5.5` / `UC-C11` Customer 2h cutoff cancel | `cancel_by_customer`; `test_customer_cancel_2h_cutoff_and_hotline_fallback` (`119m`/`121m`); `CustomerReservations.tsx` + E2E | **Verified (SQLite, PostgreSQL 17, Customer E2E):** Rejects `< 2h` with `409 CANCELLATION_CUTOFF_PASSED` + `venue_hotline`. |
| `FR-5.6` / `UC-P06` 60-min response expiry + notify | `expire_reservation_if_due`, `reservation_expiry_sweeper.py`, `reservation_expiry_email.py`, `0010_reservation_expiry_emails.sql`; `test_partner_60m_expiry_and_operational_cancel`, `test_reservation_expiry_email.py`; [issue-225-test-cases.md](issue-225-test-cases.md) | **Implemented & Verified (`#225`, PR `#236`):** Expiry runs on access and in a background sweep every 60 seconds, appends system history, and queues email for both sides. Live SMTP delivery requires operator enablement and an inbox check. |
| `FR-5.7` / `UC-A04` Admin support lookup | `admin_search_reservations`, `admin_get_reservation`; `test_partner_checkin_and_30m_no_show_grace_and_admin_support`; `tests-e2e/admin-portal.spec.ts`, `tests-e2e/admin-support.spec.ts` | **Verified (Backend SQLite/PostgreSQL 17 + Admin E2E):** `403` for non-admin; read-only support lookup and history verified. |
| `FR-5.8` / `UC-P11` Partner cancel + notify | `partner_cancel`, `cancellation_email.py`, `0003_cancellation_email.sql`, `0009_verify_cancellation_recipients.sql`; `test_partner_60m_expiry_and_operational_cancel` | **Implemented & Verified (`#99`):** Authorized cancellation queues email for a matching verified contact ([ADR 0004](../../../docs/adr/0004-cancellation-email.md)). Live SMTP delivery requires operator enablement and an inbox check. |
| `FR-5.9`–`5.10` / `UC-P12` Check-in & No-show | `partner_check_in` (`±30m`), `partner_no_show` (`> 30m` grace); `test_partner_checkin_and_30m_no_show_grace_and_admin_support`; `tests-e2e/partner-portal.spec.ts` | **Verified (Backend SQLite/PostgreSQL 17 + Partner E2E):** Partner check-in and no-show flows wired and covered. |
| `FR-7.3` / `REL-01` / `PERF-02` Atomicity & Load | Shared `SELECT ... FOR UPDATE` on `venues` + `venue_availability_settings` across F5 & F7; `test_postgresql_concurrent_revision_and_capacity_safety` | **Verified (`#94`) / `PERF-02` & `REL-03` open:** Concurrent PostgreSQL revision & slot capacity locking verified; formal `PERF-02` (`p95 <= 500 ms`) load test and `REL-03` fault-injection test remain open. |
