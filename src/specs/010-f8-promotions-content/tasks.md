# F8 — Tasks

- [x] F8-T01 Ratify content/offer schema, `draft -> submit -> approve/reject` revision/state contract, `Asia/Ho_Chi_Minh` `[starts_at, ends_at)` boundaries, and portal API routes.
- [x] F8-T02 Add persistence models, immutable audit trail, forward-only PostgreSQL migration, baseline bootstrap, and labeled seed data.
- [x] F8-T03 Implement scoped partner draft/edit/submit/withdraw and administrator queue/approve/reject/suspend endpoints with `409 REVISION_CONFLICT` handling.
- [x] F8-T04 Expose only currently eligible published offers in `GET /api/promotions` and F3 `/api/venues` + `/api/venues/{venue_id}`.
- [x] F8-T05 Build Partner (`apps/partner`), Admin (`apps/admin`), and Customer (`apps/web`) UI including conditions, discount, expiry, and moderation feedback (`<= 20 KB` per file).
- [x] F8-T06 Test `[starts_at, ends_at)` boundaries, revision conflicts, edit-while-published preservation, role/portal isolation, suspended/unapproved venues, safe URL/text rendering, and cross-portal Playwright E2E.
- [x] F8-T07 Document F8 operations (`docs/f8-promotions.md`) and PA5 test cases (`docs/test-cases/f8-promotions.md`).
