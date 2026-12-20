# ADR 0006: Customer bilingual i18n and canonical F3 filter taxonomy

Status: Accepted  
Date: 2026-12-20  
Related: `src/specs/002-f3-venue-discovery/customer-language.md`, `src/specs/002-f3-venue-discovery/spec.md`, issues #59, #82.

## Context

The customer portal (`apps/web`) was Vietnamese-only with hardcoded filter dropdowns (6 districts, ignoring `GET /api/venues/filters`), while fixture data in `backend/app/fixtures/f3_venues_fixture.json` mixed Vietnamese (`v-hcmc-*`: `Quận 1`, `Phòng riêng`, `Ẩm thực Việt`) and English (`rest_*`: `District 1`, `Private Room`, `Vietnamese, Traditional`). Filtering by `Quận 1` or `Phòng riêng` therefore missed matching English-stored approved venues (`BUG-F3-02`), and `GET /api/venues/filters` exposed duplicate options (`BUG-F3-01`).

We needed:

1. Vietnamese (`vi`, default) and English (`en`) across all customer journeys in `apps/web` without translating partner-authored restaurant names, dish names, or arbitrary free text.
2. Backward-compatible semantic equivalence for explicitly mapped district, cuisine, and amenity filter values, preserving unknown values unchanged and enforcing approved-only isolation.
3. Zero regressions for `apps/partner`, `apps/admin`, F5 booking, and F9 recommendations.
4. Compliance with DineVina's `<= 20 KB` per-file frontend standard and minimal dependency footprint.

## Decision

### 1. Backend canonical filter taxonomy (`backend/app/filter_taxonomy.py`)

- Introduced an explicit, curated exact-match registry (`DISTRICT_TERMS`, `CUISINE_TERMS`, `AMENITY_TERMS`) using Unicode NFC normalization and casefolding — **no substring matching** (so `Quận 1` / `Q1` never matches `Quận 10`).
- Distinct concepts are deliberately kept separate (`Wi-Fi` vs `Wi-Fi miễn phí`, `Gần sông` vs `Bàn ngoài trời`, `Traditional`/`Street Food` vs `Vietnamese`).
- Compound cuisine strings (e.g., `BBQ, Hotpot, Vietnamese`, `Lẩu & Nướng`) are resolved into atomic canonical keys after checking exact whole-string aliases (such as `Dimsum & Hoa`).
- Unknown values pass through with their normalized key and original text as both `label_vi` and `label_en`, remaining selectable via `/api/venues` and isolated to `status == 'approved'` records.
- Reused `district_canonical_term` and facet builders in `backend/app/recommendation_service.py` to fix word-boundary district matching and multi-cuisine label corruption in `get_recommendation_options`.

### 2. Backward-compatible Filter Metadata API contract

- Extended `FilterOptionsOut` and `RecommendationOptionsOut` with structured optional arrays:
  - `district_options: list[FilterOptionItemOut]`
  - `cuisine_options: list[FilterOptionItemOut]`
  - `amenity_options: list[FilterOptionItemOut]`
  where each item contains `{ value, label_vi, label_en, aliases }`.
- Retained legacy `districts`, `cuisines`, and `amenities` string arrays (now deduplicated to canonical Vietnamese labels) so existing API consumers and tests continue to work without breaking changes.
- `GET /api/venues` continues accepting Vietnamese raw values, English raw values, and canonical keys identically, and echoes clean input values in `filters_applied`.
- No bulk data rewrite or destructive migration was performed; stored venue names, dish names, and historical records remain untouched.

### 3. Zero-dependency typed React Context i18n (`packages/shared/src/i18n` & `apps/web/src/i18n`)

- Added `I18nProvider`, `useLocale`, `useOptionalLocale`, `LanguageSwitcher`, and explicit domain localizers (`localizeDistrict`, `localizeAdminSegment`, `localizeAddress`, `localizeCuisine`, `localizeAmenity`, `localizeOccasion`, `localizeVenueTag`, `localizePriceRange`, `formatCurrencyVnd`) in `@dinevina/shared`.
- Split customer translation dictionaries under `apps/web/src/i18n/` (`discovery.ts`, `detail.ts`, `booking.ts`, `recommender.ts`, `auth.ts`, `index.ts`) so every file stays well below the 20 KB limit and TypeScript enforces key parity.
- Missing-translation fallback resolves `en -> vi -> fallback -> ""` (never blank keys or dotted identifiers).
- Persistence uses `localStorage` (`dinevina.locale`) wrapped in `try/catch`; when browser storage is blocked, switching continues working in memory for the current session.
- `document.documentElement.lang` and `document.title` track the active locale.
- `LanguageSwitcher` is rendered in `SiteHeader`, `AuthSplitLayout`, and `ReservationDialog` (modals) so customers can toggle via mouse or keyboard mid-journey without losing React state, form inputs, or selected filters.
- `apps/partner` and `apps/admin` remain outside `<I18nProvider>` and default transparently to Vietnamese with no behavioral change.

## Alternatives Considered

- **`react-i18next` + `i18next` (MIT):** Evaluated `react-i18next` v18.0.4 (published 2026-12-19, requiring `i18next >= 27.0.1`). Both were published fewer than 7 days before implementation, would add runtime dependencies and `package-lock.json` churn, and still require splitting dictionaries to respect the 20 KB rule. Deferred unless DineVina expands beyond two locales or needs full ICU pluralization/CLDR rules.
- **Rewriting fixture/database values to Vietnamese only:** Rejected because it violates the non-destructive requirement, loses partner-entered English tags, and fails to protect against future mixed-language submissions from F2 onboarding.
- **Unrestricted machine translation of venue/dish fields:** Rejected because it violates product requirements prohibiting automatic translation of restaurant names, dish names, and free text.

## Consequences

- **Positive:**
  - Fixes `BUG-F3-01` (API-driven, deduplicated filter facets) and `BUG-F3-02` (bilingual equivalence for district, cuisine, and amenity filters) without mutating stored venue data.
  - All customer flows in `apps/web` support VI/EN seamlessly with keyboard accessibility and zero added runtime dependencies.
  - `App.tsx` and `BookingModal.tsx` shrank below 350 lines via `useDiscoveryState.ts` and `discoveryConstants.ts`.
  - Existing partner/admin portals and F5/F9 integrations remain compatible.
- **Limits / Trade-offs:**
  - Partner-authored free text (`description`, `tagline`, `conditions`, `special_requests`) and backend-generated F9 `explanation`/`notice`/`factual_badges` remain in their source language when switched to English.
  - `BUG-F3-03` (0 VND branch venue budgets in deployed data) and `BUG-F3-04` (intermittent 502 on deployed nginx upstream) remain separate open items outside this ADR.
