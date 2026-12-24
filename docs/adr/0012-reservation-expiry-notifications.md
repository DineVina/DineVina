# ADR 0012: Notify both sides when a reservation request expires

Status: Accepted for issue #225

## Context

A pending request expires 60 minutes after creation. Until now it only expired when someone loaded a page that touched it, and nobody was told. The customer could keep waiting for a table that was no longer held. [ADR 0004](0004-cancellation-email.md) already provides an email queue and a worker for partner cancellations. [ADR 0011](0011-pending-reservation-withdrawal.md) left notification and background expiry to this issue.

## Decision

- **Channel:** email. It reuses the existing sender, credentials and worker. SMS would need a paid provider and phone verification, which the project does not have.
- **Recipients:** the customer at their verified account email, independent of the optional booking contact, and every active partner account that has a current membership of the venue and a verified email.
- **One place for the transition:** `expire_reservation_if_due` changes the state, writes history and queues the emails in one transaction. F5, F7 and the sweep all call it. Its conditional update has a single winner, and the queue's primary key `(reservation_id, user_id)` is a second guard against duplicates.
- **Background sweep:** each API process checks for overdue requests every 60 seconds and commits each expiry separately. Expiry on access stays, so capacity and decisions are correct between sweeps.
- **Delivery:** the worker re-checks eligibility before sending, retries each recipient independently without expiring queued notices.

## Alternatives

- Reuse `cancellation_emails`: its key is the reservation alone, so it cannot hold two recipients, and its partner message fields do not apply.
- Run the sweep in the mail worker: the worker is optional and off by default, so requests would stop expiring in the background when email is off.
- Add a scheduler or message broker (Celery, APScheduler): a new dependency and service for one small query per minute.

## Consequences

An email is queued at most about 60 seconds after the deadline when nobody opens the portals. Several API processes may sweep at once; only one makes each transition. SMTP delivery remains at least once, not exactly once. Customers and partners whose accounts were activated without email verification get no email but still see the expired state in their portal. Real delivery depends on the operator enabling the worker as described in the [runbook](../../deployment/cancellation-email.md).

Existing stored response deadlines are preserved; only new requests use the 60-minute window. The API sweeper runs every 60 seconds, so automatic processing can occur shortly after the deadline.
