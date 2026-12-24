# ADR: Customer withdrawal of pending reservation requests

Status: Accepted for issue #226

## Context

Customers need to withdraw a pending request without applying the two-hour cancellation rule for confirmed bookings. Partner decisions, expiry, and customer actions can overlap.

## Decision

Reuse `Cancelled by customer`; identify withdrawal from the history transition `Pending confirmation → Cancelled by customer`. `POST /api/reservations/{id}/cancel` accepts a mandatory reason and `expected_status` (`Pending confirmation` or `Confirmed`). For compatibility, omitting the latter means `Confirmed`. The pending transition is allowed strictly before `response_deadline`; at the deadline it expires. An obsolete expected status returns 409, so a withdrawal cannot silently cancel a booking confirmed concurrently. Confirmed cancellation retains its existing cutoff.

The status and one history entry are committed together. PostgreSQL row locks serialize customer and partner decisions; expiry uses a conditional database update shared by F5 and F7, preventing an expiry from overwriting a competing decision. Cancelled requests no longer hold capacity. The owning partner sees the withdrawal message and history when the reservation queue is loaded or refreshed; this is an in-portal indication, not a push, email, or SMS notification.

## Alternatives and consequences

A separate `Withdrawn` status would require wider API, filter, and reporting changes. Reusing the existing state preserves compatibility, while the history disambiguates the two cases. A separate withdrawal endpoint would also work, but the expected-status field makes the existing endpoint safe for both intents. Notification delivery and background expiry are separate work in #225.

## Verification

Run `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f5_reservations.py backend/tests/test_f7_availability_dashboard.py -q` and the F5 Playwright tests. PostgreSQL is required to exercise the concurrent transaction test. In the customer portal create a pending request, choose **Rút yêu cầu**, enter a reason, and verify the corresponding partner queue entry and history after refresh.
