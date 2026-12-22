# ADR 0004: Email for partner cancellations

Status: Accepted (delivery opt-in after identity integration and operator verification)

## Context

FR-5.8 requires notifying the customer when a partner cancels a confirmed reservation. The current reservation stores a customer ID, name and phone, but no email address. The role portals issue signed sessions, but the current demo login accepts client-selected identities and venue memberships. SMTP credentials will be supplied separately by the operator.

## Decision

Use a single DineVina sender through Google SMTP. The message follows a shared system template, identifies the partner and reservation, and includes the message entered by the partner. Persist the cancellation and an email delivery request together; process delivery separately with retries and a record of attempts. Define an honest delivery contract: SMTP acceptance is not proof of inbox delivery, and an ambiguous SMTP failure can cause a duplicate on retry.

Before enabling external delivery, establish a verified customer email and authenticate partner identity and venue access on the server. Signed demo sessions alone do not establish these facts. Do not use client-provided actor headers as proof of identity. Define how existing reservations without an email are handled rather than guessing an address.

## Alternatives

A separate sender for each partner requires onboarding and maintaining each partner's mail credentials. Sending directly during the cancellation request couples reservation state to the availability of SMTP and can lose or duplicate messages on failure. Both alternatives were rejected for this scope.

## Consequences

Deployment requires a configured Google SMTP account, credentials stored outside source control, a running delivery worker, and operational monitoring for failed messages. A schema migration, tests for authentication and delivery failure, and an end-to-end test of the partner message flow are needed. F1 now authenticates partner sessions and loads venue access from database memberships. For FR-5.8, the reservation contact must match the active booking customer's email and their latest verification link must have been used successfully. Manual activation and older links superseded by resend do not establish mailbox ownership. The worker rechecks the recipient before each attempt and fails historical queue entries without verification provenance. Operational enablement and an inbox check are described in the [runbook](../../deployment/cancellation-email.md).

## References

- [FastStream transactional outbox documentation](https://github.com/modern-python/faststream-outbox): atomic outbox writes and at-least-once delivery. The project uses a small SQLAlchemy worker instead of adding a broker integration dependency.
