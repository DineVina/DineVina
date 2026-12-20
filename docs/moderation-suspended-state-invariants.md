# Suspended Moderation State Invariants (F2 & F8)

## Context

Formal verification of DineVina's moderation workflows with TLA+/TLC identified two safety invariants that must hold once an administrator suspends a venue (F2) or a promotion (F8):

- **F2 (`Inv_SuspendedIsTerminal`)**: A venue suspended or rejected by an administrator must not transition back to `approved` or `returned` via a stale `pending` revision, nor leave an active `pending` revision in the moderation queue.
- **F8 (`Inv_SuspendedCannotBeWithdrawnByPartner`)**: A promotion suspended by an administrator must remain in `suspended` status and cannot be overwritten to `withdrawn` by a partner self-withdrawal action.

## State Transition Guards

### F2 — Venue Onboarding & Moderation (`backend/app/onboarding_service.py`)

1. **`_resolve_target_pending_revision`**:
   - Before checking revision numbers or statuses, rejects any venue whose `status` is `"suspended"` or `"rejected"` with HTTP `409` (`REVISION_CONFLICT`), preventing both `admin_approve_venue` (`POST /api/admin/venues/{venue_id}/approve`) and `admin_return_venue` (`POST /api/admin/venues/{venue_id}/return`) from mutating a suspended/rejected venue.
   - Aligns F2's revision resolution contract with F8's `promotions_service._resolve_pending_target_revision`.
2. **`admin_suspend_venue`**:
   - When suspending a venue, if the latest revision has `status` in `("draft", "pending")`, transitions `latest.status` to `"superseded"` so the suspended venue does not leave a stale pending revision in the admin moderation queue.

### F8 — Promotions Lifecycle (`backend/app/promotions_service.py`)

1. **`withdraw_partner_promotion`**:
   - Rejects partner withdrawal (`POST /api/partner/venues/{venue_id}/promotions/{promotion_id}/withdraw`) when `promo.lifecycle_status == "suspended"` with HTTP `409` (`INVALID_STATE_TRANSITION`), preserving the administrative suspension state and audit semantics.

## Regression Tests

- `backend/tests/test_f2_onboarding.py::test_suspended_venue_blocks_approve_and_return_on_pending_revision`
- `backend/tests/test_f8_promotions.py::test_partner_cannot_withdraw_admin_suspended_promotion`

## Verification

Run backend lint:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
```

Run backend tests:

```bash
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```
