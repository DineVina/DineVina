# ADR 0004: Deterministic F9 Restaurant Recommender with Grounded LLM Enhancement and Rule-Based Fallback

Status: Accepted

## Context

Functional Group **F9 (Intelligent Assistance — `UC-AI01`, Issue `#108`)** requires DineVina to rank restaurants from structured diner criteria and/or a one-sentence Vietnamese description, display 1–2 sentences of explanation grounded strictly in verified database facts, verify live capacity before recommending, support zero-match fallback to F3 discovery, and hand off directly to F5 reservation creation.

At the same time, Vision NFRs (`AI-01`, `AI-02`, `PRIV-01`) and `src/specs/011-f9-intelligent-assistance/` impose strict reliability and truthfulness constraints:
1. Unapproved venues (`status != 'approved'`), closed days, blocked slots, or full F7 slots must never be recommended.
2. Recommendation ranking must be auditable and reproducible; explanations must never hallucinate prices, amenities, or availability.
3. No paid external LLM provider may become a single point of failure in CI, offline tests, or live traffic (`< 2.5 s` p95 target, `< 500 ms` fallback).
4. Optional RAG (`UC-AI02`) and OCR (`UC-AI03`) must remain decoupled from the core recommendation slice.

## Decision

The parser and canonicalizer described below retain Vietnamese/English aliases for legacy data compatibility. The product language decision and current demo seed behavior are documented in [ADR 0007](0007-f3-bilingual-filter-taxonomy.md): the supported interface and F9 customer experience use Vietnamese.


1. **Deterministic Eligibility + Multi-Attribute Scoring as the Authoritative Core (`backend/app/recommendation_service.py`):**
   - **Hard constraints (never relaxed):** `VenueModel.status == "approved"`, `VenueModel.max_capacity >= party_size`, live F7 slot/capacity verification via `calculate_public_availability(db, venue_id, reserved_date, party_size)`, and any user-marked `mandatory_amenities`.
   - **Deterministic Vietnamese/English intent parser & canonicalizer:** Normalizes mixed Vietnamese/English fixture labels (`Quận 1` / `District 1`, `Ẩm thực Việt` / `Vietnamese`, `Phòng riêng` / `Private Room`, etc.) and extracts structured intent (`party_size`, `reserved_date`, `reserved_time`, `district`, `cuisine`, `budget`, `occasion`, `amenities`, `dish_keywords`) from `natural_query` without requiring an external LLM call.
   - **Auditable 100-point weighted scorer:** `district (25)` + `cuisine (25)` + `budget overlap (20)` + `occasion/amenities/F4 available dishes (20)` + `rating & slot discount (10)`, with deterministic tie-breaking `(-score, -matched_count, -rating, -review_count, venue_id)`.
   - **Explicit progressive soft-constraint relaxation (`AF-1`) & F3 fallback (`AF-2`):** If no eligible venue matches all soft criteria, soft tiers are relaxed one at a time and disclosed in `relaxed_constraints[]`; if zero venues satisfy hard constraints, `f3_fallback_filters` and nearby `suggested_times[]` guide the user to F3 manual discovery.

2. **Optional Grounded External LLM Explainer with `< 500 ms` Rule-Based Fallback (`AF-3`):**
   - When `F9_LLM_ENABLED=true` and an API key (`F9_LLM_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY`) is provided via `.env`, the backend uses stdlib `urllib.request` (zero new runtime dependencies in `requirements.txt`) with `F9_LLM_TIMEOUT_SECONDS` (default and capped at `2.0 s`) to ask Gemini or an OpenAI-compatible model to polish the 1–2 sentence Vietnamese reasons strictly from a verified JSON fact table.
   - Every LLM-generated explanation passes `_is_grounded_explanation()` (rejecting HTML/oversized output and any numeric claim absent from verified venue/slot columns). On timeout, HTTP/network failure, missing key, or ungrounded output, the service immediately returns deterministic rule-based explanations (`explanation_mode = "rule_based_fallback"`) in `< 500 ms`.

3. **Zero PII Persistence & Explicit Session Consent (`PRIV-01`):**
   - `POST /api/recommendations` requires `consent_granted = true` (`422 CONSENT_REQUIRED` otherwise) and intentionally introduces no preference-history database tables or migrations, avoiding unauthorized profiling while keeping F3 manual filters available when consent is declined.

## Alternatives

- **Black-box ML / Collaborative Filtering (matrix factorization, neural ranker):** Rejected because DineVina currently operates on ~20 curated partner venues without historical click/rating interaction matrices (cold-start), and black-box weights violate `AI-02` auditability and explainability requirements.
- **LLM-first retrieval & ranking (sending full catalog to an external LLM to pick and rank restaurants):** Rejected because LLM ordering is non-deterministic, risks recommending unapproved or full venues, adds `> 1–3 s` latency per request, and fails completely when API keys are absent or rate-limited.
- **Embedding/Vector DB RAG for core recommendation:** Rejected as unnecessary complexity for structured tabular + short-text catalog data; RAG remains gated separately under `UC-AI02`.

## Consequences

- Core F9 recommendations work identically in offline CI, local SQLite/PostgreSQL, and production without paid API keys, while supporting optional LLM-polished explanations via `.env` configuration.
- Shared F5/F7 capacity changes (new bookings, blocked slots, closed days) and F4 dish edits take effect immediately in F9 recommendations without re-indexing or model retraining.
- When `feat/PA4_F8_Promotions` is merged into `dev`, F9 can incorporate active F8 `PromotionModel` discounts alongside slot `discount_percent` as an additive scoring/badge signal without changing the API contract.
