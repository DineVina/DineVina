# F5 Reservation Concurrency, Row Locking, and Lifecycle Invariants

## Context

Formal verification of the F5 table reservation state machine and concurrent request interleavings (modeled in TLA+ and checked with TLC) surfaced three safety invariants that required explicit backend enforcement in `backend/app/reservations_service.py`:

| Invariant | Risk if Violated | Guard Enforced |
| --- | --- | --- |
| `Inv_NoIdempotencyIntegrityError` | Two concurrent `POST /api/reservations` requests carrying the same `(customer_id, idempotency_key)` both miss the pre-lock lookup; the second insert hits `uq_customer_idempotency` and returns HTTP 500 instead of replaying the original reservation. | Catch `sqlalchemy.exc.IntegrityError` around `flush()`/`commit()`, roll back the failed transaction, re-read the winning row by `(customer_id, idempotency_key)`, and return `(existing, False)`. |
| `Inv_NoPartnerCancelAfterGrace` | A partner could operationally cancel a `Confirmed` booking after the 30-minute arrival grace period (`reserved_dt + 30m`) had elapsed, overlapping with the `No-show` window and distorting no-show reporting. | Reject `partner_cancel` with HTTP `409` (`PARTNER_CANCEL_WINDOW_PASSED`) when `now > reserved_dt + 30 minutes`. |
| `Inv_TerminalAbsorbing` | Concurrent state-transition requests (`cancel_by_customer`, `partner_decline`, `partner_cancel`, `partner_check_in`, `partner_no_show`) could read stale non-terminal status on PostgreSQL before another transaction commits, risking double transitions or duplicate side effects. | Lock the target `reservations` row with `SELECT ... FOR UPDATE` (`lock_row=True` in `_load_reservation_or_404`) on PostgreSQL before validating and mutating state. |

## 1. Idempotency `IntegrityError` Recovery

`ReservationModel` enforces a composite unique constraint `uq_customer_idempotency` on `(customer_id, idempotency_key)`.

Because the fast-path idempotency check in `create_reservation` runs before acquiring the venue lock, two simultaneous retries with the same key can both observe no existing row and proceed to insert. Following the standard database-enforced idempotency pattern used by payment and booking APIs (such as Stripe's idempotent request handling) and DineVina's F6 `backend/app/event_service.py`:

1. Wrap `db.flush()`, `_append_history(...)`, and `db.commit()` in `try ... except IntegrityError:`.
2. Call `db.rollback()` immediately to clear the aborted transaction state.
3. If `payload.idempotency_key` is present, re-query `ReservationModel` (with `selectinload` for `status_history` and `venue`) filtered by `(customer_id, idempotency_key)`.
4. If the winning reservation is found, return `(_to_reservation_out(existing), False)` so the route responds with HTTP `200` and the canonical booking payload. Otherwise re-raise the `IntegrityError`.

## 2. Row-Level Locking Order (PostgreSQL vs. SQLite)

To prevent lost updates and avoid deadlocks under concurrent traffic on PostgreSQL:

- **Creation / Confirmation lock order:**
  1. `venues` (`_get_approved_venue(..., lock_row=True)`)
  2. `venue_availability_settings` (`get_or_create_settings(..., lock_row=True)`)
  3. `reservations` (inserted or updated within the same transaction)
- **Single-reservation lifecycle transitions:**
  - `cancel_by_customer`, `partner_decline`, `partner_cancel`, `partner_check_in`, and `partner_no_show` all load the target row via `_load_reservation_or_404(db, reservation_id, lock_row=True)`.
  - On PostgreSQL (`db.bind.dialect.name == "postgresql"`), `_load_reservation_or_404` applies `.with_for_update()` so competing transitions serialize on the reservation row and the losing request observes the terminal state and receives HTTP `409` (`INVALID_STATE_TRANSITION`).
  - On SQLite (used in local unit/E2E runs), `.with_for_update()` is skipped cleanly because SQLite does not support row-level `FOR UPDATE` clauses.

## 3. Arrival Grace-Period Cutoff Alignment

For a `Confirmed` reservation at `reserved_dt`:

| Action | Allowed Time Window | Cutoff Error Code |
| --- | --- | --- |
| `cancel_by_customer` | `now <= reserved_dt - 2h` | `409 CANCELLATION_CUTOFF_PASSED` |
| `partner_cancel` | `now <= reserved_dt + 30m` | `409 PARTNER_CANCEL_WINDOW_PASSED` |
| `partner_check_in` | `reserved_dt - 30m <= now <= reserved_dt + 30m` | `409 OUTSIDE_CHECKIN_WINDOW` |
| `partner_no_show` | `now > reserved_dt + 30m` | `409 GRACE_PERIOD_ACTIVE` |

Once `now > reserved_dt + 30m`, `partner_cancel` is rejected with `PARTNER_CANCEL_WINDOW_PASSED`, directing partner staff to record the outcome via `partner_no_show` instead.

## 4. Vietnamese status messages (#192)

New automatically generated reservation history entries use Vietnamese for creation, confirmation, expiry, check-in, and the default no-show reason. Public availability and F9 batch availability share the Vietnamese closed-day reason. Existing history entries and user-provided reasons retain their stored text. API state values and error codes retain their existing contracts.

On booking step 3, submitting with an empty phone field displays "Vui lòng nhập số điện thoại." inline and focuses the field. An incorrectly formatted phone retains the existing Vietnamese validation message. Entering a valid number allows normal submission.

## Verification

Run backend lint and tests:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f5_reservations.py -q
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```
