# F2 — Venue Onboarding and Moderation: Feature Specification

**Status:** Draft. **Trace:** FR-2.1–2.5, UC-P02, UC-A01–A02; partner registration UC-P01 belongs to F1. **Related:** #84. [Vision and use cases](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/PAs/PA3/fin/PA3-Group08).

## Behavior

Authorized partner staff create and edit a venue draft with name, HCMC district/address, cuisine, contact hotline, description, photo references, amenities, price range in integer VND, total capacity and maximum party size. Name/location/cuisine/hotline and positive capacity are required; minimum price cannot exceed maximum; maximum party size cannot exceed total capacity. Drafts and returned submissions are editable only by members of the venue. Submitting a valid draft creates a reviewable immutable revision (`pending`); a reviewer approves or returns it with required correction notes. Only `approved` venues are public, including F3 filters, F4 menu, F7 availability and F9 recommendations.

Lifecycle: `draft → pending → approved` or `pending → returned → pending`; admin may suspend an approved venue with reason and later restore it to approved after review. Rejection, if used by existing data, is a nonpublic terminal administrative outcome with a reason; reapplication is a new submission. For a material change to an already approved profile, retain the previous approved public revision while a proposed revision awaits review. An admin suspension immediately hides the venue, preserves confirmed table and event bookings, notifies affected customers and creates an administrative case for each booking. Admin resolves cases individually; suspension itself must not cancel bookings or release event allocations. Actions and revision IDs are audited. This revision strategy is a proposed implementation policy, not a claim that it exists.

## Acceptance scenarios

1. Partner saves draft, submits valid information, receives `pending`; invalid values cause field-level errors and no submission. A different venue's partner cannot access it.
2. Admin returns a pending revision with notes; partner corrects and resubmits; review history is retained. Missing notes or stale revision is rejected without partial write.
3. Admin approves a pending revision; only the approved snapshot appears across public endpoints. A draft, returned, rejected or suspended venue cannot leak through public search, detail, facets or recommendations.
4. A pending edit to an already approved venue does not replace the last approved public snapshot. Approval atomically switches revision; suspension hides it, retains confirmed reservations and event allocations, creates individually actionable admin cases, and queues customer notifications without duplicate cases or silent cancellation.
5. Concurrent moderation of the same revision yields one decision and a conflict for the stale reviewer. Database/upload errors leave last approved state intact, preserve form inputs and permit retry.

## Boundaries

F1 owns actor/membership identity; F3 reads approved published snapshots; F4 manages items; F7 owns availability. Notification delivery channel and retry policy still need a cross-feature contract; case and notification creation must not lose a confirmed booking. File upload validation and storage provider selection are implementation decisions, not a mandate to accept unsafe remote URLs. Authentication and 403/404 privacy semantics must align with F1 and the existing API.
