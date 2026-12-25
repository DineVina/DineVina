# F9 — Intelligent Assistance: Feature Specification

**Status:** Core Recommender (`UC-AI01`) Implemented & Verified; Initial Frontend-Guide RAG (`UC-AI02`) Implemented ([ADR 0008](../../../docs/adr/0008-f9-rag-and-menu-ocr.md), PR `#170`); OCR (`UC-AI03`) Deferred. **Trace:** FR-9.1–9.5, UC-AI01–AI03. **Related:** #108 (replaces #90), #91, #92, PR `#170`, PR `#171`, [docs/f9-recommendations.md](../../../docs/f9-recommendations.md), [docs/f9-rag-ocr.md](../../../docs/f9-rag-ocr.md).
**Decisions (2026-12-19; updated 2026-12-21 / reconciled 2026-12-26):**
1. Core PA5 slice is **UC-AI01 (Explainable Restaurant Recommendation Engine)** ([ADR 0004](../../../docs/adr/0004-f9-deterministic-recommender-with-llm-fallback.md)). An initial **UC-AI02** frontend-guide retrieval slice (9 public guides with citations) has also been implemented ([ADR 0008](../../../docs/adr/0008-f9-rag-and-menu-ocr.md), PR `#170`). Live restaurant/menu RAG evaluation & production index rollout and OCR (`FR-9.5` / `UC-AI03`) remain open/deferred.
2. Core eligibility and ranking are **deterministic** over verified PostgreSQL venue (`status = 'approved'`), F4 menu (`DishModel`, `deleted_at IS NULL`, `is_available = true`), and live F7 slot/capacity (`calculate_public_availability`) snapshots.
3. Both structured preference inputs and a free-text Vietnamese description (`natural_query`) are supported; the product interface and demo data use Vietnamese. An optional external LLM formatting/intent provider (configured via `.env`) may polish explanations strictly from verified facts, with automatic **< 500 ms rule-based deterministic fallback** when unconfigured, failing, or exceeding timeout.
4. No identifiable customer preference histories or secrets are logged or persisted (`PRIV-01`).

## Core recommendation (`UC-AI01`)

A guest or customer provides dining preferences — structured criteria (`party_size`, `reserved_date`, optional `reserved_time`, `district`, `cuisine`, `min_budget_vnd`, `max_budget_vnd`, `occasion`, `amenities`, `mandatory_amenities`) and/or a one-sentence description (`natural_query`) — and explicitly confirms session preference consent (`consent_granted = true`). Declining consent (`consent_granted = false`) rejects recommendation tracking (`422 CONSENT_REQUIRED`) and keeps standard F3 discovery filters (`UC-C04`) available without tracking.

### Eligibility & Hard Constraints (never relaxed silently)
1. **Approved-only (`NON-NEGOTIABLE`):** `VenueModel.status == "approved"`. Unapproved (`pending`, `returned`, `rejected`, `suspended`) venues never appear.
2. **Capacity & F7 Live Slot Snapshot:** `VenueModel.max_capacity >= party_size`, venue is open on `reserved_date` weekday in F7 operating hours, and has at least one non-blocked `"available"` slot with `remaining_capacity >= party_size` (matching `reserved_time` when specified, or any open bookable slot on `reserved_date` when omitted).
3. **User-marked mandatory amenities:** Every item in `mandatory_amenities` must match the venue's verified `amenities` (using normalized canonical matching, including legacy Vietnamese/English data aliases for compatibility).

### Deterministic Scoring & Provenance
Eligible candidates are scored on a `0..100` scale with documented weights and broken deterministically on tie by `(-score, -matched_count, -rating, -review_count, venue_id)`:
- **District match (`25` pts):** exact/normalized district match (`Quận 1` / `District 1`, etc.).
- **Cuisine match (`25` pts):** normalized cuisine/category match.
- **Budget overlap (`20` pts):** full overlap with `[min_budget_vnd, max_budget_vnd]` (`20` pts) or partial proximity (`10` pts).
- **Occasion, amenities & dish/query relevance (`20` pts):** verified amenity tags, venue description/tagline, and available F4 dishes (`name`, `dietary_tags`, `category_name`).
- **Quality & slot value (`10` pts):** verified `rating` (`<= 8` pts) plus active slot `discount_percent` (`+2` pts).

Each recommendation returns:
- `rank` (`1..limit`), `score` (`0..100`), `score_breakdown`, `matched_attributes[]`,
- `explanation`: 1–2 concise Vietnamese sentences grounded strictly in verified attributes (`NFR-AI-02`),
- `factual_badges[]`: verifiable attribute pills (price range, remaining capacity at slot, district, cuisine, matched amenities/dishes),
- `availability_snapshot`: explicit snapshot timestamp/slot capacity + notice that availability is rechecked at F5 reservation submission.

