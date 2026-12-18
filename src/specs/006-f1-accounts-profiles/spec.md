# F1 — Accounts and Profiles: Feature Specification

**Status:** Draft for review; user decisions 2026-12-18. **Trace:** FR-1.1–1.4, UC-C01–C03, UC-P01. **Related:** #81, [Vision](https://huggingface.co/datasets/DineVina/DineVina-artifacts/blob/main/docs/PAs/PA3/fin/PA3-Group08/Vision.md). Existing header-based identities are demo only.

## Scope and decisions

Guests register as customer or partner and authenticate using **email magic links only**; no passwords. Customer and partner identities use the same account, with roles and venue membership assigned server-side. Administrator status is provisioned by a trusted operator, never self-selected. Guest browsing remains public. The user can edit contact name, phone and dining preferences and reuse contact details in booking, with an editable snapshot per reservation. No social sign-in, billing, or account merging is in this increment.

A magic link is single-use, expires after 15 minutes, and never itself grants a role or venue membership. Link GET displays a confirmation page; only an explicit user-initiated POST consumes it, so mail security scanners cannot silently use it. Login requests return the same response for unknown and known addresses; resend and verification are rate-limited. Registration collects email and desired customer or partner role; a partner account gains rights only to venues created or explicitly assigned through a controlled membership workflow. A session has an idle timeout of 24 hours and absolute lifetime of 30 days, can be revoked at logout, and is stored in a Secure, HttpOnly, SameSite cookie with CSRF protection for mutations. Delivery and verification use a managed provider behind an adapter; provider choice and local development setup are implementation decisions. No magic-link token is logged, included in analytics, or stored in plaintext. Cookie and session design should be checked against the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Acceptance scenarios

1. **Registration/sign-in:** Given an unused or existing valid email, when the person requests a link and consumes it before expiry, then a verified session is created; an expired, already-used or tampered link cannot create a session. The visible request response does not reveal account existence.
2. **Roles and scope:** Given a customer, partner or admin session, protected endpoints derive actor ID and authorized venue scope from the server; forged `X-User-*`/`X-Partner-Venues` headers do not grant access. Creating a partner account never assigns administrator rights or another partner's venue.
3. **Profile:** Given a customer, when valid name, phone and preferences are saved, they persist and prefill the next booking; changing the profile does not rewrite historical reservation contact snapshots. Another actor cannot read or edit this profile.
4. **Failure and recovery:** Invalid email is rejected; provider outage yields a retryable error without creating an authenticated session. Sign-out revokes the session; replaying a link or a revoked session fails. Link requests can be retried without duplicate accounts.
5. **Migration:** Existing seed/demo data and tests remain usable only under explicitly enabled local/test demo mode; production rejects spoofable actor headers. Existing reservations keep their customer identity snapshots and migration must not silently attach records to a new account.

## Interfaces and dependencies

Proposed `/api/auth/magic-link`, `/api/auth/verify`, `/api/auth/session`, `/api/auth/logout`, `/api/me` and `/api/me/preferences`; schemas and exact status codes are ratified in OpenAPI before implementation. F2 owns venue onboarding and membership provisioning; F5/F6 own historical contact snapshots. Require accessible forms, generic auth errors, timestamps in UTC and no sensitive data in URLs beyond a short-lived single-use token; verify token is removed from browser address/history after exchange. Privacy retention and account deletion policy require an explicit product decision before implementation.
