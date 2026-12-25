# F1 — Accounts and Profiles: Feature Specification

**Status:** Implemented & Verified (`#103`, [ADR 0005](../../../docs/adr/0005-f1-real-authentication-and-venue-memberships.md), [ADR 0006](../../../docs/adr/0006-f1-email-ownership-verification.md), PR `#229`, PR `#237`). **Trace:** FR-1.1–1.4, UC-C01–C03, UC-P01. **Related:** #103, [docs/f1-account-auth.md](../../../docs/f1-account-auth.md), [docs/f1-password-reset-concurrency.md](../../../docs/f1-password-reset-concurrency.md).

## Scope and decisions

Users authenticate with **email or Vietnamese phone number + password** (reconciled with issue #103 and the approved Figma UI; earlier magic-link draft superseded by ADR 0005). Passwords are hashed with stdlib `hashlib.scrypt` and a random per-user salt.

- **Customer:** register, sign in (email/phone), edit profile (`full_name`, `phone`, dining `preferences`) via `GET/PUT /api/me`, forgot/reset password via single-use 30-minute token, sign out.
- **Partner (`partner_staff`):** register (creates `draft` venue + `user_venue_memberships` row, hidden from public F3 until Admin approves in F2), sign in, forgot/reset password, access strictly scoped to DB venue memberships.
- **Administrator (`administrator`):** provisioned only via seed/env or trusted operator (never public registration). Admin sign-in returns generic `401 INVALID_CREDENTIALS` on any failure to prevent enumeration.
- **Demo auth removal:** `AUTH_ALLOW_DEMO_HEADERS`, `AUTH_ALLOW_DEMO_LOGIN`, `POST /api/auth/session`, and `X-User-*` header parsing are completely removed.

Out of scope: social OAuth (Google/Facebook), 2FA/MFA, account deletion policy.

## Acceptance scenarios

1. **Registration/sign-in:** Valid customer registration hashes password, creates session cookie/token, and returns `409 EMAIL_TAKEN` / `PHONE_TAKEN` on duplicates. Invalid email/phone/password returns `422`.
2. **Lockout & portal checks:** 5 consecutive wrong passwords lock the account for 15 minutes (`423 ACCOUNT_LOCKED`). Signing in on the wrong customer/partner portal returns `403 WRONG_PORTAL`; admin portal always returns generic `401 INVALID_CREDENTIALS`.
3. **DB-backed authorization:** `get_current_actor()` verifies token signature/expiry, loads `users` + `user_venue_memberships` from DB, checks `status == "active"` and `token_version`, and ignores spoofed `X-User-*` headers (`401 AUTH_REQUIRED`).
4. **Profile:** Authenticated user reads/updates `full_name`, `phone`, and `preferences` via `GET/PUT /api/me` without being able to change `role` or `owned_venue_ids`.
5. **Password recovery:** Forgot-password returns `200` regardless of account existence. Reset tokens are stored as SHA-256 hashes, expire after 30 minutes, are single-use, and increment `token_version` to revoke prior sessions.

### Email ownership verification for new accounts

New customer and partner registrations remain `pending_verification` and do not receive a session. Send a single-use verification link to the registration address; the token expires after 24 hours and only its digest is stored. Activating the link permits password login. Invalid, expired and previously used links are rejected. A generic resend endpoint limits resends for an account to one per minute. If SMTP fails during registration, rollback permits a fresh retry. Existing accounts are not changed by this feature and are not asserted to be verified. See [ADR 0006](../../../docs/adr/0006-f1-email-ownership-verification.md) for SMTP, failure and migration tradeoffs.