### Relaxation, Zero-Match & Provider Fallback
- **Soft-constraint relaxation (`AF-1`):** If zero eligible venues match all soft preferences simultaneously, soft preferences (`query_keywords`, `amenities/occasion`, `budget`, `cuisine`, `district`) are relaxed progressively while preserving all hard constraints, and every relaxed criterion is explicitly listed in `relaxed_constraints[]`.
- **Zero eligible venues (`AF-2`):** If no approved venue satisfies hard constraints, return `items = []`, `fallback_triggered = true`, `fallback_reason = "no_eligible_venues"`, nearby `suggested_times[]` (±30/60 min open slots if any), and `f3_fallback_filters` so the UI navigates smoothly to F3 manual search (`UC-C04`).
- **Provider failure / timeout (`AF-3`):** When external LLM formatting fails, times out (`> F9_LLM_TIMEOUT_SECONDS`, default and maximum `2.0s`), produces ungrounded numbers/claims, or is disabled/unconfigured, the deterministic rule-based template generator produces grounded explanations within `< 500 ms` (`explanation_mode = "rule_based_fallback"` on failure/timeout, `"deterministic"` when local-only), keeping the UI responsive.

## API Contract

| Endpoint | Method | Actor | Request / Query | Response & Errors |
| --- | :---: | --- | --- | --- |
| `/api/recommendations/options` | `GET` | Public | — | `200` with approved-only `districts`, `cuisines`, `amenities`, `occasions`, budget bounds, `max_capacity`. |
| `/api/recommendations` | `POST` | Public | `RecommendationRequestIn` (`consent_granted`, `party_size`, `reserved_date`, optional `reserved_time`, `district`, `cuisine`, `min_budget_vnd`, `max_budget_vnd`, `occasion`, `amenities`, `mandatory_amenities`, `natural_query`, `limit`) | `200` `RecommendationResponseOut` with `items[]`, `parsed_intent`, `relaxed_constraints`, `fallback_used`, `explanation_mode`, `f3_fallback_filters`, `latency_ms`. `422` on `consent_granted=false`, past date/time, invalid `party_size` (`< 1` or `> 50`), or `min_budget > max_budget`. |

## Acceptance scenarios

1. Given `consent_granted = true` and valid future criteria (or `natural_query`), return only `approved` F7-bookable venues with deterministic scores, stable ordering, and 1–2 sentence explanations grounded 100% in verified DB columns. Identical snapshot/input yields identical ordering.
2. Given unapproved (`pending`/`returned`/`rejected`), closed weekday, blocked F7 slot, or insufficient shared F5/F7 capacity, exclude the venue; F5 rechecks capacity at booking submission.
3. Zero exact matches disclose every relaxed soft preference while keeping hard constraints; zero eligible venues return empty state with `f3_fallback_filters` and link to F3 search; LLM timeout/error triggers `< 500 ms` rule-based fallback without blocking UI.
4. `consent_granted = false` returns `422 CONSENT_REQUIRED` with zero preference logging/tracking; invalid past date/time or `party_size <= 0` returns `422`.
5. Offline evaluation dataset (`backend/app/fixtures/f9_eval_dataset.json`, 30 labeled scenarios) achieves 0 ineligible venues (`AI-02`), 100% factual grounding, Precision@3 >= 0.85, p95 < 2.5 s, and fallback < 500 ms (`AI-01`).

## RAG (`UC-AI02`) and OCR (`UC-AI03`) status

- **RAG / FR-9.4 / UC-AI02 (initial frontend-guide slice implemented, PR `#170`):** Public customer-guide retrieval with citations (`backend/app/rag_service.py`, `apps/web/src/GuideAssistant.tsx`, `scripts/build-rag-index.py`, `backend/tests/test_f9_rag.py`, `tests-e2e/f9-guide-rag.spec.ts`) follows [ADR 0008](../../../docs/adr/0008-f9-rag-and-menu-ocr.md) and [docs/f9-rag-ocr.md](../../../docs/f9-rag-ocr.md) (Gemini embeddings, LanceDB embedded index, `DineVina/vector-DB` artifact staging, top-3 retrieval). Full offline retrieval evaluation and production restaurant/menu RAG index deployment remain open; PR `#171` also hardened grounded explanation checks for reserved date parts.
- **OCR / FR-9.5 / UC-AI03 (deferred):** Still proposed/out of scope; must enforce upload isolation, low-confidence flags, and human review via F4 before any automatic import.
