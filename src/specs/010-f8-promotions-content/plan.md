# F8 — Implementation Plan

1. **Persistence & Migrations (`backend/app/models.py`, `backend/migrations/versions/0001_f8_promotions_moderation.sql`, `backend/app/migrate.py`):**
   - Add `PromotionModel`, `PromotionRevisionModel`, and `PromotionModerationAuditModel` with indexed lookup keys and non-cyclic foreign keys.
   - Add idempotent forward-only PostgreSQL migration `0001_f8_promotions_moderation.sql` and baseline bootstrap helper `create_baseline_schema()` so migration tests and CI Compose smoke checks run cleanly against the frozen `migration_baseline.json`.
   - Seed deterministic, clearly labeled sample promotions (`backend/app/fixtures/f8_promotions_fixture.json`, idempotent `seed_f8_promotions()`) covering approved active, upcoming, expired, pending, rejected, and unapproved-venue scenarios for immediate demo and verification.

2. **Moderation State Machine & Public Eligibility (`backend/app/promotions_service.py`, `backend/app/schemas.py`):**
   - Enforce `Asia/Ho_Chi_Minh` (`+07:00`) parsing/formatting and strict `[starts_at, ends_at)` validity (`ends_at > starts_at`).
   - Enforce `draft` creation -> explicit `submit` (`pending`) -> Admin `approve` / `reject` (required reason) / `suspend` (required reason), plus Partner `withdraw`.
   - Preserve `published_revision_id` across subsequent draft/pending/rejected edit revisions until replacement is approved; guard against concurrent/stale moderation via `revision_id` / `expected_revision` + row locking on PostgreSQL (`409 REVISION_CONFLICT`).
   - Expose public eligible offers in `GET /api/promotions` and attach `active_promotions` to F3 `/api/venues` and `/api/venues/{venue_id}`.

3. **Portal-Separated API & UI (`apps/web`, `apps/partner`, `apps/admin`, `packages/shared`):**
   - Add shared types and session/Bearer-aware API client in `packages/shared` (`promotion.ts`, `promotionApi.ts`, `promotions.css`).
   - **Partner Portal (`apps/partner`):** Add `Khuyến mãi (F8)` tab with `PartnerPromotions.tsx` + `PartnerPromotionForm.tsx` supporting create draft, edit (including editing approved promos without dropping live promo), submit for review, withdraw, and viewing admin rejection reason & revision/audit timeline.
   - **Admin Portal (`apps/admin`):** Add `Duyệt khuyến mãi (F8)` tab with `AdminPromotions.tsx` supporting status/venue/search filtering, inspecting revision diff/metadata & audit trail, approving, rejecting with required reason, and suspending.
   - **Customer Portal (`apps/web`):** Replace static `DEAL CUỐI TUẦN` placeholder in `PromoAndCtaSections.tsx` with live F8 active offers (while preserving `GỢI Ý BỞI DINE AI`), wire `VenueCard` deal badges and `Ưu đãi` discovery filter (`#59`), and add an `Ưu đãi` tab in `VenueDetailModal.tsx`. Keep every frontend file `<= 20 KB` and accessible.

4. **Automated Tests, E2E & Documentation:**
   - Backend `pytest`: `backend/tests/test_f8_promotions.py` covering draft->submit->approve/reject, required rejection reason, edit-approved keeping prior published revision live, `[starts_at, ends_at)` Vietnam time boundary & auto-expiry, unapproved/suspended venue isolation, stale revision `409`, XSS/URL validation, RBAC (`401`/`403`/portal origin), and F3 integration.
   - Playwright E2E: `tests-e2e/f8-promotions.spec.ts` exercising the full cross-portal flow (`apps/partner` -> `apps/admin` -> `apps/web`).
   - Docs & PA5 Test Cases: `docs/f8-promotions.md` and `docs/test-cases/f8-promotions.md` (>= 10 test cases).
