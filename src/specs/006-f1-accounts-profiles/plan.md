# F1 — Implementation Plan

1. Add `users`, `user_venue_memberships`, and `password_reset_tokens` models in `backend/app/models.py` and idempotent migration `backend/migrations/versions/0005_f1_accounts_auth.sql`.
2. Implement `backend/app/auth_service.py` using stdlib `hashlib.scrypt`, role-aware validation, brute-force lockout, portal role checks, SMTP/log password reset tokens, and profile updates.
3. Refactor `backend/app/auth.py` to remove demo headers/login flags and resolve `ActorContext` (role + `owned_venue_ids` + `token_version`) from the database on every request.
4. Wire `/api/auth/register`, `/api/auth/partner/register`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password`, and `GET/PUT /api/me` in `backend/app/main.py`; remove `POST /api/auth/session` and `X-User-*` CORS headers; add env-guarded `seed_f1_accounts()`.
5. Update `@dinevina/shared` (`authApi.ts`, `reservationApi.ts`, `staffReservationApi.ts`) and all three portal auth adapters (`customerAuth.ts`, `partnerAuth.ts`, `adminAuth.ts`) plus `ProfileModal.tsx`.
6. Update backend tests (`auth_helpers.py`, `test_f1_auth.py`, regression suites), Playwright E2E specs, docs, ADR 0005, and test case matrix (`docs/test-cases/f1-account-auth.md`).
7. Add email ownership verification for new customer and partner registrations (`backend/app/email_verification.py`, `backend/migrations/versions/0006_f1_email_verification.sql`, [ADR 0006](../../../docs/adr/0006-f1-email-ownership-verification.md)), confirm-password validation on sign-up (PR `#229`, `tests-e2e/password-confirm.spec.ts`), and SMTP/reset-token recovery hardening (PR `#237`). Verify with `backend/tests/test_email_verification.py`, `tests-e2e/email-verification.spec.ts`, and `tests-e2e/f1-reset-password.spec.ts`.
