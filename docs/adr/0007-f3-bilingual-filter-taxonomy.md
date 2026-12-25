# ADR 0007: Canonical bilingual discovery filter options

## Context

Discovery and recommendation filters must treat equivalent Vietnamese and English district, cuisine, and amenity labels consistently without merging unrelated values. Existing clients use string arrays and raw filter values.

## Decision

Use a shared backend taxonomy with explicit aliases and exact matching for supported terms. Return structured `district_options`, `cuisine_options`, and `amenity_options` containing stable values, Vietnamese and English labels, and aliases alongside the existing string arrays. Keep unknown values selectable. Apply discovery filters before pagination. The earlier proposal for a bilingual customer interface in PR #132 is not being integrated; the product language decision below takes precedence for the interface.

## Alternatives and consequences

Substring matching is simpler but conflates values such as District 1 and District 10. Rewriting persisted venue data would require migration and could change partner-authored content. An explicit taxonomy preserves stored data and legacy response fields but requires maintenance when aliases are added. Discovery applies taxonomy matching to database candidates in memory, so large datasets may require a later database-backed implementation.

## Verification

Run `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f3_bilingual_filters.py backend/tests/test_f3_discovery.py backend/tests/test_f9_recommendations.py -q` with a disposable database. Check that `/api/venues/filters` and recommendation options retain their existing API fields, and that equivalent Vietnamese and legacy English raw query values return the same approved venues. Verify the portal language and seeded Vietnamese content with `bunx playwright test tests-e2e/vietnamese-language.spec.ts` (or `npx` if Bun is unavailable).

## Product language (2026-12-20)

The customer, partner, and administrator interfaces use Vietnamese; demo venue and menu content is authored in Vietnamese. F9 specifies Vietnamese for customer preferences and explanations. Existing API fields and aliases remain compatible with older records and integrations; they do not imply an English interface or translation of partner-authored content.

The seed inserts missing demo records only. Changing the fixture does not overwrite records in an existing database; review any existing demo data separately. Do not use the destructive `force_refresh` option against a database containing real data. For a fresh demonstration, seed a new disposable database and check discovery, menu, and reservation flows.
