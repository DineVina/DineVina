# F2 — Implementation Plan

1. Model ownership/membership through F1, venue review revision, published pointer and audit history; map existing lowercase venue statuses and preserve seed fixtures. Write idempotent SQL migrations and a no-data-loss rollback strategy.
2. Define versioned partner create/edit/submit and admin queue/approve/return/suspend/restore API contracts with request schemas, immutable revision IDs and conflict semantics.
3. Implement revision and role guards in a transaction; unify approved-only predicates across F3/F4/F7/F9. On suspension, retain confirmed bookings, create per-booking admin cases and enqueue customer notifications reliably. Establish explicit access control and validation for photo storage.
4. Build partner form and admin review queue, including correction notes, current approved snapshot and retry states. Do not expose unapproved data via public UI.
5. Add API/E2E tests for full lifecycle, ownership, moderation races, suspension with existing reservations, public endpoints and restart persistence. Document safe seeding and migration.
