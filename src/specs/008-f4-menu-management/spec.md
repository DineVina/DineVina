# F4 — Menu Management and Viewing: Feature Specification

**Status:** Implemented & Verified (ratified for `#105`). **Trace:** FR-4.1–4.2, UC-P03, UC-C06. **Related:** #105 (replaces #87), [docs/f4-menu-management.md](../../../docs/f4-menu-management.md), [docs/test-cases/f4-menu-management.md](../../../docs/test-cases/f4-menu-management.md). Decision 2026-12-18: authorized partner menu edits publish directly; promotions/editorial require moderation (F8). Decision 2026-12-19: `price_vnd >= 0` (non-negative integer VND; `0` allowed, negative or fractional VND rejected).

## Behavior

Partner staff (`role == "partner_staff"`) with server-derived venue membership (`venue_id` in owned venues) may list, create, edit, toggle availability, and soft-delete categorized menu items for their owned venues. Each item has:
- non-blank `name` (trimmed `1..200` chars),
- valid `category_name` from the canonical Vietnamese menu categories (`Khai vị`, `Món chính`, `Món lẩu`, `Món nướng`, `Hải sản`, `Món chay`, `Món ăn kèm`, `Tráng miệng`, `Đồ uống`, `Set menu / Combo`) or existing seeded venue categories for backward compatibility,
- non-negative integer `price_vnd` (`>= 0`),
- optional `description`, `image_url`, `dietary_tags[]`, `is_signature`, and `is_available`.

Guests can see published menu items (grouped by `menu_categories`) and prices only for `approved` venues without sign-in. A saved item is immediately visible for an approved venue; for a nonpublic (`pending` / `returned` / `rejected`) venue it remains hidden from public F3 search and detail endpoints. Unavailable items (`is_available = false`) are shown clearly as unavailable (`Hết món` / dimmed) and cannot be represented as available in `signature_dishes_preview`.

Soft deletion (`deleted_at` timestamp) hides the item from partner active list and public F3 search/detail/preview while preserving historical database references and audit metadata (`revision`, `created_at`, `updated_at`, `updated_by`). Do not imply unverified ingredients or dietary safety.

## API Contract

| Endpoint | Method | Actor | Request / Query | Response & Errors |
| --- | :---: | --- | --- | --- |
| `/api/partner/venues/{venue_id}/dishes` | `GET` | Partner Staff | Owned `venue_id` | `200` with `venue_id`, `venue_name`, `dishes[]`, `menu_categories[]`. `401 AUTH_REQUIRED`; `403 FORBIDDEN_ROLE` / `VENUE_ACCESS_DENIED`; `404 VENUE_NOT_FOUND`. |
| `/api/partner/venues/{venue_id}/dishes` | `POST` | Partner Staff | `{category_name, name, description?, price_vnd, image_url?, dietary_tags?, is_signature?, is_available?}` | `201` with created dish (`revision=1`). `422 VALIDATION_ERROR` on blank name, `price_vnd < 0`, non-int price, or invalid category. |
| `/api/partner/venues/{venue_id}/dishes/{dish_id}` | `PUT` | Partner Staff | `{category_name, name, description?, price_vnd, image_url?, dietary_tags?, is_signature, is_available, expected_revision?}` | `200` with updated dish (`revision + 1`). `409 REVISION_CONFLICT` if `expected_revision` mismatches current `revision`; `404 DISH_NOT_FOUND`; `422 VALIDATION_ERROR`. |
| `/api/partner/venues/{venue_id}/dishes/{dish_id}` | `DELETE` | Partner Staff | Optional `expected_revision` query | `200` with soft-deleted dish metadata (`deleted_at` set). `404 DISH_NOT_FOUND` if missing or already deleted; `409 REVISION_CONFLICT` if stale. |

## Acceptance scenarios

1. An owner creates a valid item (including `price_vnd = 0` or positive integer VND), reloads, and sees the same persisted data; guests of an approved venue see the saved item, category grouping, and signature badge immediately. Negative, fractional VND, blank name, or invalid category is rejected (`422`) without changing existing items.
2. An owner updates price/category/signature/availability (`is_available` toggle) and a guest sees the change immediately (`Hết món` + dimmed when unavailable). Customers, administrators, unauthenticated guests, and partners of other venues receive `401` or `403` and cannot mutate the item.
3. Cancelling deletion in UI changes nothing; confirming deletion soft-deletes the item so it disappears from public F3 search (`?q=...`), venue detail, and `signature_dishes_preview`, while database audit fields remain intact. An empty menu renders a clear empty state (no hardcoded fallback menu).
4. Unapproved/suspended venue items are never disclosed by public menu, detail, or F3 dish search.
5. Storage/network failure does not partially update an item and keeps form contents for retry. Concurrent edits with `expected_revision` report `409 REVISION_CONFLICT` rather than silently overwriting.

## Dependencies

F1 authorizes membership (`ActorContext`), F2 controls publication (`VenueModel.status == "approved"`), F3 consumes dish names/search and detail contracts, F9 consumes visible data. Optional OCR (F9 candidate) is out of scope for #105. Existing dish IDs/prices and F3 response fields remain backward-compatible.
