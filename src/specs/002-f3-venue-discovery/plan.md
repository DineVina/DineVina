# Implementation Plan: Functional Group F3 — Restaurant Discovery and Venue Details

**Performed by:** Nguyễn Trung Kiên | **Reviewed by:** Trương Khánh Duy | **Edited by:** Nguyễn Trung Kiên

**Feature Branch**: `002-f3-venue-discovery`  
**Created**: 2026-11-12  
**Status**: Backend Verified (SQLite & PostgreSQL 17); Frontend Filter Alignment (#59) & Load/E2E Pending  
**Specification Reference**: `src/specs/002-f3-venue-discovery/spec.md`  

---

## 1. Technical Context & Stack Architecture

* **Backend Framework**: FastAPI (`0.143.0`) on Python 3.12+ / 3.13+
* **Database & ORM**: PostgreSQL 17 (`postgres:17-alpine` in `compose.yaml`) accessed via SQLAlchemy 2.0 ORM (`sqlalchemy==2.0.44`, `psycopg2-binary==2.9.11`). Supports `DATABASE_URL` environment variable injection with automatic fallback to local SQLite (`sqlite:///./dinevina_f3.db`) for zero-daemon local/CI test runs.
* **Schema & Validation**: Pydantic v2 strict response envelopes and query parameter validators.
* **Fixture Pipeline**: Validated JSON fixture (`backend/app/fixtures/f3_venues_fixture.json`) coordinated with Lương Thiện Nhân's F3 data contract, automatically seeded idempotently on service startup.
* **Frontend Consumer**: React 18 + TypeScript + Vite (`frontend/src/`) developed by Hoàng Cao Phong.

---

## 2. Layered Backend Architecture

```mermaid
flowchart LR
    UI["React Frontend (Phong)\nSearch, Filter & Detail Views"] -->|"GET /api/venues\nGET /api/venues/filters\nGET /api/venues/{id}"| API["FastAPI Router\n(backend/app/main.py)"]
    API -->|"Pydantic v2 Validation"| Service["Discovery Query Layer\n(Approved-Only Guardrail)"]
    Service -->|"SQLAlchemy 2.0 ORM"| DB[("PostgreSQL Database\nvenues & dishes tables")]
    Seed["Validated F3 Fixture (Nhân & Kiên)\nf3_venues_fixture.json"] -->|"Idempotent Startup Seed"| DB
```

### Module Breakdown
1. `backend/app/database.py`: Configures SQLAlchemy `engine`, `SessionLocal`, `Base`, and `get_db` FastAPI dependency. Handles PostgreSQL connection pooling and SQLite test compatibility.
2. `backend/app/models.py`: Defines relational tables:
   * `venues`: `id`, `name`, `slug`, `tagline`, `description`, `address`, `district`, `city`, `cuisine`, `price_range`, `min_budget_vnd`, `max_budget_vnd`, `max_capacity`, `rating`, `review_count`, `cover_image`, `gallery_images`, `amenities`, `opening_hours`, `contact_phone`, `cancellation_policy`, `available_slots`, `status`, `is_sample`, `sample_label`.
   * `dishes`: `id`, `venue_id` (FK), `category_name`, `name`, `description`, `price_vnd`, `image_url`, `dietary_tags`, `is_signature`, `is_available`.
3. `backend/app/schemas.py`: Defines Pydantic v2 models (`DishOut`, `MenuCategoryOut`, `VenueSummaryOut`, `VenueDetailOut`, `FilterOptionsOut`, `VenueListResponse`).
4. `backend/app/fixtures/f3_venues_fixture.json` & `backend/app/seed.py`: Idempotently loads 20 approved HCMC venues (`v-hcmc-*` + `rest_01..12`) and 6 unapproved moderation venues (`pending`, `returned`, `rejected`) with categorized dishes into the database (expanded from the initial 8+3 PA3 B2 set).
5. `backend/app/main.py`: Implements F3 REST endpoints (`/api/health`, `/api/venues`, `/api/venues/filters`, `/api/venues/{venue_id}`, plus `/api/v1/restaurants/search` and `/api/v1/restaurants/{venue_id}` aliases) with CORS and structured error handling.
6. `backend/tests/test_f3_discovery.py`: Automated `pytest` suite (24 local integration tests + 2 optional Supabase rollout tests) verifying positive, negative, boundary, and moderation invariants. Note: `backend/app/supabase_sync.py` is kept isolated on startup (`test_supabase_isolation.py`).

---

## 3. REST API Contract Summary

| Method | Path | Description | Success Code | Error Codes |
|:---:|:---|:---|:---:|:---:|
| `GET` | `/api/health` | Service & database connectivity health check with approved venue count | `200 OK` | `503` |
| `GET` | `/api/venues` | Search, filter, sort, and paginate approved venues (`q`, `district`, `cuisine`, `min_budget`, `max_budget`, `party_size`, `amenity`, `sort`, `page`, `page_size`) | `200 OK` | `422` |
| `GET` | `/api/venues/filters` | Retrieve available filter facets (`districts`, `cuisines`, `amenities`, budget & capacity bounds) from approved venues | `200 OK` | — |
| `GET` | `/api/venues/{venue_id}` | Retrieve full details, operating hours, amenities, slots, and categorized menu for a single approved venue (by ID or slug) | `200 OK` | `404` |

## 4. Bilingual customer experience and filter alignment

Implemented per [customer language specification](customer-language.md) and [ADR 0006](../../../docs/adr/0006-bilingual-customer-i18n-and-f3-filter-taxonomy.md):

- Shared zero-dependency i18n context (`I18nProvider`, `useLocale`, `LanguageSwitcher`) and explicit common-term/administrative-division localizers live in `packages/shared/src/i18n/`. Domain-split message catalogs live in `apps/web/src/i18n/`. Restaurant and dish names and partner free text remain verbatim.
- `backend/app/filter_taxonomy.py` defines explicit exact-match equivalences for districts, cuisines, and amenities (no substring collisions; unknown values preserved verbatim). `FilterOptionsOut` and `RecommendationOptionsOut` add `district_options`, `cuisine_options`, and `amenity_options` while keeping deduplicated legacy `districts`, `cuisines`, and `amenities` arrays for backward compatibility.
- `backend/app/recommendation_service.py` reuses `filter_taxonomy` for exact district resolution and `get_recommendation_options` facet aggregation. `apps/web/src/recommenderFallback.ts` maps F9 fallback values onto canonical F3 filter values.
- Verified with `pytest` on both SQLite and PostgreSQL (`test_f3_discovery.py`, `test_f3_bilingual_filters.py`, `test_f9_recommendations.py`), `ruff`, TypeScript typecheck/build across all portals, and Playwright E2E (`f3-bilingual-discovery.spec.ts`, `f5-reservations.spec.ts`, `f9-recommendations.spec.ts`). No venue rows or historical test reports were rewritten.
