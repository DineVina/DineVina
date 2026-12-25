# F2 — Venue Onboarding and Moderation: Feature Specification

**Status:** Implemented & Verified (ratified for `#104`; post-ratification hardening via PR `#156`, `#166`, `#181`, `#188`). **Trace:** FR-2.1–2.5, UC-P02, UC-A01–A02; partner registration UC-P01 belongs to F1. **Related:** #104 (replaces #84), #109, [docs/f2-venue-onboarding.md](../../../docs/f2-venue-onboarding.md), [docs/moderation-suspended-state-invariants.md](../../../docs/moderation-suspended-state-invariants.md), [ADR 0008 (seed backfill batching)](../../../docs/adr/0008-startup-seed-backfill-batching.md). [Vision and use cases](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/PAs/PA3/fin/PA3-Group08).

**Decisions (2026-12-18 / 2026-12-20):**
1. Partner creates a venue profile in `draft`, edits it, and explicitly clicks **"Gửi duyệt" (`POST .../submit`)** to transition to `pending`.
2. Submission strictly enforces all 10 required fields from #104: `name`, `description`, `address`, `district`, `cuisine`, price range (`min_budget_vnd > 0`, `max_budget_vnd >= min_budget_vnd`, `price_range`), `max_capacity > 0`, `opening_hours`, `contact_phone`, and `cover_image` (safe `http://`, `https://`, or `/...` URL). Incomplete submissions are rejected (`422 INCOMPLETE_VENUE_PROFILE`) without changing status.
3. Lifecycle: `draft → pending → approved` or `pending → returned → (edit draft) → pending`; admin may also `suspend` an approved venue with a required reason while preserving confirmed reservations/event inquiries.
4. Editing an already `approved` venue creates a new `draft` revision (`revision_number + 1`) without mutating the currently `published_revision` on `venues` until an administrator approves the replacement revision.
5. Every state transition records an immutable chronological audit entry (`venue_moderation_audits`: actor ID, role, timestamp, action, from/to status, reason).
6. Automatic business-license upload/OCR verification is explicitly out of scope for #104.

## Behavior

Authorized partner staff (`role == "partner_staff"`) create venue drafts (`POST /api/partner/venues`) where server-derived `owner_user_id` is recorded as `actor.user_id`. A partner can list (`GET /api/partner/venues`), inspect (`GET /api/partner/venues/{venue_id}`), edit (`PUT /api/partner/venues/{venue_id}`), and submit (`POST /api/partner/venues/{venue_id}/submit`) only venues they own (`venue_id in actor.owned_venue_ids` or `venue.owner_user_id == actor.user_id` for partner-created venues). Foreign venue access returns `403 VENUE_ACCESS_DENIED`; customer or administrator access to partner onboarding writes returns `403 FORBIDDEN_ROLE`.

Administrator (`role == "administrator"`) inspects all venue submissions via the moderation queue (`GET /api/admin/venues`, `GET /api/admin/venues/{venue_id}`) and executes atomic moderation actions with revision conflict checking (`expected_revision` / `revision_id`, PostgreSQL `SELECT ... FOR UPDATE`, returning `409 REVISION_CONFLICT` on stale/concurrent moderation):
- **Approve (`POST /api/admin/venues/{venue_id}/approve`):** transitions `pending` revision to `approved`, marks any prior published revision `superseded`, publishes the revision snapshot onto `venues` (`status = "approved"`, `published_revision_id`), and records an audit entry.
- **Return for revision (`POST /api/admin/venues/{venue_id}/return`):** requires a non-blank `reason` (`422` if blank), marks the `pending` revision `returned` with `decision_reason`, sets `venues.status = "returned"` if not yet published (or preserves `"approved"` if a prior published snapshot exists), and records an audit entry visible to the partner.
- **Suspend (`POST /api/admin/venues/{venue_id}/suspend`):** requires a non-blank `reason`, sets `venues.status = "suspended"` and clears `published_revision_id` to immediately hide the venue from F3/F4/F7/F8 without deleting or cancelling existing reservations.

Only venues with `VenueModel.status == "approved"` appear in F3 discovery (`GET /api/venues`, `GET /api/venues/filters`, `GET /api/venues/{venue_id}`), F7 public availability, and F8 public promotions. `draft`, `pending`, `returned`, `rejected`, and `suspended` venues never leak to public endpoints.

## API Contract

