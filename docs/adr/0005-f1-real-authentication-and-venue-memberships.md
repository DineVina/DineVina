# ADR 0005: Real F1 account authentication, DB-backed venue memberships, and removal of demo auth

Status: Accepted  
Supersedes: Demo authentication / header fallback sections of [ADR 0003](./0003-monorepo-role-subdomains-and-cross-origin-auth.md)

## Context

[ADR 0003](./0003-monorepo-role-subdomains-and-cross-origin-auth.md) split the frontend into three role-separated portals (`apps/web`, `apps/partner`, `apps/admin`) and added HMAC-SHA256 signed session tokens plus portal-origin enforcement. However, it temporarily left:

- `POST /api/auth/session` minting tokens from unverified `user_id`, `role`, and `venue_ids` supplied by the client (`AUTH_ALLOW_DEMO_LOGIN=true`);
- raw `X-User-Id`, `X-User-Role`, and `X-Partner-Venues` headers accepted by `get_current_actor()` (`AUTH_ALLOW_DEMO_HEADERS=true`);
- no persistent `users`, password hashes, user profiles, password-reset tokens, or partner-to-venue membership table in PostgreSQL.

Issue #103 requires real email/phone + password authentication, user profile persistence (`GET/PUT /api/me`), password recovery, server-derived partner venue ownership, and full removal of demo header/login bypasses.

## Decision

1. **PostgreSQL schema (`backend/migrations/versions/0005_f1_accounts_auth.sql`):**
   - `users`: stores `id`, unique lowercased `email`, unique normalized Vietnamese `phone` (optional), `full_name`, `password_hash`, `role` (`customer`, `partner_staff`, `administrator`), `status` (`active`, `disabled`), `preferences` (JSON), `failed_login_attempts`, `locked_until`, `token_version`, timestamps.
   - `user_venue_memberships`: unique `(user_id, venue_id)` linking `users(id)` and `venues(id)` with `ON DELETE CASCADE`. Source of truth for `ActorContext.owned_venue_ids`.
   - `password_reset_tokens`: stores SHA-256 `token_hash` (never plaintext token), `expires_at`, and `used_at` for single-use 30-minute recovery links.

2. **Password hashing without extra runtime dependencies:**
   - Use Python standard library `hashlib.scrypt` (`n=16384, r=8, p=1, dklen=32`) with a random 16-byte per-user salt (`os.urandom(16)`), encoded as `scrypt$<n>$<r>$<p>$<salt_b64>$<hash_b64>`, verified with `hmac.compare_digest`.
   - Enforce server-side role-aware rules: customers require `>= 8` chars with letter + digit; partners require `>= 8` chars with uppercase, lowercase, and digit.

3. **Real auth endpoints & complete removal of demo auth:**
   - Remove `AUTH_ALLOW_DEMO_HEADERS`, `AUTH_ALLOW_DEMO_LOGIN`, `POST /api/auth/session`, and all `X-User-Id` / `X-User-Role` / `X-Partner-Venues` parsing from `backend/app/auth.py`, `backend/app/main.py` CORS headers, deployment configs, and frontend API clients.
   - Add `POST /api/auth/register`, `POST /api/auth/partner/register`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/me`, and `PUT /api/me`, keeping `GET /api/auth/session` and `DELETE /api/auth/session`.
   - Partner registration creates a `draft` venue (still requiring Admin approval under F2) and inserts a `user_venue_memberships` row; `onboarding_service.create_partner_venue_draft` also creates the membership row.
   - Login enforces brute-force lockout (5 failed attempts → 15-minute lock, `423 ACCOUNT_LOCKED`) and portal role matching (`403 WRONG_PORTAL` on web/partner mismatch; generic `401 INVALID_CREDENTIALS` on the admin portal to avoid account/role enumeration).
   - Forgot-password always returns `200` (no account enumeration) and sends via Gmail SMTP when `PASSWORD_RESET_EMAIL_ENABLED=true`, or logs the link locally when disabled.

4. **DB-verified actor resolution and revocation:**
   - `get_current_actor()` verifies the signed `Authorization: Bearer` token or `HttpOnly` `dinevina_session` cookie, then loads `UserModel` and `UserVenueMembershipModel` rows from the database.
   - It enforces `user.status == "active"`, `user.token_version == payload["ver"]`, and constructs `ActorContext.owned_venue_ids` solely from `user_venue_memberships`.
   - Resetting a password increments `token_version`, immediately invalidating prior signed tokens. Revoking a membership row takes effect on the next request without waiting for token expiry.

5. **Seed account safety:**
   - `seed_f1_accounts()` seeds the 3 roles (`minhanh@dinevina.vn`, `partner@dinevina.vn`, `partner2@dinevina.vn`, `admin@dinevina.vn`) idempotently.
   - Passwords are read from `SEED_CUSTOMER_PASSWORD`, `SEED_PARTNER_PASSWORD`, `SEED_PARTNER2_PASSWORD`, and `SEED_ADMIN_PASSWORD`. A local dev/test default is used only when `DINEVINA_ENV`/`ENVIRONMENT` is not `prod`/`production`; production skips creating accounts whose seed password env var is unset.

## Alternatives

- **Managed external auth (Supabase Auth / Cognito):** Adds external service coupling, network latency, and credential management while the team is actively migrating data off Supabase onto GCP PostgreSQL ([ADR 0001](../../deployment/adr/0001-gcp-self-hosted-database.md)).
- **Email magic links only (earlier draft of Spec Kit 006):** Contradicted issue #103 and the approved Figma UI, which require email/password sign-in, registration, and forgot/reset flows.
- **Adding `argon2-cffi` / `bcrypt` / `PyJWT` dependencies:** Requires rebuilding images/lockfiles across environments when Python stdlib `hashlib.scrypt`, `secrets`, `hmac`, and the existing HMAC-SHA256 token format already cover DineVina's security needs cleanly.
- **Trusting `venues` inside signed JWT without DB lookup:** Simpler, but prevents immediate revocation when a partner loses access to a venue or resets a compromised password.

## Consequences

- Every protected endpoint across F2, F4, F5, F7, F8, and F1 requires a verified DB-backed session token or `HttpOnly` cookie; forged `X-User-*` headers always receive `401 AUTH_REQUIRED`.
- Each authenticated request performs a lightweight primary-key lookup on `users` plus an indexed lookup on `user_venue_memberships`.
- Production deployments must set `DINEVINA_ENV=production` and a strong random `AUTH_SECRET_KEY` (startup/verification fails if missing), and should configure `PASSWORD_RESET_EMAIL_ENABLED=true` with SMTP credentials to deliver real recovery emails.
- All backend tests and Playwright E2E tests now authenticate using real DB accounts and signed tokens (`backend/tests/auth_helpers.py` and `tests-e2e/support/auth.ts`).
