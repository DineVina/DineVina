# F8 — Promotions and Editorial Content: Feature Specification

**Status:** Implemented & Verified (ratified for `#107`; post-ratification hardening via PR `#156`). **Trace:** FR-8.1–8.4, UC-P10, UC-A03, UC-C07. **Related:** #107 (replaces #78), #80, #59, #58, #53, [docs/f8-promotions.md](../../../docs/f8-promotions.md), [docs/moderation-suspended-state-invariants.md](../../../docs/moderation-suspended-state-invariants.md), [docs/test-cases/f8-promotions.md](../../../docs/test-cases/f8-promotions.md).
**Decisions (2026-12-18 / 2026-12-19):**
1. Partner submissions require administrator approval before publication; menu edits remain direct under F4.
2. Partner creation saves a `draft` revision first, then an explicit **"Gửi duyệt" (submit)** action transitions that revision to `pending`.
3. Content/promotion edits produce a new `draft` revision (`revision_number + 1`); if the promotion already has a `published_revision`, that prior approved revision remains visible publicly until the replacement revision is approved, expires, or is withdrawn/suspended.
4. Interval `[starts_at, ends_at)` is start-inclusive and end-exclusive in `Asia/Ho_Chi_Minh` (`+07:00`).

## Behavior

An authorized partner (`role == "partner_staff"` with `venue_id` in server-derived `owned_venue_ids`) creates a `draft` submission for their venue with:
- `kind`: `"promotion"` (default) or `"editorial_content"`,
- `title` (non-blank `1..200` chars), `description` (plain text, max `2000` chars),
- `discount_type` (`"percent"` | `"amount_vnd"` | `"none"`) and `discount_value` (`1..100` for `percent`, `> 0` integer VND for `amount_vnd`, `0` for `none`; `"promotion"` requires `"percent"` or `"amount_vnd"`),
- `conditions` (eligibility conditions; required non-blank for `"promotion"`),
- `image_url` (optional, must be empty or safe `http://`, `https://`, or `/...` relative path),
- `starts_at` and `ends_at` in `Asia/Ho_Chi_Minh` (`ends_at > starts_at` strictly enforced).

Partner submits the `draft` revision (`POST .../submit`) to move it to `pending` (or withdraws/deletes non-withdrawn promotions). Editing a `rejected`, `pending`, or `approved` promotion creates a new `draft` revision while preserving historical revisions and audit trail; editing an already `approved` promotion does **not** alter `published_revision_id` before admin approval.

Administrator (`role == "administrator"`) reviews exact submitted `pending` revisions across all venues:
- **Approve** (`POST .../approve`): atomically marks the submitted revision `approved`, marks any prior published revision `superseded`, sets `published_revision_id`, and records an audit entry.
- **Reject** (`POST .../reject`): requires a non-blank `reason`, preserves the rejected revision with `decision_reason` so the partner can inspect it and create/submit a revised draft, and leaves any prior `published_revision` intact.
- **Suspend** (`POST .../suspend`): requires a non-blank `reason`, sets `lifecycle_status = "suspended"`, clears `published_revision_id`, and immediately hides the promotion from all public endpoints.

Public endpoints (`GET /api/promotions`, `GET /api/venues`, `GET /api/venues/{venue_id}`) expose **only** promotions where:
- `lifecycle_status` is not `withdrawn` or `suspended`,
- `published_revision_id` points to an `approved` revision,
- `VenueModel.status == "approved"`, and
- `starts_at <= now_utc < ends_at` (`[starts_at, ends_at)`).

Pending, draft, rejected, upcoming (`now < starts_at`), expired (`now >= ends_at`), withdrawn, suspended, or unapproved-venue promotions never appear in public endpoints or F3 deal badges. Conditions, discount badge, venue link, and expiry in `Asia/Ho_Chi_Minh` are shown on every public offer. Text is rendered safely without `dangerouslySetInnerHTML`.

## API Contract

