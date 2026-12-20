# Customer application language specification

**Status:** Implemented and verified locally (SQLite, PostgreSQL, Vite build, and Playwright E2E). See [ADR 0006](../../../docs/adr/0006-bilingual-customer-i18n-and-f3-filter-taxonomy.md).  
**Scope:** All customer-facing screens and flows in `apps/web`, including F3 discovery and detail, F5 booking and F9 recommendations. Partner and admin portals are outside this change.  
**Related:** [F3 specification](spec.md), [implementation plan](plan.md), [tasks](tasks.md), issues #82 and #59.

## User goal

A customer can switch between Vietnamese and English throughout the customer application. Interface text and recognized common terms, including administrative divisions and amenities, are presented in the selected language. Restaurant names and dish names are shown exactly as entered by the partner in both languages; the application does not translate or alter them.

## Acceptance criteria

1. A clearly labeled, keyboard-operable language control is available throughout customer journeys. Switching language updates interface labels, navigation, buttons, validation, loading, empty and error states, and common terms without requiring sign-in or losing the current journey, form inputs or selected filters.
2. Vietnamese is the default when no preference has been saved. A customer's explicit choice persists across reloads in the same browser; if browser storage is unavailable, switching still works for the current session. The document language reflects the selected language.
3. Recognized common terms are localized, including `Quận 1` / `District 1`, administrative division labels such as district and ward, and `Phòng riêng` / `Private Room`. Place names remain intact: for example, `Phường Bến Nghé` becomes `Ben Nghe Ward`, not a translated place name. Only explicitly supported mappings or labels are translated; unknown source values remain visible unchanged.
4. Restaurant and dish names, including names containing ordinary words, are never translated or normalized for display. Other partner-authored free text is shown as supplied unless an explicit translation is available; it must not be silently machine-translated.
5. Equivalent mapped filter values appear as a single localized choice and match all approved venues with either stored alias. Switching languages retains the meaning of the selection and its results. Existing clients and raw-value filter requests remain supported. Unknown values remain selectable and are not guessed to be equivalent. The detailed F3 scenarios are in [spec.md](spec.md).
6. When a translation is missing, show the original available text rather than an empty string, translation key or fabricated translation. A missing translation must not block search, booking or recommendations.
7. Verify customer navigation, discovery, restaurant details, menus, booking and reservation management, and recommendations in both languages, including validation, errors and empty states. Confirm the language toggle does not change restaurant or dish names and does not expose unapproved venues.

## Boundaries and implementation notes

Use curated translations and explicit semantic mappings for common terms; do not perform unrestricted translation of arbitrary partner-provided content. The mapping must distinguish a common administrative label from a place name and must not merge unrelated values. This is a customer-facing requirement, not a mandate to rewrite stored venue names, dish names or historical test reports. The exact library and backward-compatible API representation remain implementation decisions.