| Endpoint | Method | Actor | Request / Query | Response & Errors |
| --- | :---: | --- | --- | --- |
| `/api/partner/venues` | `GET` | Partner Staff | `?status=` | `200` list of partner-owned venues with latest/published revision & audit history. `401`/`403`. |
| `/api/partner/venues/{venue_id}` | `GET` | Partner Staff | Owned `venue_id` | `200` `StaffVenueOut`. `403 VENUE_ACCESS_DENIED` / `404 VENUE_NOT_FOUND`. |
| `/api/partner/venues` | `POST` | Partner Staff | `VenueWriteIn` (`name` required; other fields validated if provided) | `201` created venue (`status="draft"`, `revision_number=1`, `owner_user_id=actor.user_id`). `422` on invalid values/URL. |
| `/api/partner/venues/{venue_id}` | `PUT` | Partner Staff | `VenueUpdateIn` (`+ expected_revision?`) | `200` updating `draft` or creating next `draft` revision without altering `published_revision`. `409 REVISION_CONFLICT`. |
| `/api/partner/venues/{venue_id}/submit` | `POST` | Partner Staff | Optional `{ expected_revision? }` | `200` validating all 10 required fields and moving `draft` → `pending`. `422 INCOMPLETE_VENUE_PROFILE`; `409` on stale/invalid state. |
| `/api/admin/venues` | `GET` | Administrator | `?status=&district=&q=&page=&page_size=` | `200` paginated moderation queue with status counts (`pending_count`, `returned_count`, `approved_count`, `draft_count`). `401`/`403`. |
| `/api/admin/venues/{venue_id}` | `GET` | Administrator | `venue_id` | `200` full profile, all revisions, and chronological audit history. `404`. |
| `/api/admin/venues/{venue_id}/approve` | `POST` | Administrator | `{ revision_id?, expected_revision?, note? }` | `200` atomically approving and publishing revision to `venues`. `409 REVISION_CONFLICT` if stale. |
| `/api/admin/venues/{venue_id}/return` | `POST` | Administrator | `{ revision_id?, expected_revision?, reason }` | `200` returning revision with mandatory `reason`. `422` on blank reason; `409` if stale. |
| `/api/admin/venues/{venue_id}/suspend` | `POST` | Administrator | `{ reason }` | `200` suspending venue immediately with mandatory `reason`. `422` on blank reason. |

## Acceptance scenarios

1. Partner creates a draft (`draft`), saves partial or full info, and submits (`pending`); submitting with any of the 10 required fields missing returns `422` with `missing_fields` and keeps status `draft`.
2. Another partner cannot view, edit, or submit a venue they do not own (`403 VENUE_ACCESS_DENIED`). Customers and partners calling admin moderation endpoints receive `403 FORBIDDEN_ROLE`.
3. Admin sees `pending` venues in the moderation queue, inspects full details, and either returns (`returned`) with mandatory reason (blank reason -> `422`) or approves (`approved`). Partner sees the admin's return reason, edits the profile, and resubmits (`pending`).
4. Once approved, the venue appears in F3 `GET /api/venues` search, `GET /api/venues/filters`, and `GET /api/venues/{venue_id}` detail. Before approval (`draft`, `pending`, `returned`, `rejected`, `suspended`), it never leaks through F3 endpoints.
5. Editing an already `approved` venue keeps the prior approved public snapshot visible until the new revision is approved. Concurrent moderation with a stale `revision_id` / `expected_revision` returns `409 REVISION_CONFLICT`.

## Boundaries

F1 owns actor/session identity (`ActorContext`); F3 reads `VenueModel.status == "approved"` snapshots; F4 manages menu dishes; F7 owns slot availability; F8 owns promotions. Automatic business-license file upload/OCR verification is out of scope.

## Post-ratification notes (reconciled 2026-12-26)

- **Suspended/rejected moderation guard (PR `#156`):** Approving or returning revisions on `suspended` or `rejected` venues is blocked to preserve moderation state invariants ([docs/moderation-suspended-state-invariants.md](../../../docs/moderation-suspended-state-invariants.md)).
- **Budget-bound synchronization (PR `#166`):** `min_budget_vnd`/`max_budget_vnd` are derived from `price_range` with forward backfill migration `backend/migrations/versions/0008_backfill_venue_budgets.sql`.
- **Batched startup seed backfill (PR `#181`, PR `#188`):** Startup F2 revision backfill is bounded to unlinked venues and runs in bulk batches ([ADR 0008](../../../docs/adr/0008-startup-seed-backfill-batching.md), `backend/tests/test_seed_backfill.py`).
