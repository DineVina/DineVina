# F2 — Tasks

- [x] F2-T01 Ratify review states (`draft`, `pending`, `returned`, `approved`, `rejected`, `suspended`), 10-field submit validation, existing status mapping, and owner/moderator RBAC contract (#104).
- [x] F2-T02 Add `venues` onboarding columns, `venue_revisions`, `venue_moderation_audits`, forward-only PostgreSQL migration `0004_f2_venue_onboarding.sql`, and idempotent `seed_f2_onboarding()` backfill.
- [x] F2-T03 Implement partner draft/edit/submit and admin queue/detail/approve/return/suspend endpoints with strict ownership, mandatory return reason, and `409 REVISION_CONFLICT` guards.
- [x] F2-T04 Verify approved-only F3 publication invariant (`draft`/`pending`/`returned`/`rejected`/`suspended` never leak to `GET /api/venues`, `GET /api/venues/filters`, or `GET /api/venues/{venue_id}`).
- [x] F2-T05 Build accessible Partner (`apps/partner`) and Admin (`apps/admin`) onboarding & moderation screens (`<= 20 KB` per file) and verify Customer F3 (`apps/web`) visibility.
- [x] F2-T06 Test full lifecycle, incomplete submission `422`, revision conflict `409`, RBAC (`401`/`403`), PostgreSQL migration, and cross-portal Playwright E2E.
- [x] F2-T07 Document F2 operations (`docs/f2-venue-onboarding.md`) and PA5 test cases (`docs/test-cases/f2-venue-onboarding.md`, >= 10 TC).
