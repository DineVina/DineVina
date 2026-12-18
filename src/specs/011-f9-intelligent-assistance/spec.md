# F9 — Intelligent Assistance: Feature Specification

**Status:** Draft. **Trace:** FR-9.1–9.5, UC-AI01–AI03. **Related:** #90, #91, #92. The explainable recommender is the core committed slice; RAG and OCR are optional candidates, not automatic scope expansion.

## Core recommendation

A guest or customer enters party size, future date and time, with optional cuisine, budget, occasion and amenities, and explicitly consents to processing preferences for the recommendation session. Declining consent leaves normal F3 filters usable without recommendation preference tracking. Eligible venues must be approved, open and have F7 capacity for the requested slot and party. Rank eligible candidates deterministically from verified venue/menu attributes using documented weights; a stable ID breaks ties. Each reason is generated from the exact verified attributes used, with no invented claims or unsupported percentage. Show the relevant price range and explain that availability is a snapshot, not a reservation; F5 rechecks on submission.

Hard constraints (approval, open slot, capacity and any user-marked mandatory amenity) are never relaxed silently. If no exact matches exist, disclose each relaxed soft preference and return only venues satisfying hard constraints; if none qualify, show empty state and F3 manual filter/time adjustment. Provider or recommendation failure returns useful manual search; deterministic templates do not require an external LLM. Do not claim personalized learning or log identifiable preference histories without separate consent and retention policy.

## Acceptance scenarios

1. Given consent and valid future criteria, return only approved currently bookable venues with ranked results, auditable deterministic scores and explanations grounded in the current eligible data. Identical snapshot/input produces identical ordering.
2. Given unavailable/suspended venue or insufficient shared F5/F6/F7 capacity, exclude it; availability is rechecked at booking. Given changed attributes, reasons no longer use stale facts.
3. Zero matches reveal which soft constraints changed, retain hard constraints and link to F3; unavailable ranking service or timeout shows manual search, no fabricated answers. Invalid date, time and party size yield field errors.
4. No consent means no recommendation request or preference tracking and ordinary discovery remains available. No identifying preference data or secrets enter logs.
5. An offline evaluation set covers relevance, no-match and factual grounding; report dataset, hardware, concurrency and p95. Source UC-AI01 targets p95 <2.5 s at 50 concurrent users and fallback <500 ms: these are acceptance targets, not verified performance.

## Optional candidates, gated separately

- **RAG / FR-9.4 / UC-AI02:** answer only from approved venue/menu/policy sources, cite exact source and revision, abstain and offer contact when evidence is missing, enforce venue visibility and invalidate stale sources. Allergen answers must not infer safety. This is a candidate requiring explicit sprint selection, threat/quality review and evaluation before release.
- **OCR / FR-9.5 / UC-AI03:** partner uploads allowed image/PDF; process in an isolated size/type-limited pipeline, produce an editable draft with low-confidence fields marked; authorized human review and save through F4 precedes any publication. Handle deletion, retention, bad files and provider errors; candidate requires separate scope decision.

## Dependencies

F1 governs partner actions; F2 and F4 supply approved public facts; F7/F6/F5 supply live shared availability; F3 is the fallback. No paid provider, model, location permission or unverified inference is required for core ranking. Privacy retention and hard/soft criterion UI need review before implementation.
