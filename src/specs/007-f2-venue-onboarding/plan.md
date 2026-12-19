# F2 — Implementation Plan

1. **Persistence & Migrations (`backend/app/models.py`, `backend/migrations/versions/0004_f2_venue_onboarding.sql`, `backend/app/seed.py`):**
   - Extend `VenueModel` (`venues`) with `owner_user_id`, `published_revision_id`, `latest_revision_id`, `created_by`, `updated_by`, `created_at`, `updated_at`.
   - Add `VenueRevisionModel` (`venue_revisions`) storing immutable profile snapshots (`revision_number`, 10+ onboarding fields, `status`, `submitted_by/at`, `reviewed_by/at`, `decision_reason`) and `VenueModerationAuditModel` (`venue_moderation_audits`) storing chronological history (`action`, `from_status`, `to_status`, `actor_id`, `actor_role`, `reason`, `created_at`).
   - Add idempotent forward-only PostgreSQL migration `0004_f2_venue_onboarding.sql` compatible with `migration_baseline.json` + `migrate.py`.
   - Add `seed_f2_onboarding()` in `seed.py` to idempotently backfill revision #1 and audit entries for seeded F3 venues (preserving exact `total_in_db = 26` and `approved_in_db = 20` invariants in `test_f3_discovery.py`) while populating realistic `pending` (`v-unapproved-001`), `returned` (`v-unapproved-002` with correction reason), and `approved` histories.

2. **Onboarding State Machine & Moderation Service (`backend/app/onboarding_service.py`, `backend/app/schemas.py`, `backend/app/main.py`):**
   - Implement `VenueWriteIn`, `VenueUpdateIn`, `VenueSubmitIn`, `VenueApproveIn`, `VenueReturnIn`, `VenueSuspendIn`, and response schemas (`StaffVenueOut`, `VenueRevisionOut`, `VenueAuditOut`, `PartnerVenueListResponse`, `AdminVenueListResponse`).
   - Enforce safe URLs (`http://`, `https://`, `/...`), positive VND budget bounds (`max_budget_vnd >= min_budget_vnd`), capacity > 0, strict 10-field completeness on `submit`, unique slug generation on `venues`, and row-level locking (`WITH FOR UPDATE` on PostgreSQL) + `409 REVISION_CONFLICT` checks.
   - Enforce strict ownership (`actor.role == "partner_staff"` and (`venue_id in actor.owned_venue_ids` or `venue.owner_user_id == actor.user_id`)) and administrator-only moderation (`actor.role == "administrator"`).
   - Register all `/api/partner/venues*` and `/api/admin/venues*` endpoints in `backend/app/main.py`.

3. **Portal-Separated UI (`packages/shared`, `apps/partner`, `apps/admin`, `apps/web`):**
   - Add `venueOnboarding.ts`, `venueOnboardingApi.ts`, and `onboarding.css` in `packages/shared`.
   - **Partner Portal (`apps/partner`):** Add `Hồ sơ nhà hàng` tab with `PartnerOnboarding.tsx`, `PartnerVenueForm.tsx`, and `PartnerVenueCard.tsx` (`<= 20 KB` each) supporting create draft, edit, completeness validation + submit, viewing return reason, and viewing moderation audit history.
   - **Admin Portal (`apps/admin`):** Add `Duyệt nhà hàng` tab with `AdminVenues.tsx` and `AdminVenueCard.tsx` (`<= 20 KB` each) supporting status/district/search filtering, inspecting full venue profile + cover preview + audit history, approving, returning with mandatory reason, and suspending.
   - **Customer Portal (`apps/web`):** Ensure `apps/web/src/App.tsx` loads up to `page_size=50` so newly approved venues appear immediately alongside seeded venues in F3 discovery and detail modal.

4. **Tests & Documentation:**
   - Backend `pytest`: `backend/tests/test_f2_onboarding.py` covering draft -> submit -> return (reason required + visible) -> edit & resubmit -> approve -> F3 search & detail visibility, unapproved non-leakage, incomplete field `422`, editing already-approved venue preserving live snapshot, concurrent moderation `409 REVISION_CONFLICT`, and full RBAC matrix (`401`/`403` across guest, customer, foreign partner, partner calling admin, admin calling partner).
   - Update `backend/tests/test_migration_runner.py` to assert F2 tables/columns exist after applying `0004_f2_venue_onboarding.sql`.
   - Playwright E2E: `tests-e2e/f2-onboarding.spec.ts` covering the full cross-portal lifecycle (`apps/partner` -> `apps/admin` -> `apps/partner` -> `apps/admin` -> `apps/web`).
   - Docs & Test Cases: `docs/f2-venue-onboarding.md` and `docs/test-cases/f2-venue-onboarding.md` (>= 10 PA5 test cases).
