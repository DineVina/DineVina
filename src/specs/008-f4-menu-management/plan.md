# F4 — Implementation Plan

1. Inventory current `DishModel`, public F3 schema and fixture; extend item audit/revision/soft-delete fields using an idempotent migration without dropping existing data.
2. Define scoped partner list/create/update/delete contracts and public visibility behavior; choose explicit expected revision and validation errors. Reuse F1 actor and F2 approved-venue predicate.
3. Implement mutation and public read filters transactionally; keep direct publishing consistent with the 2026-12-18 product decision and F3 search response contract.
4. Build partner menu list/form, deletion confirmation, conflict, empty and retry states. Keep customer menu accessible from venue detail.
5. Test ownership, validation, revisions, direct publication, hidden venues, soft deletion and F3 regression on API and E2E; verify migration on PostgreSQL.