| Endpoint | Method | Actor | Request / Query | Response & Errors |
| --- | :---: | --- | --- | --- |
| `/api/promotions` | `GET` | Public | `?venue_id=&kind=&page=&page_size=` | `200` with eligible public offers (`starts_at <= now < ends_at`, approved venue). |
| `/api/partner/venues/{venue_id}/promotions` | `GET` | Partner Staff | Owned `venue_id`, `?status=` | `200` with `venue_id`, `venue_name`, `venue_status`, `items[]` (latest + published revisions + audit history). `401`/`403`/`404`. |
| `/api/partner/venues/{venue_id}/promotions` | `POST` | Partner Staff | Promotion draft payload | `201` with created promotion (`status="draft"`, `revision_number=1`). `422` on invalid dates/discount/URL/fields. |
| `/api/partner/venues/{venue_id}/promotions/{promotion_id}` | `PUT` | Partner Staff | Promotion payload + optional `expected_revision` | `200` updating existing draft or creating next `draft` revision without altering `published_revision`. `409 REVISION_CONFLICT`. |
| `/api/partner/venues/{venue_id}/promotions/{promotion_id}/submit` | `POST` | Partner Staff | Optional `{ expected_revision? }` | `200` transitioning latest `draft` → `pending`. `409` on conflict or invalid state. |
| `/api/partner/venues/{venue_id}/promotions/{promotion_id}/withdraw` | `POST` | Partner Staff | Optional `{ reason? }` | `200` setting `withdrawn` and hiding any published revision immediately. |
| `/api/admin/promotions` | `GET` | Administrator | `?status=&venue_id=&kind=&q=&page=&page_size=` | `200` paginated moderation queue with revision + venue + audit history. `401`/`403`. |
| `/api/admin/promotions/{promotion_id}` | `GET` | Administrator | `promotion_id` | `200` full promotion detail, all revisions, and chronological audits. `404`. |
| `/api/admin/promotions/{promotion_id}/approve` | `POST` | Administrator | `{ revision_id?, expected_revision?, note? }` | `200` atomically publishing exact pending revision. `409 REVISION_CONFLICT` if stale/already moderated. |
| `/api/admin/promotions/{promotion_id}/reject` | `POST` | Administrator | `{ revision_id?, expected_revision?, reason }` | `200` recording required `reason` and preserving history. `422` on blank reason; `409` if stale. |
| `/api/admin/promotions/{promotion_id}/suspend` | `POST` | Administrator | `{ reason }` | `200` hiding promotion from public immediately. `422` on blank reason. |

## Acceptance scenarios

1. Partner creates a promotion with valid discount, conditions, safe `image_url`, and `ends_at > starts_at`; it starts as `draft`, transitions to `pending` upon `submit`, appears in Admin moderation queue, and remains absent from public APIs/UI. Invalid dates, invalid discount, blank conditions, unsafe URL, or foreign venue access is rejected (`422` / `403`).
2. Admin approves a pending revision; the offer becomes public only once `starts_at` is reached and disappears automatically at `ends_at` (`now >= ends_at`). Display includes discount, conditions, venue, and expiry. Admin rejection requires a reason and preserves review history visible to the partner.
3. Editing an already approved promotion creates a new `draft` revision while keeping the prior `published_revision` live until the replacement revision is submitted and approved. Stale or concurrent moderation decisions with mismatched `revision_id`/`expected_revision` return `409 REVISION_CONFLICT` without partial writes.
4. A suspended promotion or unapproved/suspended venue (`VenueModel.status != "approved"`) is absent from `/api/promotions`, `/api/venues`, and `/api/venues/{venue_id}` even if previously approved. Public responses never expose partner drafts or internal moderation notes.
5. Empty, expired, and error states are usable across Customer (`apps/web`), Partner (`apps/partner`), and Admin (`apps/admin`) portals; unsafe HTML/URLs are rejected/escaped.

## Boundaries

F1 owns authentication/portal boundaries (`ActorContext`, signed session cookie/Bearer token), F2 owns venue publication (`VenueModel.status == "approved"`), F3 consumes eligible public `active_promotions` in venue discovery/detail, F4 manages menu items directly. Automatic promo-code redemption at reservation/checkout and marketing email/push delivery are out of scope.

## Post-ratification notes (reconciled 2026-12-26)

- **Suspended promotion withdrawal guard (PR `#156`):** Partners cannot withdraw promotions that have been suspended by an administrator ([docs/moderation-suspended-state-invariants.md](../../../docs/moderation-suspended-state-invariants.md)).
