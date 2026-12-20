# Feature Specification: Functional Group F3 — Restaurant Discovery and Venue Details

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch**: `002-f3-venue-discovery`  
**Sprint / Milestone**: PA3 (Sprint 3 — Build B2)  
**Status**: Backend Verified (SQLite & PostgreSQL); Bilingual UI, API-Driven Filters & F3 E2E Verified; `PERF-01` Load Benchmark Pending  
**Author**: Nguyễn Trung Kiên (`ntkien2418@clc.fitus.edu.vn`)  
**Scope**: End-to-End Implementation of Functional Group F3 ([PA3 Vision §5.3](https://huggingface.co/datasets/DineVina/DineVina-artifacts/blob/main/docs/PAs/PA3/fin/PA3-Group08/Vision.md))  
**Functional Requirements Realized**: `FR-3.1` – `FR-3.5`, `PERF-01`, `PERF-04`  
**Use Cases Covered**: `UC-C04`, `UC-C05`  
**Related Issues**: `#53`, `#59`, `#82`, `#98`  

---

## 1. Overview & Problem Context

Per Section 5.3 of the DineVina Vision Document, customers need to search restaurants and dishes in Ho Chi Minh City, filter venues by district, cuisine, budget per person, party size (seating capacity), and amenities, and inspect a comprehensive venue detail page with categorized menus and operating conditions. Public browsing must work without requiring user sign-in or device geolocation permissions, and must strictly expose only administrator-approved (`status = 'approved'`) venues.

---

## 2. User Scenarios & Acceptance Criteria

### User Story 1 — Browse & Search Approved Venues by Keyword (Priority: P1)
As a customer browsing DineVina without signing in, I want to view approved restaurants in Ho Chi Minh City and search by keyword (restaurant name, dish name, cuisine, or district) so that I can quickly find relevant dining options.

**Independent Test**: `GET /api/venues` and `GET /api/venues?q=<keyword>`

**Acceptance Scenarios**:
1. **Given** a database seeded with 20 approved venues and 6 unapproved venues (`pending`, `returned`, `rejected`; originally 8+3 in PA3 B2, expanded in `f3_venues_fixture.json`), **When** a customer requests `GET /api/venues`, **Then** the API returns HTTP `200 OK` containing only the 20 approved venues, each marked with `status: "approved"` and `is_sample: true`.
2. **Given** approved venues with dishes in the database, **When** a customer searches `GET /api/venues?q=Phở` or `GET /api/venues?q=Sashimi`, **Then** the API returns only approved venues whose name, cuisine, description, or menu dishes match the keyword case-insensitively.
3. **Given** a keyword that matches no approved venue (`GET /api/venues?q=xyznonexistent`), **When** the request is executed, **Then** the API returns HTTP `200 OK` with `total: 0` and an empty `items: []` array so the UI can render a clean empty state.

---

### User Story 2 — Multi-Attribute Filtering & Sorting (Priority: P1)
As a customer with specific dining constraints, I want to filter restaurants by district, cuisine, maximum/minimum budget per person, party size (capacity), and required amenities, and sort the results, so that I can narrow down a shortlist that fits my occasion.

**Independent Test**: `GET /api/venues?district=...&cuisine=...&max_budget=...&party_size=...&amenity=...&sort=...` and `GET /api/venues/filters`

**Acceptance Scenarios**:
1. **Given** approved venues across Ho Chi Minh City districts, **When** a customer filters by `district=Quận 1` and `cuisine=Ẩm thực Việt`, **Then** only approved venues matching both criteria are returned.
2. **Given** a customer with a budget limit of `350000` VND/person (`max_budget=350000`) and a group of `40` guests (`party_size=40`), **When** the query is submitted, **Then** only approved venues with `min_budget_vnd <= 350000` and `max_capacity >= 40` are returned.
3. **Given** a customer requiring private rooms, **When** the filter is applied, **Then** only approved venues with a recognized equivalent amenity (such as `Phòng riêng` or `Private Room`) are returned.
4. **Given** invalid numeric filter parameters (e.g., `party_size=0`, `min_budget=-50000`, or `min_budget > max_budget`), **When** the request is sent, **Then** the API returns HTTP `422 Unprocessable Entity` with a clear validation error message.
5. **Given** the frontend initialization flow, **When** the UI requests `GET /api/venues/filters`, **Then** available districts, cuisines, amenities, budget bounds, and maximum capacity are derived strictly from approved venues, and recognized equivalent values appear as one selectable option in the current language.
6. **Given** approved venues stored with `Quận 1` and `District 1`, **When** the customer selects the corresponding district in either language, **Then** both venues match and the filter displays one option, `Quận 1` in Vietnamese or `District 1` in English. The same rule applies to explicitly mapped equivalent cuisine and amenity values, including `Phòng riêng` and `Private Room`.
7. **Given** a selected filter and search results, **When** the customer switches between Vietnamese and English, **Then** the selected meaning and matching results remain unchanged; restaurant and dish names remain as entered.

**Matching boundary:** Merge only explicitly recognized equivalents; preserve unknown values and make them selectable without guessing their translation or equivalence. Language selection must not weaken the approved-only rule. Existing API clients using stored Vietnamese or English values must continue to work. Implemented via `backend/app/filter_taxonomy.py` and documented in [ADR 0006](../../../docs/adr/0006-bilingual-customer-i18n-and-f3-filter-taxonomy.md).

---

### User Story 3 — Inspect Complete Venue Details & Categorized Menu (Priority: P1)
As a customer who selected a venue card from the discovery list, I want to open its detail page to inspect its full description, address, opening hours, price range, seating capacity, amenities, cancellation policy, available booking slots, and categorized dish menu with VND prices.

**Independent Test**: `GET /api/venues/{venue_id}` (supports both venue ID and URL slug)

**Acceptance Scenarios**:
1. **Given** an approved venue ID `v-hcmc-001` (or slug `nha-hang-viet-xua-quan-1`), **When** the client requests `GET /api/venues/v-hcmc-001`, **Then** the API returns HTTP `200 OK` with full venue metadata, `menu_categories` grouped by course, flat `dishes` list, `available_slots`, and sample data attribution.
2. **Given** an unapproved venue ID `v-unapproved-001` (`status = 'pending'`) or a non-existent ID `v-999`, **When** a client requests `GET /api/venues/v-unapproved-001`, **Then** the API returns HTTP `404 Not Found` and never exposes unapproved venue data.

---

## 3. Non-Functional & Data Contract Invariants
* **Public Access**: No authentication token or geolocation permission is required for any F3 endpoint.
* **Approved-Only Guardrail**: Enforced at the SQLAlchemy query layer (`VenueModel.status == "approved"`).
* **Sample Data Labeling**: Every fixture venue includes `is_sample: true` and `sample_label` (`"Sample Data — PA3 Validated Fixture"`).
* **Customer language**: The bilingual requirements for the whole customer application are specified in [Customer language specification](customer-language.md). Restaurant and dish names are never translated automatically.
* **Performance (`PERF-01`, `PERF-04`)**: List APIs default to 20 and cap at 50 items per page (verified). Vision targets $p95 \le 300\text{ ms}$ at 50 req/s against 1,000 labeled fixture venues for 5 minutes (**unverified**: no load test recorded yet).

---

## 4. Verification Evidence & Known Limits (Reconciled 2026-12-18, #98)

| Criterion / Area | Evidence | Status & Known Limits |
| :--- | :--- | :--- |
| `FR-3.1`–`FR-3.5` Backend API (`UC-C04`, `UC-C05`) | `backend/app/main.py` (`/api/venues`, `/api/venues/filters`, `/api/venues/{venue_id}` + `/api/v1/restaurants/*` aliases); `backend/tests/test_f3_discovery.py` | **Verified (SQLite & PostgreSQL 17):** 24/24 local integration tests pass on both SQLite and `postgres:17-alpine`; 2 Supabase rollout tests skipped without `.env`. |
| `FR-3.2`, `FR-3.5` Frontend Discovery UI | `apps/web/src/App.tsx`, `apps/web/src/useDiscoveryState.ts`, `apps/web/src/DiscoveryFilters.tsx`, `apps/web/src/HeroSection.tsx`, `apps/web/src/VenueDetailModal.tsx` | **Verified (`#59`, `#82`):** Filter dropdowns now load deduplicated facets from `GET /api/venues/filters`; silent no-op `serviceType` dropdown removed; `offer` matches real `active_promotions`. |
| Bilingual UI and equivalent filter values | `backend/app/filter_taxonomy.py`, `packages/shared/src/i18n/`, `apps/web/src/i18n/`; `backend/tests/test_f3_bilingual_filters.py`; `tests-e2e/f3-bilingual-discovery.spec.ts` | **Verified (SQLite, PostgreSQL & Chromium E2E):** 59/59 F3+F9 tests pass on SQLite & PostgreSQL; 4/4 bilingual E2E tests pass. Historical report `docs/test-cases/f3-venue-discovery.md` kept intact. |
| `PERF-01` Load Benchmark | — | **Unverified:** No 5-minute / 50 req/s / 1,000-venue load test has been executed. |
| UI / Playwright E2E for F3 | `tests-e2e/f3-bilingual-discovery.spec.ts` | **Verified (local Chromium):** Covers VI/EN switching, keyboard operation, persistence, blocked-storage fallback, unknown facet fallback, unchanged venue/dish names, equivalent filters, sorting, and error/empty/validation states. |
