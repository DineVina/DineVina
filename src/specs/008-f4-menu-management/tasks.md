# F4 — Tasks

- [x] F4-T01 Freeze item schema (`price_vnd >= 0`, valid categories), visibility rules, and concurrency API against F3 (#105).
- [x] F4-T02 Add revision/audit/soft-delete migration (`0001_f4_menu_audit_soft_delete.sql`) and baseline-aware CI/migration tests.
- [x] F4-T03 Implement owner-scoped item CRUD (`menu_service.py` + `main.py`) and F3 soft-delete filtering.
- [x] F4-T04 Implement partner menu UI (`PartnerMenu.tsx`, `PartnerMenuForm.tsx`) and customer menu states (`VenueDetailModal.tsx`, removing hardcoded fallback).
- [x] F4-T05 Test authorization, price bounds (`>= 0`, reject `< 0`/fractional), categories, deletion, stale edits, F3 search/detail, F5/F7 regression, and Playwright E2E.
- [x] F4-T06 Document operations, verified API behavior (`docs/f4-menu-management.md`), and >= 10 test cases (`docs/test-cases/f4-menu-management.md`).
