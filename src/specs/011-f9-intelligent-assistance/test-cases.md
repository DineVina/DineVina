# PA5 Verification & Test Cases - Group F9 (Intelligent Assistance)

**Performed by:** Trương Khánh Duy (`@tkduy2414-hue`) | **Reviewer:** Nguyễn Trung Kiên (`@ntkienclc`) | **Date:** 2026-12-20
**Related Issues:** `#108` (Done via PR `#119`), `#91` (`UC-AI01`), `#92` (Demo F9 -> F5 Handoff), `#109` (Regression F3/F5/F7)

---

## 1. Environment & Automated Verification Summary

Executed on branch `dev` (HEAD `287eda4`, synced with `DineVina/DineVina`) on macOS (`Python 3.11.14`, `pytest 9.1.1`, `Vite 7.3.8`, `TypeScript`).

| Check Suite | Command | Scope | Result | Duration / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Backend Lint (CI)** | `ruff check backend` | Entire `backend/` codebase | **PASS** | `All checks passed!` |
| **F9 AI Automated Suite** | `pytest backend/tests/test_f9_recommendations.py -v` | 10 F9 tests (ranking, consent, unapproved filter, F7/F5 live capacity, LLM fallback, 30 offline scenarios) | **PASS** | `10 passed` in `0.98s` |
| **Full Regression (F1-F9 incl. F3/F5/F7)** | `pytest -q` | All backend test suites (`test_f3_discovery.py`, `test_f5_reservations.py`, `test_f7_availability_dashboard.py`, etc.) | **PASS** | `165 passed, 20 skipped` in `4.30s` (20 live-Supabase/env-gated tests skipped locally) |
| **Frontend Monorepo Build** | `npm run build` | `@dinevina/web`, `@dinevina/partner`, `@dinevina/admin` (`tsc --noEmit && vite build`) | **PASS** | `web` `448ms`, `partner` `430ms`, `admin` `400ms` (zero errors) |

---

## 2. Detailed Test Cases for F9 (`UC-AI01` & Demo Flow `#92`)

| TC ID | Scenario / Requirement | Input | Expected Output (Rank, Reason, Fallback) | Actual Result & Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-F9-01** | Approved-only filter metadata (`GET /api/recommendations/options`) | Guest requests available cuisines, districts, and amenities options | Only attributes from `status = 'approved'` venues are returned; pending/rejected venues excluded | Verified via `test_f9_options_only_include_approved_venues` | **PASS** |
| **TC-F9-02** | Explicit session consent guardrail | Submit recommendation request with `consent = false` | Request rejected with `422` validation error; no preference processing occurs | Verified via `test_f9_requires_explicit_consent` | **PASS** |
| **TC-F9-03** | Boundary validation (past date/time, invalid party size) | Past date, past time slot today, `party_size = 0`, or `party_size > 50` | Inline `422` validation error returned before ranking queries execute | Verified via `test_f9_rejects_past_date_past_time_and_invalid_party_size` | **PASS** |
| **TC-F9-04** | Strict exclusion of unapproved & dynamic pending venues | Request matching attributes of a newly inserted `pending` / `unapproved` venue | Unapproved venue never appears in ranked results or relaxed suggestions | Verified via `test_f9_excludes_unapproved_and_dynamic_pending_venues` | **PASS** |
| **TC-F9-05** | Live F7 closed days, blocked slots & F5 capacity sync | Request slot on a venue's F7 closed day, blocked slot, or fully booked F5 slot | Unavailable venues/slots are excluded prior to ranking; only live-available slots surfaced | Verified via `test_f9_respects_f7_closed_days_blocked_slots_and_live_capacity` | **PASS** |
| **TC-F9-06** | Deterministic ranking & natural language parsing | Structured filters + natural language query (e.g., district, budget, cuisine, occasion) | Deterministic ranked list with match score, rank order, and 1-2 DB-grounded reason badges | Verified via `test_f9_deterministic_ordering_and_natural_language_parsing` | **PASS** |
| **TC-F9-07** | LLM failure / timeout / ungrounded output fallback (`< 500ms`) | Simulated LLM timeout, API error, or hallucinated/ungrounded response | Automatic failover in `< 500ms` to deterministic rule-based explanations strictly from DB fields; UI does not hang | Verified via `test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms` | **PASS** |
| **TC-F9-08** | Offline evaluation across 30 diverse dining scenarios | 30 scripted scenarios covering varied party sizes, budgets, districts, cuisines, and amenities | Grounding rate = `100%`, zero unapproved leaks, consistent top-K relevance across all 30 cases | Verified via `test_f9_offline_evaluation_30_scenarios` | **PASS** |
| **TC-F9-09** | Controlled soft relaxation & zero-match fallback to F3 | Over-constrained query (no exact match) and impossible capacity/budget query | Soft relaxation labels relaxed criteria; zero-match returns clear message + closest F3 filter handoff parameters | Verified via `test_f9_soft_relaxation_and_zero_match_f3_fallback` | **PASS** |
| **TC-F9-10** | Empty env base URL config resilience | Empty `GEMINI_BASE_URL` environment variable | Service safely defaults to standard Gemini API base URL without crashing; API keys remain in `.env` only | Verified via `test_f9_empty_env_base_url_falls_back_to_default_gemini_url` | **PASS** |
| **TC-F9-11** | **E2E UI (`#91`):** Ranked recommendations with score & grounded reasons | Open **Trợ lý AI** on `apps/web`, enter valid party size, district, budget, check consent, submit | UI displays ranked approved restaurants with numeric match score and 1-2 factual reason badges matching DB data | Live UI verified; see `evidence/F9_01_Ranked_Recommendations.png` | **PASS** |
| **TC-F9-12** | **E2E UI (`#92` & `#91`):** F9 -> F5 booking handoff & zero-match F3 fallback | (A) Click **Đặt bàn** from an AI-recommended card; (B) Submit impossible criteria (`0` matches) | (A) Opens F5 Booking modal pre-filled with selected venue, date, time, and party size; (B) Shows empty-state fallback notice and button to switch to F3 filters | Live UI verified; see `evidence/F9_02_F5_Booking_Handoff.png` & `evidence/F9_03_Zero_Match_Fallback.png` | **PASS** |

---

## 3. E2E UI Evidence Screenshots

### 3.1. Ranked Recommendations with Match Score & Grounded Reasons (`TC-F9-11` / `#91`)
![F9 Ranked Recommendations](evidence/F9_01_Ranked_Recommendations.png)

### 3.2. One-Click Handoff from AI Recommendation to F5 Table Booking (`TC-F9-12` / `#92`)
![F9 to F5 Booking Handoff](evidence/F9_02_F5_Booking_Handoff.png)

### 3.3. Zero-Match Fallback Notice & Redirect to F3 Manual Filters (`TC-F9-12` / `#91`)
![F9 Zero Match Fallback to F3](evidence/F9_03_Zero_Match_Fallback.png)

---

## 4. Regression & Closure Checklist (`#108`, `#91`, `#92`, `#109`)

- [x] Only approved venues (`status = 'approved'`) are recommended; zero hallucinated facts.
- [x] Each recommendation includes score/rank and 1-2 database-grounded reasons.
- [x] Zero-match state notifies customer and hands off to F3 search with nearest filters.
- [x] Model/API timeout or error falls back cleanly to rule-based engine (`< 500ms`) without UI freeze.
- [x] Recommendation card transitions directly to F5 booking modal with pre-filled details.
- [x] API keys kept strictly in `.env` (never committed).
- [x] `ruff check backend`, `pytest` (F1-F9 regression: `165 passed`), and `npm run build` (all 3 apps) all PASS.
