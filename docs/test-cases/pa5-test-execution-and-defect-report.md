# PA5 §A — Test Execution, Defect Log & Test Summary

> **How to read this report:** sections 1, 2, 4 and 5 are the record of the run on `2026-12-22` (`06b6d83`) and have not been re-scored. Defect statuses in section 3.1 and the results in [section 6](#6-re-check-on-2026-12-26-dev-e477c8f) are current as of `2026-12-26` (`e477c8f`).

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

## 1. Pinned Release, Environment & Tooling

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Field | Value |
| --- | --- |
| **Repository** | `https://github.com/DineVina/DineVina` |
| **Pinned Branch / Commit** | `dev` @ `06b6d83` (`Merge pull request #182 from DineVina/feat/PA4_F3_UC-C04_Verification`) |
| **Previous Baseline** | `dev` @ `1b16f1c` (`2026-12-20`) — preserved in defect retest history below |
| **Execution Date** | `2026-12-22` (ICT) |
| **Local Environment** | Windows, Python `3.13.3`, `pytest 9.1.1`, `ruff`, `lancedb 0.42.1`, SQLite (clean disposable DBs per run), Node/npm + Playwright system Chrome (`v7.3.8` Vite builds) |
| **Deployed Environment** | Customer Portal `https://dinevina.duckdns.org` (GCP VM Nginx `8.231.251.62`, `1,992` approved venues) → Backend API `http://15.134.77.76:8080` (AWS EC2 `ap-southeast-2`); Partner `https://dinevina-partner.duckdns.org`; Admin `https://dinevina-admin.duckdns.org` |
| **Automated Checks** | `ruff check backend/app backend/tests` (`All checks passed!`) · `pytest backend/tests -v --tb=short` (`195 passed, 17 skipped, 0 failed in 62.67s`) · `npm run build` (`3/3` portals OK) · Playwright E2E (`15 passed in 1.9m` across F5, `UC-P06`, F6, F7, F9) |
| **Team Workbook Alignment** | Aligned with `DineVina PA5 - Test Cases.xlsx`, `DineVina PA5 - Test Report.xlsx`, and `DineVina PA5 - Test Plan.docx` (`TC-C09-01`..`10` updated in Kiên's workbook copies) |
| **Related Test Catalogs** | [F1](f1-account-auth.md), [F2](f2-venue-onboarding.md), [F3](f3-venue-discovery.md), [F4](f4-menu-management.md), [F5](f5-table-reservation.md), [F6](../f6-event-inquiry-test-cases.md), [F7](f7-availability-partner-dashboard.md), [F8](f8-promotions.md), [F9](f9-recommendations.md), [F9 spec cases](../../src/specs/011-f9-intelligent-assistance/test-cases.md) |

> **PostgreSQL-only / env-gated tests skipped on local SQLite (17 total):**
> - `backend/tests/test_migration_runner.py` — 14 tests (require PostgreSQL transactional DDL).
> - `backend/tests/test_email_verification.py` — 1 test (requires PostgreSQL row-locking / SMTP config).
> - `backend/tests/test_f5_reservations.py::test_concurrent_partner_cancellations_queue_one_email` — 1 test (requires PostgreSQL row locking).
> - `backend/tests/test_f7_availability_dashboard.py::test_postgresql_concurrent_revision_and_capacity_safety` — 1 test (requires PostgreSQL row locking).

---

## 2. Test Execution Log (All 9 Product Features + Deployment Check on `06b6d83`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 2.1 F1 — Account Auth, Profiles & Email Verification (14 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Includes PR `#125` (real auth), PR `#143` (synced from `#131`, email verification), PR `#158` (PostgreSQL row locking on reset tokens), PR `#169` (partner login role error), PR `#180` (password visibility toggle), and PR `#198` (portal display name restoration).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F1-01..12** | UC-C01..C03, UC-P01, UC-A01 | 2026-12-22 | **Pass** (12/12) | `test_f1_auth.py` (`11 passed`) and `test_email_verification.py` (`6 passed, 1 PG-only skipped`) passed on `06b6d83`. | — |
| **TC-F1-13** | Security | 2026-12-22 | **Pass** | `test_auth_cross_origin.py` (`5 passed`); live `GET https://dinevina.duckdns.org/api/reservations` with spoofed `X-User-Id`/`X-User-Role` returned `401 AUTH_REQUIRED`. | `BUG-F1-FIX-01` |
| **TC-F1-14** | Security | 2026-12-22 | **Pass** | `test_auth_cross_origin.py` verified signed bearer/cookie roundtrip and `403 FORBIDDEN_PORTAL_ORIGIN`. | — |

### 2.2 F2 — Venue Onboarding & Moderation (11 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Includes PR `#120`, **PR `#134`** (Phong — auto-generated price label update + execution notes), PR `#166` (budget bounds derivation & `v1–v3` backfill), PR `#181`, and PR `#188` (bulk startup seed backfill).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F2-01..11** | UC-P02, UC-A01, UC-A02, UC-C05 | 2026-12-22 | **Pass** (11/11) | `test_f2_onboarding.py` (`8 passed`) and `test_seed_backfill.py` (`3 passed`) passed on `06b6d83`; PR `#134` verified price-label regeneration on profile edit. | `BUG-F2-FIX-01` |

### 2.3 F3 — Restaurant Discovery & Filtering (14 Cases, Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Baseline executed by Võ Mỹ Ngọc in PR `#123` (`1b16f1c`). Re-verified on `06b6d83` after PR `#166` (`v1–v3` budgets), PR `#178` (API-driven facets & canonical VI/EN taxonomy), and **PR `#182`** (dedicated `tests-e2e/f3-venue-discovery.spec.ts`).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F3-01..08** | UC-C04 | 2026-12-22 | **Pass** (8/8) | `test_f3_discovery.py` (`32 passed`) & `test_f3_bilingual_filters.py` (`26 passed`); live `GET /api/venues/filters` returned `200` (`1,992` approved venues, `1.49s`). Note: `BUG-F3-04` (`502` on `2026-12-20`) not reproduced on `2026-12-22`. | `BUG-F3-04` (note) |
| **TC-F3-09** | UC-C04 | 2026-12-22 | **Pass** *(retested)* | **Fixed & retested live:** `v1` (`350K–480K`), `v2` (`299K–520K`), `v3` (`300K–650K`) now carry real budgets; `sort=price_asc` returns `10,000 VND` items first (`foody-1072634`, `foody-1103897`, ...). | `BUG-F3-03` (Fixed) |
| **TC-F3-10..12** | UC-C04 | 2026-12-22 | **Pass** (3/3) | Verified via `test_f3_discovery.py`, PR `#182`, and live `min_budget=500000&max_budget=200000` (`422`). | — |
| **TC-F3-13** | UC-C04 | 2026-12-22 | **Pass** *(retested)* | **Fixed & retested:** Live `GET /api/venues/filters` returned **23 unique Vietnamese districts** (0 VI/EN duplicates), `39` cuisine options, `11` amenity options; `DiscoveryFilters.tsx` renders dynamic API facets (PR `#178` / `#182`). | `BUG-F3-01`, `BUG-F3-02` (Fixed) |
| **TC-F3-14** | UC-C04 | 2026-12-22 | **Pass** | Clear-all reset verified in `test_f3_discovery.py` and PR `#182`. | — |

### 2.4 F4 — Menu Management (12 Cases, Kiên Review `#105`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F4-01..12** | UC-P03, UC-C06, RBAC | 2026-12-22 | **Pass** (12/12) | `test_f4_menu_management.py` (`4 passed`) and `test_rbac_roles.py` (`24 passed`) passed on `06b6d83`. Kiên review verified CRUD persistence, `revision` conflict handling, soft-delete hiding, and strict owner RBAC. | — |

### 2.5 F5 — Table Reservation Requests (18 Cases: 10 `UC-C09` + 8 Lifecycle)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Full step-by-step table aligned 1-to-1 with Phong's `DineVina PA5 - Test Cases.xlsx` is in [f5-table-reservation.md](f5-table-reservation.md). Includes **PR `#136`** (Phong `UC-P06` E2E), PR `#184` (verified email guard), and PR `#197` (localized Vietnamese phone/status validation).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-C09-01..10** | UC-C09 | 2026-12-22 | **Pass** (10/10) | `verify_uc_c09.py` (local script, not in the repository) passed `10/10` (`201 DV-E0021F`, `401 AUTH_REQUIRED`, `403 FORBIDDEN_ROLE`, `422` blank/invalid phone, `200` idempotent replay, `409 SLOT_FULL` + `['19:30', '20:30']`, `409 SLOT_BLOCKED`, `409 VENUE_CLOSED`/`201`, initial history entry). Playwright `f5-reservations.spec.ts` passed `7/7`. | `BUG-F5-FIX-01` |
| **TC-F5-01..03, 08..12** | UC-C08, C10, C11, UC-P06, P11, P12, UC-A04 | 2026-12-22 | **Pass** (8/8) | `test_f5_reservations.py` (`26 passed, 1 PG-only skipped`) and Playwright `f5-uc-p06.spec.ts` (`2/2 passed`: confirm `5.7s`, decline `5.2s`). | `BUG-F5-FIX-02` |

### 2.6 F6 — Event Inquiries, Proposals & Multi-Slot Allocations (15 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Detailed catalog in [f6-event-inquiry-test-cases.md](../f6-event-inquiry-test-cases.md). Merged via PR `#144` (synced from `#133`), **PR `#147`** (PostgreSQL `event_activities` FK fix), PR `#151`, PR `#154` (F7 `event_queue` pagination), **PR `#157`** (partner cancellation self-approval guard), PR `#191`, and PR `#196` (3-portal UI polish & localized roles).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F6-01..15** | UC-C12/C13, UC-P07..P09, UC-A04 | 2026-12-22 | **Pass** (15/15) | `test_f6_event_inquiries.py` (`4 passed`, covering lifecycle, multi-slot allocation, atomic rollback, cancellation guard) and Playwright `f6-event-inquiries.spec.ts` (`1 passed in 14.5s`: customer submit → partner proposal → customer accept → partner confirm `18:00/18:30/19:00` → customer cancel request → admin audit & approve). | `BUG-F6-FIX-01`, `BUG-F6-FIX-02` |

### 2.7 F7 — Availability & Partner Dashboard (10 Cases, Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Detailed steps in [f7-availability-partner-dashboard.md](f7-availability-partner-dashboard.md).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F7-01..10** | UC-P04, UC-P05 | 2026-12-22 | **Pass** (10/10) | `test_f7_availability_dashboard.py` (`17 passed, 1 PG-only skipped`) and Playwright `f7-partner-dashboard.spec.ts` (`4/4 passed`, incl. `UC-P04` reload persistence, Case 3 conflicts/360px/admin-blocked, and public API). | `BUG-F7-FIX-01..03` |

### 2.8 F8 — Promotions & Content Moderation (12 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Includes **PR `#135`** (Phong — E2E post-load promotion visibility) and `7f874e2` (prevent partner withdrawing admin-suspended promotions).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F8-01..12** | UC-P10, UC-A03, UC-C07 | 2026-12-22 | **Pass** (12/12) | `test_f8_promotions.py` (`8 passed`) passed on `06b6d83`. | — |

### 2.9 F9 — Intelligent Recommendations & RAG (12 Cases, AI Correctness, Kiên Review `#108`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Incorporates Duy's **PR `#168`** (`src/specs/011-f9-intelligent-assistance/test-cases.md` + 3 E2E screenshots), PR `#159`/`#160`/`#162`/`#165` (fallback date, natural query, timeout & logging), PR `#166` (budget fix), and PR `#170`/`#171`/`#183` (LanceDB RAG guide search & 50-venue catalog limit).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F9-01** | UC-AI01 (live smoke) | 2026-12-22 | **Fail** *(new symptom)* | `BUG-F3-03` (`0 VND` budget) is now fixed on live (`v1–v3` real ranges), **but** live `POST https://dinevina.duckdns.org/api/recommendations` with `consent_granted=true` over the `1,992`-venue live catalog **timed out after `35.04s`** (`TimeoutError`). Local `test_f9_recommendations.py` (`14/14`) and Playwright `f9-recommendations.spec.ts` (`5.7s`) passed. | **BUG-F9-01** |
| **TC-F9-02..12** | UC-AI01 | 2026-12-22 | **Pass** (11/11) | `test_f9_recommendations.py` (`14 passed`), `test_f9_rag.py` (`2 passed`), `test_f9_venue_catalog.py` (`3 passed`), and Playwright `f9-recommendations.spec.ts` (`1 passed in 5.7s`). Live request without `consent_granted=true` returned `422 CONSENT_REQUIRED`. | `BUG-F9-FIX-01`, `02` |

### 2.10 Deployment & Cross-Origin Check (1 Check)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Area | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-DEPLOY-01** | GCP/AWS CORS | 2026-12-22 | **Pass** *(retested)* | **Fixed & retested live:** `GET https://dinevina.duckdns.org/api/health` with `Origin: https://dinevina.duckdns.org` returned `200` (`0.41s`) with `access-control-allow-origin: https://dinevina.duckdns.org`. | `BUG-DEPLOY-01` (Fixed) |

---

## 3. Defect Log (Open & Fixed/Retested Defects)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 3.1 Open Defects (statuses updated 2026-12-26)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Defect ID | Defect Title | Defect Description | Function ID | Linked Test Case | Steps to Reproduce | Expected Result | Actual Result | Severity | Reported By | Date Reported | Status | Comment |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **BUG-F9-01** | Live `POST /api/recommendations` times out (`> 35s`) on expanded `1,992`-venue catalog | After the live deployed catalog grew from `23` to `1,992` approved venues, calling `POST https://dinevina.duckdns.org/api/recommendations` with `consent_granted=true` stalls past 35s. | UC-AI01 | `TC-F9-01` (live) | 1. Send `POST https://dinevina.duckdns.org/api/recommendations` with `consent_granted=true`, `party_size=4`, future date, `19:00`, `Quận 1`, `Việt`, `200K–450K`.<br>2. Wait up to 35s. | Returns `200` with ranked venues (or rule-based fallback) within `< 5s`. | Timed out at `20s` (first check) and `35.04s` (`TimeoutError: The read operation timed out`). Local fixture tests pass in seconds. | High | Nguyễn Trung Kiên | 2026-12-22 | **Open, partly fixed** | PR `#219` removed the per-venue queries. Retested live on `2026-12-26`: 3 of 3 requests returned `200` in `8.8–9.6s`, so the timeout is gone but the `< 5s` target is not met. |
| **BUG-F3-04** | Deployed API intermittently returned `502 Bad Gateway` (monitoring) | During initial PR `#123` execution on `2026-12-20`, ~35 consecutive requests returned nginx `502` for ~1 minute before recovering. | UC-C04 | `TC-F3-01` (note) | Open `https://dinevina.duckdns.org/` and send rapid `/api/venues` requests. | Every request returns `200` (or `422` for invalid params). | **Not reproduced** on `2026-12-20` or `2026-12-22` probes (`health` `0.41s`, `filters` `1.49s`). | High | Võ Mỹ Ngọc | 2026-12-20 | **Fixed** (`2026-12-23`) | Cause: the only API container was being replaced during a deploy. PR `#211` keeps the old container serving until the new one is healthy. Evidence in Issue `#150` (closed). |
| **BUG-F5-01** | Reservation API accepts a phone number with no digits | `POST /api/reservations` checks only the phone length (6–32 characters). The booking form checks the format, so only direct API calls are affected. | UC-C09 | `TC-C09-05` | Send a valid reservation request with `customer_phone="abcdef"`. | `422`, no reservation created. | `201`, reservation created (`e477c8f`, local SQLite). | Low | Found in the re-check | 2026-12-26 | **Open** | Not fixed yet. |

### 3.2 Fixed & Retested Defects (Retained from Testing Cycle)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Defect ID | Defect Title | Description & Fix Commit / PR | Function ID | Linked Test Case | Severity | Status | Retest Evidence (`06b6d83`, `2026-12-22`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **BUG-F3-01** | Filter dropdowns hardcoded instead of API facets | `DiscoveryFilters.tsx` now reads dynamic API facets (PR `#178`, PR `#182`). | UC-C04 | `TC-F3-13` | Medium | **Fixed & Retested** | `test_f3_discovery.py` (`32/32`) & live `GET /api/venues/filters` (`23` districts, `39` cuisines, `11` amenities). |
| **BUG-F3-02** | Mixed VI/EN metadata duplicated filter options | Restored canonical VI/EN taxonomy and aliases (PRs `#152`, `#153`, `#178`, `#182`). | UC-C04 | `TC-F3-05`, `TC-F3-08`, `TC-F3-13` | Medium | **Fixed & Retested** | `test_f3_bilingual_filters.py` (`26/26`) & live `/api/venues/filters` returned 23 unique Vietnamese districts. |
| **BUG-F3-03** | Branch venues `v1–v3` had `0 VND` budget | Derived budgets from `price_range` and backfilled `v1–v3` (PR `#166`, migration `0008`). | UC-C04 / UC-AI01 | `TC-F3-09`, `TC-F9-01` | Medium | **Fixed & Retested** | Live verified: `v1=350K–480K`, `v2=299K–520K`, `v3=300K–650K`; `sort=price_asc` starts at `10K`. |
| **BUG-DEPLOY-01** | Deployed CORS allowlist missing `dinevina.duckdns.org` | Updated portal origin/CORS defaults (`473460e` / backend redeploy). | Deployment / CORS | `TC-DEPLOY-01` | High | **Fixed & Retested** | Live `GET /api/health` with `Origin: https://dinevina.duckdns.org` returned `acao=https://dinevina.duckdns.org` (`200`, `0.41s`). |
| **BUG-F1-FIX-01** | Raw `X-User-*` headers accepted & demo session endpoint exposed | Replaced with signed sessions, `scrypt` hashing, and DB memberships (PR `#125`, `#143`, `#158`). | F1 / RBAC | `TC-F1-13`, `TC-C09-02` | Critical | **Fixed & Retested** | Live probe & `verify_uc_c09.py` both returned `401 AUTH_REQUIRED`. |
| **BUG-F2-FIX-01** | Auto-generated price label stale after profile edit | Updated `onboarding_service.py` (PR `#134`, `8d5ab29`). | UC-P02 | `TC-F2-05` | Low | **Fixed & Retested** | `test_f2_onboarding.py` (`8/8 passed`). |
| **BUG-F5-FIX-01** | Missing localized Vietnamese phone validation & status messages | Localized validation/status strings (PR `#197`, `0ab1113`). | UC-C09 | `TC-C09-04`, `TC-C09-05` | Low | **Fixed & Retested** | `verify_uc_c09.py` (`422`) & `f5-reservations.spec.ts` (`7/7 passed`). |
| **BUG-F5-FIX-02** | Cancellation email queued for unverified recipients | Required verified recipients (PR `#184`, migration `0009`). | UC-P11 | `TC-F5-11` | Medium | **Fixed & Retested** | `test_f5_reservations.py` (`26 passed, 1 PG-only skipped`). |
| **BUG-F6-FIX-01** | PostgreSQL FK error inserting `event_activities` | Fixed flush ordering inside `event_service.py` (PR `#147`, `06718b6`). | UC-P07..P09 | `TC-F6-01..15` | High | **Fixed & Retested** | `test_f6_event_inquiries.py` (`4/4`) & Playwright `f6-event-inquiries.spec.ts` (`1/1 passed`). |
| **BUG-F6-FIX-02** | Partner could self-approve partner-initiated event cancellation | Blocked with `403 SELF_APPROVAL_FORBIDDEN` (PR `#157`, `1209943`). | UC-P09 | `TC-F6-14` | High | **Fixed & Retested** | `test_partner_cannot_self_approve_partner_initiated_cancellation_but_admin_can` passed. |
| **BUG-F7-FIX-01** | F5 booking/confirm bypassed F7 hours, capacity, and blocks | Unified F5/F7 availability validation (PR `#124`, `116bf20`). | UC-P04 / UC-C09 | `TC-F7-08`, `TC-C09-08`, `TC-C09-09` | High | **Fixed & Retested** | `verify_uc_c09.py` & `test_f7_availability_dashboard.py` (`17/17 runnable`) passed. |
| **BUG-F7-FIX-02** | Dashboard search focus loss & pagination disabled | Decoupled fetches + 200ms debounce (PR `#126`, `1b16f1c`). | UC-P05 | `TC-F7-09` | Medium | **Fixed & Retested** | `test_dashboard_summary_filters_and_admin_access` passed. |
| **BUG-F7-FIX-03** | Dashboard `event_queue` pagination coupled to `reservation_queue` | Decoupled pagination parameters (PR `#154`, `d506128`). | UC-P05 / F6 | `TC-F7-09` | Medium | **Fixed & Retested** | `test_partner_dashboard_paginates_event_queue_independently` passed. |
| **BUG-F9-FIX-01** | F9 N+1 availability queries caused latency | Batched F7 lookups in `recommendation_service.py` (PR `#122`, `c6e510f`). | UC-AI01 | `TC-F9-07`, `TC-F9-08` | Medium | **Fixed & Retested** | `test_f9_recommendations.py` (`14/14 passed` on local fixture). |
| **BUG-F9-FIX-02** | Empty Gemini base URL broke fallback config | Defaulted empty env var cleanly (PR `#122`, `c6e510f`). | UC-AI01 | `TC-F9-10` | Low | **Fixed & Retested** | `test_f9_empty_env_base_url_falls_back_to_default_gemini_url` passed. |
| **BUG-FE-FIX-01** | Booking modal party-size clamp & reload on `INVALID_SLOT` | Updated `BookingModal.tsx` (PR `#126`, `1b16f1c`). | UC-C09 | `TC-C09-01` | Medium | **Fixed & Retested** | Playwright `f5-reservations.spec.ts` (`7/7 passed`). |

---

## 4. Test Summary

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 4.1 Per-Feature Summary (9 Product Features + Deployment Check)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Feature | Use Cases | Designed Cases | Passed | Failed | Not Run | Open Bugs Linked |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **F1 – Account Auth & Email Verification** | UC-C01..C03, UC-P01, UC-A01 | 14 | 14 | 0 | 0 | 0 (`BUG-F1-FIX-01` fixed) |
| **F2 – Venue Onboarding** | UC-P02, UC-A01, UC-A02 | 11 | 11 | 0 | 0 | 0 (`BUG-F2-FIX-01` fixed) |
| **F3 – Restaurant Discovery** *(regression)* | UC-C04, UC-C05 | 14 | 14 | 0 | 0 | 1 monitoring (`BUG-F3-04`); `BUG-F3-01..03` fixed |
| **F4 – Menu Management** | UC-P03, UC-C06 | 12 | 12 | 0 | 0 | 0 |
| **F5 – Table Reservations** *(incl. 10 `UC-C09`)* | UC-C08..C11, UC-P06, P11, P12, UC-A04 | 18 | 18 | 0 | 0 | 0 (`BUG-F5-FIX-01/02`, `BUG-FE-FIX-01` fixed) |
| **F6 – Event Inquiries & Allocations** | UC-C12/C13, UC-P07..P09, UC-A04 | 15 | 15 | 0 | 0 | 0 (`BUG-F6-FIX-01/02` fixed) |
| **F7 – Availability & Partner Dashboard** *(regression)* | UC-P04, UC-P05 | 10 | 10 | 0 | 0 | 0 (`BUG-F7-FIX-01..03` fixed) |
| **F8 – Promotions & Moderation** | UC-P10, UC-A03, UC-C07 | 12 | 12 | 0 | 0 | 0 |
| **F9 – Intelligent Recommendations & RAG** *(AI)* | UC-AI01 | 12 | 11 | 1 | 0 | **1 open (`BUG-F9-01`, live timeout)** |
| **Subtotal — 9 Product Features** | — | **118** | **117** | **1** | **0** | **2 open (`BUG-F9-01`, `BUG-F3-04`)** |
| **Deployment / CORS Verification** | GCP/AWS Cutover | 1 | 1 | 0 | 0 | 0 (`BUG-DEPLOY-01` fixed) |
| **Grand Total** | — | **119** | **118** | **1** | **0** | **2 open (16 fixed & retested)** |

### 4.2 Automated Backend Regression Totals (`06b6d83`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Test Module | Passed | Skipped (PG-only / env) | Failed | Focus |
| --- | :---: | :---: | :---: | --- |
| `test_auth_cross_origin.py` | 5 | 0 | 0 | CORS, bearer/cookie sessions, portal isolation |
| `test_email_verification.py` | 6 | 1 | 0 | F1 email ownership verification (PR `#143`) |
| `test_f1_auth.py` | 11 | 0 | 0 | F1 real auth, lockout, reset token locking |
| `test_f2_onboarding.py` | 8 | 0 | 0 | F2 onboarding, budget sync, moderation |
| `test_f3_bilingual_filters.py` | 26 | 0 | 0 | **F3 bilingual taxonomy regression** |
| `test_f3_discovery.py` | 32 | 0 | 0 | **F3 discovery & dynamic facets regression** |
| `test_f4_menu_management.py` | 4 | 0 | 0 | F4 menu CRUD, revision conflict, soft-delete |
| `test_f5_reservations.py` | 26 | 1 | 0 | **F5 regression** & verified email queue |
| `test_f6_event_inquiries.py` | 4 | 0 | 0 | **F6 lifecycle, rollback & self-approval guard** |
| `test_f7_availability_dashboard.py` | 17 | 1 | 0 | **F7 regression** & decoupled event queue |
| `test_f8_promotions.py` | 8 | 0 | 0 | F8 validity window & suspended guard |
| `test_f9_rag.py` | 2 | 0 | 0 | F9 RAG guide retrieval |
| `test_f9_recommendations.py` | 14 | 0 | 0 | **F9 AI correctness & 30-scenario eval** |
| `test_f9_venue_catalog.py` | 3 | 0 | 0 | F9 venue snapshot catalog |
| `test_health.py` | 1 | 0 | 0 | Health endpoint |
| `test_migration_runner.py` | 0 | 14 | 0 | PostgreSQL migration runner |
| `test_rbac_roles.py` | 24 | 0 | 0 | Full RBAC & ownership matrix |
| `test_seed_backfill.py` | 3 | 0 | 0 | Bulk F2 seed backfill (PR `#188`) |
| `test_supabase_isolation.py` | 1 | 0 | 0 | Startup isolation |
| **Total** | **195** | **17** | **0** | `ruff check`: **All checks passed** |

### 4.3 Playwright E2E Verification (`06b6d83`, System Chrome)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Spec File | Passed | Failed | Focus |
| --- | :---: | :---: | --- |
| `tests-e2e/f5-reservations.spec.ts` | 7 | 0 | Booking creation, idempotent retry, conflicts/suggestions, 2h cutoff hotline, email note |
| `tests-e2e/f5-uc-p06.spec.ts` | 2 | 0 | Partner confirm & decline decision flows (`UC-P06`) |
| `tests-e2e/f6-event-inquiries.spec.ts` | 1 | 0 | Full 3-portal F6 inquiry → proposal → accept → confirm → admin cancel approval |
| `tests-e2e/f7-partner-dashboard.spec.ts` | 4 | 0 | F7 dashboard, `UC-P04` reload persistence, conflicts, 360px, admin blocked |
| `tests-e2e/f9-recommendations.spec.ts` | 1 | 0 | F9 ranked results, consent, F5 handoff & F3 fallback |
| **Total** | **15** | **0** | Completed in `1.9m` (`npm run build`: 3/3 portals OK) |

---

## 5. Reproducible Evidence Appendix (`06b6d83`, `2026-12-22`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 5.1 Lint & Full Pytest

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

```text
All checks passed! (ruff_exit=0)
================= 195 passed, 17 skipped in 62.67s (0:01:02) ==================
pytest_exit=0
```

### 5.2 Dedicated `UC-C09` Verification (`TC-C09-01`..`10`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

```text
[PASS] TC-C09-01 | Create a pending table request | http=201 code=DV-E0021F status=Pending confirmation deadline_set=True rem=24->22
[PASS] TC-C09-02 | Require a customer session to submit | no_auth=401 spoof_headers=401 code=AUTH_REQUIRED
[PASS] TC-C09-03 | Prevent a partner from placing a customer request | http=403 code=FORBIDDEN_ROLE
[PASS] TC-C09-04 | Reject a missing phone number | http=422 msg={"detail":[{"type":"string_too_short","loc":["body","customer_phone"],"msg":"String should have at least 6 characters","input":"   ","ctx":{"min_length":6}}]}
[PASS] TC-C09-05 | Reject an invalid phone number | http=422 msg={"detail":[{"type":"string_too_short","loc":["body","customer_phone"],"msg":"String should have at least 6 characters","input":"abc","ctx":{"min_length":6}}]}
[PASS] TC-C09-06 | Preserve idempotency after a lost response | http=200 same_id=True code=DV-E0021F rem=22
[PASS] TC-C09-07 | Offer another slot after a capacity conflict | http=409 code=SLOT_FULL suggestions=['19:30', '20:30']
[PASS] TC-C09-08 | Reject a blocked slot | http=409 code=SLOT_BLOCKED
[PASS] TC-C09-09 | Reject a closed-day reservation | v1_mon=409 (VENUE_CLOSED) v2_mon=201
[PASS] TC-C09-10 | Write the initial status history | http=200 entries=1 to_state=Pending confirmation actor_role=customer created_at=2026-12-22T02:58:49.331193
```

### 5.3 Live Deployed API Probes (`https://dinevina.duckdns.org`, `2026-12-22`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

```text
=== 1. HEALTH + CORS ===
status=200 elapsed=0.41s acao=https://dinevina.duckdns.org body={"status":"ok"}
old_origin_status=200 elapsed=0.32s acao_old=https://dinevina-demo.duckdns.org

=== 2. F3 FILTERS & BUDGET RETEST ===
filters_status=200 elapsed=1.49s total_approved=1992 unique_districts=23 cuisine_opts=39 amenity_opts=11
districts= ['Bình Thạnh', 'Bình Tân', 'Gò Vấp', 'Huyện Bình Chánh', 'Huyện Củ Chi', 'Huyện Hóc Môn', 'Huyện Nhà Bè', 'Phú Nhuận', 'Quận 1', 'Quận 10', 'Quận 11', 'Quận 12', 'Quận 2', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 6', 'Quận 7', 'Quận 8', 'Quận 9', 'Thủ Đức', 'Tân Bình', 'Tân Phú']
v1: min=350000 max=480000 range=350.000đ - 480.000đ
v2: min=299000 max=520000 range=299.000đ - 520.000đ
v3: min=300000 max=650000 range=300.000đ - 650.000đ
price_asc_top5: [('foody-1072634', 10000, 50000), ('foody-1103897', 10000, 90000), ('foody-1091529', 10000, 50000), ('foody-987861', 10000, 30000), ('foody-1136131', 10000, 100000)]
unapproved_q: 200 0
bad_budget: 422 {"detail":"Ngân sách tối thiểu (min_budget) không được lớn hơn ngân sách tối đa (max_budget)."}

=== 3. F5 SPOOFED HEADER REJECTION ===
spoof_x_user: 401 {"detail":{"code":"AUTH_REQUIRED","message":"Signed session token or cookie is required."}}

=== 4. F9 LIVE RECOMMENDATION SMOKE (35s timeout) ===
f9_live: ERROR elapsed=35.04s detail=TimeoutError: The read operation timed out
```

---

## 6. Re-check on 2026-12-26 (`dev` `e477c8f`)

### 6.1 Automated checks

| Check | Result |
| --- | --- |
| `ruff check backend/app backend/tests` | All checks passed |
| `pytest backend/tests`, SQLite, local | 237 passed, 25 skipped, 0 failed |
| `pytest`, PostgreSQL 17, [CI run](https://github.com/DineVina/DineVina/actions/runs/51826788653) | 259 passed, 3 skipped (Supabase credentials), 0 failed |
| Playwright, all specs, same CI run | 86 passed, 1 skipped (live SMTP, opt-in) |

The CI run tested commit `d834765`, whose file tree is identical to `e477c8f`. The PostgreSQL-only tests that section 1 lists as skipped ran and passed there.

### 6.2 Live probes (`https://dinevina.duckdns.org`, 2026-12-26 01:53–01:56 ICT)

Measured from one home connection in Vietnam, so times include the network.

| Probe | Result |
| --- | --- |
| `GET /api/health` with `Origin: https://dinevina.duckdns.org` | `200`, `access-control-allow-origin` matches; first request `7.2s`, next five `1.0–2.3s` |
| `GET /api/venues/filters` | `200`; 1,992 approved venues, 23 districts, 39 cuisines, 11 amenities |
| `GET /api/venues` with `min_budget` above `max_budget` | `422` |
| `GET /api/reservations` with spoofed `X-User-*` headers | `401 AUTH_REQUIRED` |
| `POST /api/recommendations`, 4 guests, 2026-12-31 19:00, Quận 1, Việt, 200K–450K | `200` with 6 venues in 3 of 3 requests: `9.6s`, `9.3s`, `8.8s`. Server-reported latency `8.5s`, `7.8s`, `7.6s`. One of the three used the rule-based fallback (`llm_provider_unavailable`). |

### 6.3 Defect status

| Defect | Status on 2026-12-26 |
| --- | --- |
| `BUG-F9-01` | Open, partly fixed: no timeout any more, still slower than the 5-second target |
| `BUG-F5-01` | Open, low severity (new) |
| `BUG-F3-04` | Fixed |

### 6.4 Changes since `06b6d83` that affect the cases above

- The reservation response window is 60 minutes instead of 30 (PR `#236`). See [f5-table-reservation.md, section 7](f5-table-reservation.md#7-re-check-on-2026-12-26-dev-e477c8f).
- The F6 catalog has 16 cases; `TC-F6-16` (proposal capacity check, `#189`) was added after this run.
- `TC-F9-01` was marked Fail on `2026-12-22` because of the live timeout. The F9 re-run on `2026-12-23` in [f9-recommendations.md](f9-recommendations.md) marks it Pass on local data. Both are correct for what they measured.
