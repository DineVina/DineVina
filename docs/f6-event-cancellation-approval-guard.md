# F6 Event Cancellation Approval Separation-of-Duties Guard

## Context

Formal verification of the F6 event inquiry and post-confirmation cancellation workflow (modeled in TLA+ and checked with TLC) identified a separation-of-duties gap in `_decide_cancellation` (`backend/app/event_service.py`):

| Invariant | Risk if Violated | Guard Enforced |
| --- | --- | --- |
| `Inv_NoPartnerSelfApproveCancel` | A partner staff member could submit a cancellation request on a confirmed event (`Event confirmed`) and immediately approve their own request via `POST /api/partner/event-inquiries/{inquiry_id}/cancellation-requests/decide`, unilaterally cancelling a confirmed event and releasing reserved capacity without administrator oversight. | Reject partner decisions in `_decide_cancellation` with HTTP `403` (`SELF_APPROVAL_FORBIDDEN`) whenever `actor.role == "partner_staff"` and either `row.cancellation_requested_role == "partner_staff"` or `row.cancellation_requested_by == actor.user_id`. |
| `Inv_CancelledReleasesAllocations` | A rejected or unauthorized cancellation decision must not mutate inquiry status or release active `EventAllocationModel` rows, while an authorized approval must atomically transition the inquiry to `Cancelled` and release all active allocations. | Enforce the separation-of-duties check before any status mutation or allocation release; on authorized approval, lock active `EventAllocationModel` rows (with `FOR UPDATE` on PostgreSQL), mark all as `Released`, and set inquiry status to `Cancelled` in a single transaction. |

## Approval Matrix (Confirmed Events)

Cancellation requests can only be submitted and decided while an event inquiry is in `Event confirmed` status with a pending cancellation request (`cancellation_requested_at IS NOT NULL`).

| Request Initiator (`cancellation_requested_role`) | Partner Staff (`POST /api/partner/event-inquiries/{id}/cancellation-requests/decide`) | Administrator (`POST /api/admin/event-inquiries/{id}/cancellation-requests/decide`) |
| --- | --- | --- |
| `customer` | Allowed (`200 OK`) — partner may approve or reject | Allowed (`200 OK`) — administrator may approve or reject |
| `partner_staff` | Forbidden (`403 SELF_APPROVAL_FORBIDDEN`) — event stays `Event confirmed` and allocations stay `Active` | Allowed (`200 OK`) — administrator may approve or reject |

## Allocation Release Invariant (`Inv_CancelledReleasesAllocations`)

- **Pending cancellation:** Submitting a cancellation request keeps the inquiry in `Event confirmed` and preserves all `Active` rows in `event_allocations` so F5/F7 slot capacity remains held until an authorized decision is made.
- **Forbidden self-approval (`403 SELF_APPROVAL_FORBIDDEN`):** No database writes occur; `status` stays `Event confirmed`, `cancellation_requested_at` remains set for administrator review, and all `EventAllocationModel` rows remain `Active`.
- **Authorized approval (`200 OK`):** All `Active` rows in `event_allocations` for the inquiry are atomically transitioned to `Released` (`released_at`, `released_by` populated), `status` transitions to `Cancelled`, and F5/F7 slot capacity is restored.

## Verification

Run backend lint and tests:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f6_event_inquiries.py -q
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```
