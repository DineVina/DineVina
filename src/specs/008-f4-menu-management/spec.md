# F4 — Menu Management and Viewing: Feature Specification

**Status:** Draft. **Trace:** FR-4.1–4.2, UC-P03, UC-C06. **Related:** #87. Decision 2026-12-18: authorized partner menu edits publish directly; promotions/editorial require moderation (F8).

## Behavior

Partner staff with server-derived venue membership may create and edit categorized items with nonblank name, description, positive integer VND price, dietary tags and availability; they can remove an item after confirmation. Guests can see published menu items and prices only for approved venues without sign-in. A saved item is immediately visible for an approved venue; for a nonpublic venue it remains nonpublic. Unavailable items may be shown as unavailable but cannot be represented as available. Deletion removes the item from public results; preserve historical references and audit events through soft deletion. Do not imply unverified ingredients or dietary safety.

## Acceptance scenarios

1. An owner saves a valid item, reloads, and sees the same data; guests of an approved venue see the saved item and price. `0`, negative, fractional VND or blank name is rejected without changing the previous item.
2. An owner updates price/category/availability and a guest sees the change; a partner of another venue, customer or guest cannot mutate the item.
3. Cancelling deletion changes nothing; confirming deletion hides the item from public search and menu while audit references remain. An empty menu has a clear empty state.
4. Unapproved/suspended venue items are not disclosed by public menu, detail or F3 dish search. F9 can use only current visible, verified menu attributes.
5. Storage failure does not partially update item and keeps form contents for retry. Concurrent edits use revision checking and report conflict rather than silently overwriting.

## Dependencies

F1 authorizes membership, F2 controls publication, F3 consumes dish names/search and detail contracts, F9 consumes visible data. Optional OCR (F9 candidate) produces editable drafts only, never publishes automatically. Existing dish IDs/prices and F3 response fields must remain compatible.
