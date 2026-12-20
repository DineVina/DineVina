# ADR 0006: Verify email ownership for new accounts

Status: Accepted. This supplements [ADR 0005](0005-f1-real-authentication-and-venue-memberships.md).

## Context

F1 authenticates passwords and checks roles and venue memberships, but an address with valid syntax could be used to create an active account without proving control of the mailbox. The product decision requires new customer and partner accounts to verify the address before signing in; existing accounts remain unchanged.

## Decision

Create new accounts in `pending_verification` without issuing a session. Send a single-use, 24-hour confirmation link over the existing Gmail SMTP account. Store only a hash of the token, and activate the account only after explicit confirmation; invalid, used and expired tokens are rejected. The web confirmation page removes the token fragment from the address bar, and users may request a replacement with a one-minute per-account cooldown. Public resend responses do not reveal whether an account exists. A failed initial SMTP send rolls back registration so it can be retried.

Existing `active` accounts are retained as-is and are not represented as verified; a separate migration policy is needed to verify them. Seed accounts remain usable. Backend SMTP configuration and an HTTPS public web URL are required for new signups. The API sends before committing the registration transaction; if SMTP accepts the message but the database commit later fails, the link will not work and registration must be retried.

## Alternatives and consequences

An external identity provider could handle verification but would introduce a new integration and migration. Automatically activating after format checks cannot establish mailbox control. Issuing a session prior to verification would leave protected flows accessible without proving control. Synchronous SMTP keeps deployment simple but adds latency and makes registration unavailable during mail outages; a durable delivery system may replace it later. Verification does not establish the identity of the individual behind a mailbox or prove control of old accounts.

## References

The [fastapi-users verification flow](https://github.com/fastapi-users/fastapi-users/blob/master/fastapi_users/manager.py) separates requesting verification from activating a verified user. DineVina retains its existing FastAPI and SQLAlchemy architecture without adding that dependency.
