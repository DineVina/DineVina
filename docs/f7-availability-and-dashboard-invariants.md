# F7 Availability Capacity Invariants & Partner Dashboard Pagination

## Context

Formal verification (TLA+/TLC) of DineVina's reservation and availability flows checks two core safety invariants across public availability (F7), standard reservations (F5), and event seat holds (F6):

- **`Inv_NoOverbookingSlotCap`**: Active reservation seats plus active event seat holds in any 30-minute slot never exceed the venue's effective slot capacity.
- **`Inv_AvailabilityMatchesBooking`**: Public availability responses (`GET /api/venues/{venue_id}/availability`) must agree with F5/F6 booking admission rules so a slot reported as `Available` for a given `party_size` is not immediately rejected due to a stricter capacity cap during booking.

Two integrity gaps were identified and resolved in F7:

1. **Capacity cap drift**: `calculate_public_availability` previously computed slot capacity from `settings.default_slot_capacity` alone, ignoring `venue.max_capacity` when `venue.max_capacity < settings.default_slot_capacity`.
2. **Coupled dashboard pagination**: `get_partner_dashboard` previously sliced `event_queue` using the `reservation_queue` offset (`(page - 1) * page_size`), so paging reservations to `page >= 2` hid open event inquiries on page 1.

## Cross-Feature Effective Capacity Contract

All capacity-checked flows share the same effective slot capacity formula:

```python
effective_capacity = min(int(venue.max_capacity), int(settings.default_slot_capacity))
```

| Feature | Module | Enforcement Point |
| --- | --- | --- |
| F5 Reservations | `backend/app/reservations_service.py` | Slot capacity check on reservation creation and confirmation |
| F6 Events | `backend/app/event_service.py` | Slot capacity check when reserving seats for event proposals |
| F7 Availability | `backend/app/availability_service.py` | `calculate_public_availability` computes `remaining = max(0, effective_capacity - occupied)` and returns `total_capacity = effective_capacity` |

When `venue.max_capacity` is lower than `settings.default_slot_capacity`, `GET /api/venues/{venue_id}/availability` clamps both `total_capacity` and `remaining_capacity` to `effective_capacity`, and marks slots as `"Sold out"` whenever `remaining < party_size` (matching F5 booking rejection).

## Partner Dashboard Independent Pagination Contract

Endpoint: `GET /api/partner/venues/{venue_id}/dashboard`

| Query Parameter | Type | Default | Range | Applies To |
| --- | --- | --- | --- | --- |
| `page` | `int` | `1` | `>= 1` | `reservation_queue` |
| `page_size` | `int` | `20` | `1..50` | `reservation_queue` (and fallback for `event_queue` when `event_page_size` is omitted) |
| `event_page` | `int` | `1` | `>= 1` | `event_queue` |
| `event_page_size` | `int \| None` | `None` | `1..50` | `event_queue` (defaults to `page_size` when omitted) |

Backward compatibility:

- Existing callers passing only `page` and `page_size` continue to work without changes, and `event_queue` now remains on page 1 instead of being offset by `reservation_queue`'s `page`.
- Callers needing independent event queue paging can pass `event_page` and optionally `event_page_size`.

## Verification

Run backend lint and test suites from the repository root:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```

Focused F7 regression tests in `backend/tests/test_f7_availability_dashboard.py`:

- `test_public_availability_clamps_capacity_to_venue_max_capacity`
- `test_partner_dashboard_paginates_event_queue_independently`
