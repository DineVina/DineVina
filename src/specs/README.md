# DineVina Spec Kit — functional coverage

These are product/implementation planning artifacts, not evidence that features are implemented. The canonical acceptance source remains the [PA3 Vision](https://huggingface.co/datasets/DineVina/DineVina-artifacts/blob/main/docs/PAs/PA3/fin/PA3-Group08/Vision.md) and associated UC documents; later explicit product decisions are identified below. Each new group is a draft containing `spec.md`, `plan.md`, and unchecked `tasks.md` pending review. Existing F3/F5/F7 task checkboxes were reconciled against code, PostgreSQL 17, SQLite, and Playwright E2E evidence on 2026-12-18 (#98) and updated for `#97`: `61 passed, 3 skipped` on `postgres:17-alpine` (`51 passed, 13 skipped` on clean & aged SQLite) and `11 passed` Playwright E2E on `postgres:17-alpine`, while `#59`, `#93`–`#96`, `#99`, load benchmarks (`PERF-01`/`02`), and Partner/Admin/F3/F7-mutation E2E remain open.

The new F1/F2/F4/F6/F8/F9 artifacts were authored manually in a Spec Kit-like structure; the official Specify workflow and its clarify, checklist and analyze gates have not been run. Do not treat them as validated by Spec Kit until those steps have been completed and reviewed.

| Group | Feature | Spec Kit | Vision requirements | Existing work |
| --- | --- | --- | --- | --- |
| F1 | Accounts and profiles | [006](006-f1-accounts-profiles/spec.md) | FR-1.1–1.4; UC-C01–C03, UC-P01 | #81 |
| F2 | Venue onboarding | [007](007-f2-venue-onboarding/spec.md) | FR-2.1–2.5; UC-P02, UC-A01–A02 | #84 |
| F3 | Discovery and details | [002](002-f3-venue-discovery/spec.md) | FR-3.1–3.5; UC-C04–C05 | #59, #82 |
| F4 | Menu management/viewing | [008](008-f4-menu-management/spec.md) | FR-4.1–4.2; UC-P03, UC-C06 | #87 |
| F5 | Table reservations | [003](003-f5-table-reservation/spec.md) | FR-5.1–5.10; UC-C08–C11, UC-P06/P11/P12, UC-A04 | #79, #85, #93–#94, #99, #225 |
| F6 | Event inquiries/proposals | [009](009-f6-event-inquiries/spec.md) | FR-6.1–6.6, FR-5.7; UC-C12–C13, UC-P07–P09, UC-A04 | #84, #86 |
| F7 | Availability/dashboard | [004](004-f7-availability-partner-dashboard/spec.md) | FR-7.1–7.3; UC-P04–P05 | #87–#89, #93–#97 |
| F8 | Promotions/content | [010](010-f8-promotions-content/spec.md) | FR-8.1–8.4; UC-P10, UC-A03, UC-C07 | #78 |
| F9 | Intelligent assistance | [011](011-f9-intelligent-assistance/spec.md) | FR-9.1–9.5; UC-AI01–AI03 | #90–#92 |

[001](001-reservation-api/spec.md) is marked **Historical / Superseded** (early PA2 tutorial baseline), not the current F5/F7 persistence contract; its in-memory-store constraint conflicts with the active PostgreSQL specs (`002`–`004`) and `constitution.md` and must not be used as an implementation requirement. [005](005-dev-vps-deployment/spec.md) is infrastructure rather than a product functional group.

## Decisions recorded on 2026-12-18

- F1 uses email magic links, not passwords. The provider and email delivery are not selected or configured.
- F6 confirmation reserves the agreed seats over an agreed interval against shared F7 slot capacity. F5, F6 and F7 must use the same transaction and capacity contract; this is planned behavior, not an implementation claim.
- After F6 confirmation, customer or partner may request cancellation with a reason; partner/admin approval is required before capacity is released. Suspended venues keep confirmed bookings, notify customers and route each case to admin.
- Partner F4 menu edits publish directly for approved venues. F8 promotions/editorial content require moderation.
- F9 recommendations are the core slice; RAG and OCR remain optional candidates, consistent with Vision. Neither entails authorization to provision paid services.

## Cross-feature contracts and delivery order

1. F1 establishes server-derived actors and memberships; F2 uses them to decide venue ownership and publication. F3/F4/F7/F9 consume only published approved venues.
2. F4 supplies visible menu data to F3/F9. F8 moderation is independent from direct F4 menu edits.
3. F5 pending/confirmed holds and F6 confirmed event allocations consume F7 capacity. F6 inquiries and accepted proposals are not holds. Every write that changes a shared slot's capacity, block or allocation needs a compatible PostgreSQL transaction/lock strategy. Resolve #93 and #94 together before claiming FR-7.3.
4. F6 follows the existing F7 dashboard projection with full persisted inquiry/proposal/history workflows. The customer accepts exact versioned terms before partner confirms.
5. F9 filters approved venues and current capacity, gives grounded explanations and falls back to F3. Eligibility is a snapshot; F5 rechecks on booking.

Proposed defaults such as 15-minute magic links, session timeouts and promotion interval inclusivity are design assumptions rather than claims from historical reports; validate with owners when ratifying individual plans. Existing F1/F6/F8 provider choices, personal-data retention/deletion, changes to confirmed events and notification delivery are not yet decided; implementation tasks explicitly record these gaps.

**F5 policy update (2026-12-24):** The partner response window for new table requests is 60 minutes, superseding the 30-minute planning default in Vision FR-5.6 and the historical customer/partner use cases. See [F5 specification](003-f5-table-reservation/spec.md). Existing response deadlines remain unchanged.
