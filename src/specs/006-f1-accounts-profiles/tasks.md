# F1 — Tasks

- [x] F1-T01 Reconcile spec with issue #103 and Figma UI (email/phone + password, `/api/me`, DB memberships).
- [x] F1-T02 Add `users`, `user_venue_memberships`, `password_reset_tokens` SQLAlchemy models and migration `0005_f1_accounts_auth.sql`.
- [x] F1-T03 Implement `auth_service.py` (`scrypt`, lockout, portal checks, password reset tokens, profile updates) and remove demo auth from `auth.py`/`main.py`.
- [x] F1-T04 Add `/api/auth/*` and `/api/me` endpoints, link F2 venue creation to memberships, and add env-guarded `seed_f1_accounts()`.
- [x] F1-T05 Wire frontend adapters (`customerAuth.ts`, `partnerAuth.ts`, `adminAuth.ts`), `authApi.ts`, and `ProfileModal.tsx`; remove `X-User-*` headers and `demoCustomerId`.
- [x] F1-T06 Migrate backend tests + E2E specs to real DB-backed auth and add `test_f1_auth.py`.
- [x] F1-T07 Write ADR 0005, `docs/f1-account-auth.md`, and `docs/test-cases/f1-account-auth.md`.
