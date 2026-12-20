# PA5 §A — Test Execution, Defect Log & Test Summary

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

## 1. Pinned Release, Environment & Tooling

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Field | Value |
| --- | --- |
| **Repository** | `https://github.com/DineVina/DineVina` |
| **Pinned Branch / Commit** | `dev` @ `65151d3` (`Merge pull request #126 from DineVina/fix/PA4_FrontendBugfixes`) |
| **Execution Date** | `2026-12-20` (ICT) |
| **Local Environment** | Windows, Python `3.13.3`, `pytest 9.1.1`, `ruff`, SQLite (`dinevina_f3.db` reset prior to run) |
| **Deployed Environment** | Customer Portal `https://dinevina.duckdns.org` (GCP VM Nginx `8.231.251.62`) → Backend API `http://15.134.77.76:8080` (AWS EC2 `ap-southeast-2`); Partner `https://dinevina-partner.duckdns.org`; Admin `https://dinevina-admin.duckdns.org` |
| **Automated Regression Command** | `PYTHONPATH=backend python -m ruff check backend/app backend/tests` (`All checks passed!`) and `PYTHONPATH=backend python -m pytest backend/tests -v --tb=short` (`124 passed, 15 skipped, 0 failed in 32.05s`) |
| **Related Test Catalogs** | `f1-account-auth.md`, `f2-venue-onboarding.md`, `f3-venue-discovery.md`, `f4-menu-management.md`, `f5-table-reservation.md`, `f7-availability-partner-dashboard.md`, `f8-promotions.md`, `f9-recommendations.md` |

> **PostgreSQL-only tests skipped on local SQLite (15 total):**
> - `backend/tests/test_migration_runner.py` — 13 tests (require PostgreSQL transactional DDL).
> - `backend/tests/test_f5_reservations.py::test_concurrent_partner_cancellations_queue_one_email` — 1 test (requires PostgreSQL row locking).
> - `backend/tests/test_f7_availability_dashboard.py::test_postgresql_concurrent_revision_and_capacity_safety` — 1 test (requires PostgreSQL row locking).

---

## 2. Test Execution Log (All Designed Cases on `65151d3`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 2.1 F1 — Account Auth, Profiles & Real RBAC (14 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F1-01** | UC-C01 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_register_customer_hashes_password_and_rejects_duplicates_and_invalid` passed (`201`, `scrypt$` hash, normalized email/phone). | — |
| **TC-F1-02** | UC-C01 | 2026-12-20 | **Pass** | Same test verified `422` validation errors and `409 EMAIL_TAKEN`. | — |
| **TC-F1-03** | UC-C02 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_login_with_email_or_phone_lockout_and_portal_isolation` passed (`200` for both email and phone). | — |
| **TC-F1-04** | UC-C02 | 2026-12-20 | **Pass** | Same test verified `401` countdown `4 → 0` and `423 ACCOUNT_LOCKED` on attempt 6. | — |
| **TC-F1-05** | UC-C02 / UC-P01 | 2026-12-20 | **Pass** | Same test verified `403 WRONG_PORTAL` for cross-portal logins. | — |
| **TC-F1-06** | UC-A01 | 2026-12-20 | **Pass** | Same test verified uniform `401 INVALID_CREDENTIALS` on admin portal without account enumeration. | — |
| **TC-F1-07** | UC-P01 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_partner_registration_creates_draft_venue_and_db_membership` passed. | — |
| **TC-F1-08** | UC-C03 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_profile_get_and_update_me_and_cannot_escalate_role` passed (`401` anon, role stays `customer`). | — |
| **TC-F1-09** | UC-C02 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_password_reset_is_single_use_and_revokes_existing_sessions` passed (uniform `200`, no raw reset token leaked). | — |
| **TC-F1-10** | UC-C02 | 2026-12-20 | **Pass** | Same test verified single-use reset token and `401 SESSION_EXPIRED` for old token after `token_version` bump. | — |
| **TC-F1-11** | UC-C02 | 2026-12-20 | **Pass** | Same test verified expired token returns `400 INVALID_RESET_TOKEN`. | — |
| **TC-F1-12** | UC-P01 | 2026-12-20 | **Pass** | `test_f1_auth.py::test_revoking_db_membership_immediately_blocks_partner_access` passed (`403 VENUE_ACCESS_DENIED`). | — |
| **TC-F1-13** | Security | 2026-12-20 | **Pass** | `test_auth_cross_origin.py::test_raw_demo_headers_always_rejected_and_demo_session_post_removed` passed and live probe returned `401 AUTH_REQUIRED`. | — |
| **TC-F1-14** | Security | 2026-12-20 | **Pass** | `test_auth_cross_origin.py::test_signed_session_roundtrip_bearer_cookie_and_logout` and `test_portal_origin_isolation_enforced` passed (`403 FORBIDDEN_PORTAL_ORIGIN`). | — |

### 2.2 F2 — Venue Onboarding & Moderation (11 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F2-01** | UC-P02 | 2026-12-20 | **Pass** | `test_f2_onboarding.py::test_seeded_f2_onboarding_history_preserves_f3_counts` & `test_incomplete_draft_cannot_be_submitted_and_stays_hidden_from_f3` passed (`draft` hidden from F3). | — |
| **TC-F2-02** | UC-P02 | 2026-12-20 | **Pass** | `test_incomplete_draft_cannot_be_submitted_and_stays_hidden_from_f3` passed (`422 INCOMPLETE_VENUE_PROFILE`). | — |
| **TC-F2-03** | UC-P02 | 2026-12-20 | **Pass** | `test_full_onboarding_return_resubmit_approve_and_f3_publication_lifecycle` passed (`pending`, hidden from F3). | — |
| **TC-F2-04** | UC-A01 / UC-A02 | 2026-12-20 | **Pass** | Same lifecycle test verified blank reason `422`, valid return `200`, audit row saved. | — |
| **TC-F2-05** | UC-P02 | 2026-12-20 | **Pass** | Same lifecycle test verified partner revision resubmit returns to `pending`. | — |
| **TC-F2-06** | UC-A02 / UC-C05 | 2026-12-20 | **Pass** | Same lifecycle test verified admin approval publishes venue to F3 (`200`). | — |
| **TC-F2-07** | UC-P02 | 2026-12-20 | **Pass** | `test_validation_rejects_unsafe_urls_and_invalid_price_bounds` passed (`422` for `javascript:`, invalid budget, negative capacity). | — |
| **TC-F2-08** | UC-P02 / UC-A02 | 2026-12-20 | **Pass** | Same lifecycle test verified approved revision stays live until replacement revision is approved. | — |
| **TC-F2-09** | UC-A02 | 2026-12-20 | **Pass** | Same lifecycle test verified stale `expected_revision` returns `409 REVISION_CONFLICT`. | — |
| **TC-F2-10** | RBAC | 2026-12-20 | **Pass** | `test_f2_rbac_ownership_and_portal_origin_isolation` passed (`401`/`403` enforced across all roles and portals). | — |
| **TC-F2-11** | UC-A02 | 2026-12-20 | **Pass** | Same lifecycle test verified `suspended` venue disappears from F3 (`404`). | — |

### 2.3 F3 — Restaurant Discovery & Filtering (14 Cases, Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

*(Baseline execution documented by Võ Mỹ Ngọc in PR #123 `docs/test-cases/f3-venue-discovery.md`; backend & live deployed probes re-executed on `65151d3`.)*

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F3-01** | UC-C04 | 2026-12-20 | **Pass** | Local pytest `test_list_venues_returns_only_approved_venues` passed; live `GET /api/venues/filters` returned `200`, `total_approved_venues=23`. *(Intermittent `502` noted earlier in PR #123.)* | BUG-F3-04 (note) |
| **TC-F3-02** | UC-C04 | 2026-12-20 | **Pass** | `test_keyword_search_matches_venue_name_and_dish_name` passed. | — |
| **TC-F3-03** | UC-C04 | 2026-12-20 | **Pass** | `test_empty_result_when_no_venue_matches_combined_filters` passed. | — |
| **TC-F3-04** | UC-C04 | 2026-12-20 | **Pass** | `test_keyword_search_excludes_unapproved_venues` passed; live `GET /api/venues?q=UNAPPROVED` returned `total=0`. | — |
| **TC-F3-05** | UC-C04 | 2026-12-20 | **Pass** | Live `GET /api/venues?district=Quận 1&cuisine=Món Việt` returned `total=1` (`['v-hcmc-001']`). English-tagged `rest_*` District 1 venues are excluded. | BUG-F3-02 (remark) |
| **TC-F3-06** | UC-C04 | 2026-12-20 | **Pass** | `test_filter_by_min_and_max_budget_overlap` and `test_filter_by_party_size_capacity_boundary` passed. | — |
| **TC-F3-07** | UC-C04 | 2026-12-20 | **Pass** | Verified in PR #123 UI run (query params `min_budget=200000&max_budget=400000`). | — |
| **TC-F3-08** | UC-C04 | 2026-12-20 | **Pass** | Live `GET /api/venues?amenity=Phòng riêng` returned `total=7` (`v-hcmc-001..007`). English-tagged `Private Room` venues (`rest_01_bep_vina_d1`) excluded. | BUG-F3-02 (remark) |
| **TC-F3-09** | UC-C04 | 2026-12-20 | **Fail** | Live `GET /api/venues?sort=price_asc&page_size=5` returned `v2` (`0–0 VND`, displays `299.000đ - 520.000đ`), `v1` (`0–0 VND`, displays `350.000đ - 480.000đ`), and `v3` (`0–0 VND`, displays `300.000đ - 650.000đ`) ahead of `rest_07_pho_xua_cho_lon` (`70,000–190,000 VND`). | **BUG-F3-03** |
| **TC-F3-10** | UC-C04 | 2026-12-20 | **Pass** | `test_sorting_modes` passed (capacity & alphabetical name ordering). | — |
| **TC-F3-11** | UC-C04 | 2026-12-20 | **Pass** | Live `min_budget=500000&max_budget=200000` returned `422`; pytest invalid budget/party/sort checks passed. | — |
| **TC-F3-12** | UC-C04 | 2026-12-20 | **Pass** | `test_pagination_page_size_and_out_of_range_page` passed. | — |
| **TC-F3-13** | UC-C04 | 2026-12-20 | **Fail** | Live `GET /api/venues/filters` returned 15 districts with Vietnamese/English duplicates (`Binh Thanh`/`Bình Thạnh`, `District 1`/`Quận 1`, etc.); `apps/web/src/DiscoveryFilters.tsx` on `65151d3` still uses 8 hardcoded district options instead of loading `/api/venues/filters`. | **BUG-F3-01**, **BUG-F3-02** |
| **TC-F3-14** | UC-C04 | 2026-12-20 | **Pass** | `test_all_and_tat_ca_filter_tokens_treated_as_unfiltered` passed and PR #123 confirmed UI clear-filters flow. | — |

### 2.4 F4 — Menu Management (12 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F4-01** | UC-P03 / UC-C06 | 2026-12-20 | **Pass** | `test_f4_menu_management.py::test_partner_menu_crud_direct_publish_revision_conflict_and_soft_delete` passed (`201`, visible in F3 detail). | — |
| **TC-F4-02** | UC-P03 | 2026-12-20 | **Pass** | `test_partner_menu_validation_bounds_and_zero_price_allowed` passed (`price_vnd=0` accepted). | — |
| **TC-F4-03** | UC-P03 | 2026-12-20 | **Pass** | Same validation test passed (`422` for blank name, negative/float price, invalid category). | — |
| **TC-F4-04** | UC-P03 | 2026-12-20 | **Pass** | CRUD test verified `PUT` increments `revision` and persists changes. | — |
| **TC-F4-05** | UC-P03 / UC-C06 | 2026-12-20 | **Pass** | CRUD test verified availability toggle hides dish from `signature_dishes_preview`. | — |
| **TC-F4-06** | UC-P03 | 2026-12-20 | **Pass** | Verified in PR #126 UI regression (`PartnerMenu.tsx` keeps dish when confirmation cancelled; `DELETE` not sent). | — |
| **TC-F4-07** | UC-P03 / UC-C06 | 2026-12-20 | **Pass** | CRUD test verified soft-delete (`deleted_at != NULL`) removes dish from F3 detail & search. | — |
| **TC-F4-08** | UC-P03 | 2026-12-20 | **Pass** | CRUD test verified stale `expected_revision` returns `409 REVISION_CONFLICT`. | — |
| **TC-F4-09** | RBAC | 2026-12-20 | **Pass** | `test_partner_menu_requires_auth_and_strict_owner_rbac` passed (`403 VENUE_ACCESS_DENIED`). | — |
| **TC-F4-10** | RBAC | 2026-12-20 | **Pass** | Same test verified `401 AUTH_REQUIRED` and `403 FORBIDDEN_ROLE` for customer/admin. | — |
| **TC-F4-11** | UC-C06 | 2026-12-20 | **Pass** | Verified empty menu state renders no fake fallback dishes (`test_venue_detail_menu_categories_and_time_slots_structure` + PR #126). | — |
| **TC-F4-12** | UC-P03 / UC-C06 | 2026-12-20 | **Pass** | `test_unapproved_venue_menu_edits_stay_hidden_from_public_f3` passed (`404` detail, `total=0` search). | — |

### 2.5 F5 — Table Reservation Requests (12 Cases, Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Detailed steps and assertions are recorded in [f5-table-reservation.md](f5-table-reservation.md).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F5-01** | UC-A04 | 2026-12-20 | **Pass** | `test_seeded_f5_demo_reservations_exist` passed. | — |
| **TC-F5-02** | UC-C08 | 2026-12-20 | **Pass** | `test_availability_lookup_and_unapproved_guardrail` passed. | — |
| **TC-F5-03** | UC-C08 | 2026-12-20 | **Pass** | `test_availability_rejects_past_date_and_invalid_party_size` passed. | — |
| **TC-F5-04** | UC-C09 / RBAC | 2026-12-20 | **Pass** | `test_customer_auth_and_role_isolation` + live spoofed-header probe (`401 AUTH_REQUIRED`) passed. | — |
| **TC-F5-05** | UC-C09 | 2026-12-20 | **Pass** | `test_reservation_respects_closed_days` (`v-hcmc-001` `409`, `v-hcmc-002` `201`) passed. | — |
| **TC-F5-06** | UC-C09 | 2026-12-20 | **Pass** | `test_create_reservation_holds_capacity_and_supports_idempotency` passed. | — |
| **TC-F5-07** | UC-C09 | 2026-12-20 | **Pass** | `test_full_slot_rejects_with_409_and_adjacent_suggestions` passed. | — |
| **TC-F5-08** | UC-C10 | 2026-12-20 | **Pass** | `test_customer_track_ownership_isolation` passed. | — |
| **TC-F5-09** | UC-P06 | 2026-12-20 | **Pass** | Partner confirm, decline with mandatory reason, queue filters, and capacity release tests passed. | — |
| **TC-F5-10** | UC-C11 | 2026-12-20 | **Pass** | `test_customer_cancel_2h_cutoff_and_hotline_fallback` passed. | — |
| **TC-F5-11** | UC-P11 | 2026-12-20 | **Pass** | 30m expiry, operational cancel, email retry, and STARTTLS tests passed (PostgreSQL concurrency test skipped). | — |
| **TC-F5-12** | UC-P12 / UC-A04 | 2026-12-20 | **Pass** | `test_partner_checkin_and_30m_no_show_grace_and_admin_support` passed. | — |

### 2.6 F7 — Availability & Partner Dashboard (10 Cases, Regression)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

Detailed steps and assertions are recorded in [f7-availability-partner-dashboard.md](f7-availability-partner-dashboard.md).

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F7-01** | UC-P04 | 2026-12-20 | **Pass** | `test_partner_endpoints_require_authentication` passed. | — |
| **TC-F7-02** | UC-P04 / RBAC | 2026-12-20 | **Pass** | Foreign venue, customer, admin write, and uneditable venue checks passed. | — |
| **TC-F7-03** | UC-P04 | 2026-12-20 | **Pass** | `test_availability_settings_round_trip_and_revision_conflict` passed. | — |
| **TC-F7-04** | UC-P04 | 2026-12-20 | **Pass** | `test_availability_settings_validate_time_and_capacity_bounds` passed. | — |
| **TC-F7-05** | UC-P04 | 2026-12-20 | **Pass** | `test_capacity_reduction_conflict_preserves_settings` passed. | — |
| **TC-F7-06** | UC-P04 | 2026-12-20 | **Pass** | `test_blocked_slot_lifecycle_and_public_availability` passed. | — |
| **TC-F7-07** | UC-P04 | 2026-12-20 | **Pass** | Past range rejection, pending warning, and confirmed conflict checks passed. | — |
| **TC-F7-08** | UC-P04 / F5 Sync | 2026-12-20 | **Pass** | Closed day, VN TZ past slots, and F5 booking/confirm enforcement tests passed. | — |
| **TC-F7-09** | UC-P05 | 2026-12-20 | **Pass** | `test_dashboard_summary_filters_and_admin_access` passed. | — |
| **TC-F7-10** | UC-P05 | 2026-12-20 | **Pass** | Expiration boundary and structured error tests passed (PostgreSQL concurrency test skipped). | — |

### 2.7 F8 — Promotions & Content Moderation (12 Cases)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F8-01** | UC-P10 | 2026-12-20 | **Pass** | `test_f8_promotions.py::test_partner_draft_submit_reject_revise_and_approve_lifecycle` passed (`draft` hidden). | — |
| **TC-F8-02** | UC-P10 | 2026-12-20 | **Pass** | Same lifecycle test verified `submit` transitions to `pending`. | — |
| **TC-F8-03** | UC-A03 | 2026-12-20 | **Pass** | Same lifecycle test verified blank reject reason `422`, valid reason `200 rejected`. | — |
| **TC-F8-04** | UC-P10 / UC-A03 / UC-C07 | 2026-12-20 | **Pass** | Same lifecycle test verified revise → approve publishes Rev #2 publicly. | — |
| **TC-F8-05** | UC-P10 | 2026-12-20 | **Pass** | `test_validation_rejects_invalid_dates_discounts_blank_conditions_and_unsafe_urls` passed (`422`). | — |
| **TC-F8-06** | UC-C07 | 2026-12-20 | **Pass** | `test_validity_window_start_inclusive_end_exclusive_in_vietnam_timezone` passed. | — |
| **TC-F8-07** | UC-P10 / UC-A03 | 2026-12-20 | **Pass** | `test_editing_approved_promotion_keeps_prior_approved_revision_live_until_replacement_approved` passed. | — |
| **TC-F8-08** | UC-A03 | 2026-12-20 | **Pass** | Same approval lifecycle tests verified `409 REVISION_CONFLICT` on stale revision. | — |
| **TC-F8-09** | UC-A03 / UC-P10 | 2026-12-20 | **Pass** | `test_suspend_withdraw_and_unapproved_venue_hide_promotions_from_public` passed. | — |
| **TC-F8-10** | UC-C07 | 2026-12-20 | **Pass** | Same test verified promotions on unapproved venues are excluded from public endpoints. | — |
| **TC-F8-11** | RBAC | 2026-12-20 | **Pass** | `test_f8_rbac_and_portal_origin_isolation` passed (`401`/`403`). | — |
| **TC-F8-12** | RBAC / UC-C04 | 2026-12-20 | **Pass** | Cross-portal `403 FORBIDDEN_PORTAL_ORIGIN` and seeded public promotion filters passed. | — |

### 2.8 F9 — Intelligent Restaurant Recommendations (12 Cases, AI Correctness)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Use Case | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-F9-01** | UC-AI01 | 2026-12-20 | **Fail** | Local pytest (`test_f9_recommendations.py`) passed against clean fixture data, **but** live `POST https://dinevina.duckdns.org/api/recommendations` (`party_size=4`, `19:00`, `Quận 1`, `Việt`, `200K–450K`) returned `v2` (`55.8`, `min_budget_vnd=0, max_budget_vnd=0`) ranked `#1` ahead of `v-hcmc-001` (`55.7`), caused by the 0 VND budget data defect on branch venues (`BUG-F3-03`). | **BUG-F3-03** |
| **TC-F9-02** | UC-AI01 | 2026-12-20 | **Pass** | `test_f9_deterministic_ordering_and_natural_language_parsing` passed. | — |
| **TC-F9-03** | UC-AI01 | 2026-12-20 | **Pass** | Same test verified identical ordering and scores across repeated runs. | — |
| **TC-F9-04** | UC-AI01 | 2026-12-20 | **Pass** | `test_f9_options_only_include_approved_venues` and `test_f9_excludes_unapproved_and_dynamic_pending_venues` passed. | — |
| **TC-F9-05** | UC-AI01 | 2026-12-20 | **Pass** | `test_f9_respects_f7_closed_days_blocked_slots_and_live_capacity` passed. | — |
| **TC-F9-06** | UC-AI01 | 2026-12-20 | **Pass** | Same test verified remaining capacity sync with F5/F7. | — |
| **TC-F9-07** | UC-AI01 (AF-1) | 2026-12-20 | **Pass** | `test_f9_soft_relaxation_and_zero_match_f3_fallback` passed. | — |
| **TC-F9-08** | UC-AI01 (AF-2) | 2026-12-20 | **Pass** | Same test verified `items=[]`, `fallback_reason="no_eligible_venues"`, and `f3_fallback_filters`. | — |
| **TC-F9-09** | UC-AI01 (AF-3) | 2026-12-20 | **Pass** | `test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms` passed (`< 500 ms` rule-based fallback). | — |
| **TC-F9-10** | UC-AI01 (AF-3) | 2026-12-20 | **Pass** | Same test verified ungrounded/hallucinated LLM output rejected by grounding guardrail. | — |
| **TC-F9-11** | UC-AI01 (AF-4/5) | 2026-12-20 | **Pass** | `test_f9_requires_explicit_consent` and `test_f9_rejects_past_date_past_time_and_invalid_party_size` passed (`422`). | — |
| **TC-F9-12** | UC-AI01 | 2026-12-20 | **Pass** | `test_f9_offline_evaluation_30_scenarios` and `test_f9_empty_env_base_url_falls_back_to_default_gemini_url` passed (30/30 scenarios met invariants: 0 unapproved venues, 100% factual grounding, Precision@3 ≥ 0.85, p95 < 2.5 s). | — |

### 2.9 Deployment & Cross-Origin Check (1 Check)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Case ID | Area | Execution Date | Status | Actual Result / Evidence | Linked Bug |
| --- | --- | :---: | :---: | --- | --- |
| **TC-DEPLOY-01** | GCP/AWS CORS | 2026-12-20 | **Fail** | `GET https://dinevina.duckdns.org/api/health` with `Origin: https://dinevina.duckdns.org` returned `200` with **no** `access-control-allow-origin` header; sending `Origin: https://dinevina-demo.duckdns.org` returned `access-control-allow-origin: https://dinevina-demo.duckdns.org`. | **BUG-DEPLOY-01** |

---

## 3. Defect Log (Open & Fixed/Retested Defects)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 3.1 Open Defects

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Defect ID | Defect Title | Defect Description | Function ID | Linked Test Case | Steps to Reproduce | Expected Result | Actual Result | Severity | Reported By | Date Reported | Status | Comment |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **BUG-F3-01** | Filter dropdowns are hardcoded instead of loaded from API | `apps/web/src/DiscoveryFilters.tsx` uses static `<option>` lists rather than calling `GET /api/venues/filters`. PR #126 added `Quận 5` and `Tân Bình`, bringing the list to 8 hardcoded districts, but it still diverges from the API's 15 districts. | UC-C04 | TC-F3-13 | 1. Call `GET /api/venues/filters`.<br>2. Compare returned `districts` (15 values) with `apps/web/src/DiscoveryFilters.tsx`. | Dropdown options dynamically reflect the approved venues returned by `/api/venues/filters`. | UI still hardcodes 8 districts; English-named duplicates returned by the API cannot be selected. | Medium | Võ Mỹ Ngọc (retested by Kiên) | 2026-12-20 | Open | Partially mitigated by PR #126; tracked under issue #59. |
| **BUG-F3-02** | Mixed Vietnamese/English venue metadata duplicates filter options and omits venues | `rest_*` venues store district, cuisine, and amenity tags in English while `v-hcmc-*` venues use Vietnamese. | UC-C04 | TC-F3-05, TC-F3-08, TC-F3-13 | 1. Call `GET /api/venues/filters`.<br>2. Call `GET /api/venues?district=Quận 1&cuisine=Món Việt`.<br>3. Call `GET /api/venues?amenity=Phòng riêng`. | 1. Each district appears once.<br>2–3. All District 1 Vietnamese venues and Private Room venues are returned. | 1. 15 districts with duplicates (`Binh Thanh`/`Bình Thạnh`, `District 1`/`Quận 1`, etc.).<br>2. Only `v-hcmc-001` returned.<br>3. Only `v-hcmc-001..007` returned (`rest_01_bep_vina_d1` missing). | Medium | Võ Mỹ Ngọc (retested by Kiên) | 2026-12-20 | Open | Normalize `backend/app/fixtures/f3_venues_fixture.json` and deployed DB values to canonical Vietnamese labels. |
| **BUG-F3-03** | Branch venues have `0` VND budget, breaking price sort and skewing live F9 ranking | Approved branch venues `v1`, `v2`, `v3` store `min_budget_vnd=0` and `max_budget_vnd=0` while displaying real price ranges (`299.000đ - 520.000đ`, `350.000đ - 480.000đ`, `300.000đ - 650.000đ`). | UC-C04 / UC-AI01 | TC-F3-09, TC-F9-01 | 1. Call `GET https://dinevina.duckdns.org/api/venues?sort=price_asc&page_size=5`.<br>2. Call `POST https://dinevina.duckdns.org/api/recommendations` for `Quận 1`, `Việt`, `200K–450K`, `4` guests, `19:00`. | 1. `rest_07_pho_xua_cho_lon` (`70,000–190,000`) appears before 299K–650K branch venues.<br>2. `v-hcmc-001` ranks `#1` for Vietnamese dining in `Quận 1`. | 1. `v2`, `v1`, `v3` (all `0–0`) appear before `rest_07`.<br>2. `v2` (`55.8`) ranks `#1` ahead of `v-hcmc-001` (`55.7`). | Medium | Võ Mỹ Ngọc (retested by Kiên) | 2026-12-20 | Open | Backfill `min_budget_vnd` / `max_budget_vnd` for `v1`, `v2`, `v3` in the deployed database. |
| **BUG-F3-04** | Intermittent `502 Bad Gateway` observed earlier on deployed API | During initial PR #123 execution, ~35 consecutive requests returned nginx `502 Bad Gateway` for ~1 minute before recovering. | UC-C04 | TC-F3-01 (observation) | 1. Open `https://dinevina.duckdns.org/` and fire rapid requests to `/api/venues`. | Every request returns `200` (or `422` for invalid params). | Not reproduced on `2026-12-20` probes (all requests returned `200`/`401`/`422`); monitor EC2 upstream logs. | High | Võ Mỹ Ngọc | 2026-12-20 | Open – needs monitoring | Check AWS EC2 `15.134.77.76:8080` restarts/memory logs during peak load. |
| **BUG-DEPLOY-01** | Deployed backend CORS allowlist still references `dinevina-demo.duckdns.org` | After migrating the Customer Portal from `dinevina-demo.duckdns.org` to `dinevina.duckdns.org`, the repo/AWS backend still hardcodes `https://dinevina-demo.duckdns.org` in `backend/app/security.py`, `deployment/compose.prod.yaml`, and `packages/shared/src/api/client.ts`. | Deployment / CORS | TC-DEPLOY-01 | 1. Send `GET https://dinevina.duckdns.org/api/health` with header `Origin: https://dinevina.duckdns.org`.<br>2. Compare with `Origin: https://dinevina-demo.duckdns.org`. | Both origins (or canonical `https://dinevina.duckdns.org`) return `access-control-allow-origin`. | `Origin: https://dinevina.duckdns.org` returns **no** `access-control-allow-origin`; old `dinevina-demo.duckdns.org` still returns the header. | High | Nguyễn Trung Kiên | 2026-12-20 | Open | Update `security.py`, `compose.prod.yaml`, `packages/shared/src/api/client.ts`, and `deployment/gcp-frontend/nginx-sites.conf`, then redeploy AWS backend. |

### 3.2 Fixed & Retested Defects (Retained from Testing Cycle)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Defect ID | Defect Title | Description & Fix Commit | Function ID | Linked Test Case | Severity | Status | Retest Evidence (`65151d3`, `2026-12-20`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **BUG-F9-FIX-01** | F9 N+1 availability queries caused elevated latency | Batched F7 availability lookups inside `backend/app/recommendation_service.py` (PR #122, merge commit `db87d26`). | UC-AI01 | TC-F9-09, TC-F9-12 | Medium | **Fixed & Retested** | `test_f9_recommendations.py` — 10/10 passed (`< 500 ms` fallback, 30-scenario eval passed). |
| **BUG-F9-FIX-02** | Empty Gemini base URL env var broke LLM fallback configuration | Fixed empty env fallback handling to default Gemini URL (PR #122, merge commit `db87d26`). | UC-AI01 | TC-F9-12 | Low | **Fixed & Retested** | `test_f9_empty_env_base_url_falls_back_to_default_gemini_url` passed. |
| **BUG-F7-FIX-01** | F5 booking/confirm did not enforce F7 operating hours, capacity, or blocked slots | Unified F5 booking and confirm paths with F7 settings/blocked slots (`INVALID_SLOT`, `SLOT_FULL`, `SLOT_BLOCKED`) (PR #124, merge commit `84bb5e7`). | UC-P04 / UC-C09 | TC-F7-08, TC-F5-05 | High | **Fixed & Retested** | `test_f5_booking_and_confirm_enforce_f7_hours_capacity_and_blocks` and `test_reservation_respects_closed_days` passed. |
| **BUG-F7-FIX-02** | Dashboard search lost input focus and pagination disabled incorrectly | Separated settings/dashboard fetches, added 200ms search debounce, and fixed `page * 8 >= total` pagination in `PartnerF7Panel.tsx` / `PartnerDashboardTab.tsx` (PR #126, merge commit `65151d3`, documented in `docs/frontend-bugfixes.md`). | UC-P05 | TC-F7-09 | Medium | **Fixed & Retested** | Verified in PR #126 code & `test_dashboard_summary_filters_and_admin_access` passed. |
| **BUG-F1-FIX-01** | Spoofed `X-User-*` demo headers accepted and demo session endpoint exposed | Replaced header-based demo auth with signed session tokens, `scrypt` password hashing, DB venue memberships, and removed `POST /api/auth/session` (PR #125, merge commit `35b6efe`). | F1 / RBAC | TC-F1-13, TC-F5-04 | Critical | **Fixed & Retested** | `test_raw_demo_headers_always_rejected_and_demo_session_post_removed` passed; live API returned `401 AUTH_REQUIRED`. |
| **BUG-FE-FIX-01** | Booking modal did not clamp initial party size or reload availability on `INVALID_SLOT` / `PAST_DATETIME` | Updated `apps/web/src/BookingModal.tsx` and removed hardcoded `DV-FB5CC7` filter in `CustomerReservations.tsx` (PR #126, `65151d3`). | UC-C09 / UC-C10 | TC-F5-03, TC-F5-06 | Medium | **Fixed & Retested** | Verified in `docs/frontend-bugfixes.md` and PR #126 commit `99686fb` / `403cc6b`. |
| **BUG-FE-FIX-02** | Meal filters checked only hour prefix `17` and `Sân vườn` missed `ngoài trời` | Extracted `venueFilters.ts` with real opening-hour parsing, synonym mapping, and unique `{key, label}` chips (PR #126, `65151d3`). | UC-C04 | TC-F3-05, TC-F3-14 | Low | **Fixed & Retested** | `test_f3_discovery.py` — 26/26 passed. |
| **BUG-FE-FIX-03** | Horizontal overflow on `851px–900px` and hidden `Lịch của tôi` button at `901px–980px` | Adjusted `.f7-two-column` grid and responsive breakpoints in `packages/shared/src/styles/base.css` (PR #126, `65151d3`). | UI / Responsive | TC-F7-09 | Low | **Fixed & Retested** | Verified in PR #126 (`b5739c2`). |

---

## 4. Test Summary

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 4.1 Per-Feature Summary (8 Tested Features + Deployment Check)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Feature | Use Cases | Designed Cases | Passed | Failed | Not Run | Open Bugs Linked |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **F1 – Account Auth & Real RBAC** | UC-C01..C03, UC-P01, UC-A01 | 14 | 14 | 0 | 0 | 0 (1 fixed: `BUG-F1-FIX-01`) |
| **F2 – Venue Onboarding** | UC-P02, UC-A01, UC-A02 | 11 | 11 | 0 | 0 | 0 |
| **F3 – Restaurant Discovery** *(regression)* | UC-C04, UC-C05 | 14 | 12 | 2 | 0 | 4 (`BUG-F3-01`..`04`) |
| **F4 – Menu Management** | UC-P03, UC-C06 | 12 | 12 | 0 | 0 | 0 |
| **F5 – Table Reservation Requests** *(regression)* | UC-C08..C11, UC-P06, UC-P11, UC-P12, UC-A04 | 12 | 12 | 0 | 0 | 0 (1 fixed: `BUG-FE-FIX-01`) |
| **F7 – Availability & Partner Dashboard** *(regression)* | UC-P04, UC-P05 | 10 | 10 | 0 | 0 | 0 (2 fixed: `BUG-F7-FIX-01`, `02`) |
| **F8 – Promotions & Moderation** | UC-P10, UC-A03, UC-C07 | 12 | 12 | 0 | 0 | 0 |
| **F9 – Intelligent Recommendations** *(AI correctness)* | UC-AI01 | 12 | 11 | 1 | 0 | 1 shared (`BUG-F3-03`), 2 fixed (`BUG-F9-FIX-01`, `02`) |
| **Subtotal — 8 Product Features** | — | **97** | **94** | **3** | **0** | **4 open feature defects** |
| **Deployment / CORS Verification** | GCP/AWS Cutover | 1 | 0 | 1 | 0 | 1 (`BUG-DEPLOY-01`) |
| **Grand Total** | — | **98** | **94** | **4** | **0** | **5 open defects (8 fixed & retested)** |

### 4.2 Automated Backend Regression Totals (`65151d3`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

| Test Module | Passed | Skipped (PostgreSQL-only) | Failed | Focus |
| --- | :---: | :---: | :---: | --- |
| `test_auth_cross_origin.py` | 5 | 0 | 0 | CORS, bearer/cookie sessions, portal isolation |
| `test_f1_auth.py` | 7 | 0 | 0 | F1 real auth, lockout, memberships, reset |
| `test_f2_onboarding.py` | 5 | 0 | 0 | F2 onboarding & moderation lifecycle |
| `test_f3_discovery.py` | 26 | 0 | 0 | **F3 regression** |
| `test_f4_menu_management.py` | 4 | 0 | 0 | F4 menu CRUD, revision conflict, soft-delete |
| `test_f5_reservations.py` | 19 | 1 | 0 | **F5 regression** & cancellation email queue |
| `test_f7_availability_dashboard.py` | 15 | 1 | 0 | **F7 regression** & F5 sync |
| `test_f8_promotions.py` | 7 | 0 | 0 | F8 validity window & moderation |
| `test_f9_recommendations.py` | 10 | 0 | 0 | **F9 AI correctness & 30-scenario eval** |
| `test_health.py` | 1 | 0 | 0 | Health endpoint |
| `test_migration_runner.py` | 0 | 13 | 0 | PostgreSQL migration runner |
| `test_rbac_roles.py` | 24 | 0 | 0 | Full RBAC & ownership matrix |
| `test_supabase_isolation.py` | 1 | 0 | 0 | Startup isolation |
| **Total** | **124** | **15** | **0** | `ruff check`: **All checks passed** |

### 4.3 F3 / F5 / F7 Regression & F9 Correctness Conclusion

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

- **F3 / F5 / F7 Regression:** All **60** runnable backend regression tests across F3 (`26`), F5 (`19`), and F7 (`15`) **passed** on `65151d3`. Open F3 items (`BUG-F3-01`..`04`) are UI dropdown hardcoding, mixed VI/EN fixture metadata, and deployed 0 VND branch-venue data.
- **F9 AI Correctness:** All **10/10** automated correctness tests passed, including deterministic ordering, closed-day/blocked-slot/capacity enforcement, LLM timeout/hallucination fallback (`< 500 ms`), and the 30-scenario offline evaluation dataset. Live smoke testing exposed a data-quality spillover from `BUG-F3-03` (`v2` having `0 VND` budget ranked `#1` ahead of `v-hcmc-001`), so `TC-F9-01` is marked **Fail** and linked to `BUG-F3-03` until deployed budget fields are backfilled.

---

## 5. Reproducible Evidence Appendix

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

### 5.1 Local Lint & Pytest (`65151d3`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

```text
Python 3.13.3
All checks passed!
ruff_exit=0
platform win32 -- Python 3.13.3, pytest-9.1.1, pluggy-1.6.0
collecting ... collected 139 items
...
====================== 124 passed, 15 skipped in 32.05s =======================
```

### 5.2 Live Deployed API Probes (`https://dinevina.duckdns.org`, `2026-12-20`)

_Performed by: Nguyễn Trung Kiên · Reviewed by: Võ Mỹ Ngọc · Edited by: Nguyễn Trung Kiên_

```text
=== 1. HEALTH + CORS ===
status=200 acao=None body={'status': 'ok'}
old_origin_status=200 acao_old='https://dinevina-demo.duckdns.org'

=== 2. F3 FILTERS & BUGS ===
filters_status=200 total_approved=23 districts=['Binh Thanh', 'Bình Thạnh', 'District 1', 'District 3', 'District 5', 'District 7', 'Phu Nhuan', 'Phú Nhuận', 'Quận 1', 'Quận 3', 'Quận 5', 'Quận 7', 'Tan Binh', 'Thu Duc', 'Thủ Đức']
price_asc_top5: [('v2', 'Nướng Than Hoa Sakura - Chi Nhánh Mẫu 02', 0, 0, '299.000đ - 520.000đ'), ('v1', 'Nhà Hàng Lẩu Hoàng Gia - Chi Nhánh Mẫu 01', 0, 0, '350.000đ - 480.000đ'), ('v3', 'Cung Đình Dimsum - Mỹ Vị Phương Đông', 0, 0, '300.000đ - 650.000đ'), ('rest_07_pho_xua_cho_lon', 'Phở & Dimsum Chợ Lớn', 70000, 190000, '70,000 - 190,000 VND'), ('rest_12_saigon_street_d1', 'Quán Ngon Phố Cổ', 80000, 210000, '80,000 - 210,000 VND')]
q1_mon_viet: 1 ['v-hcmc-001']
phong_rieng: 7 ['v-hcmc-005', 'v-hcmc-004', 'v-hcmc-001', 'v-hcmc-006', 'v-hcmc-002', 'v-hcmc-007', 'v-hcmc-003']

=== 3. F3 UNAPPROVED & INVALID ===
unapproved_q: 200 0
bad_budget: 422 {"detail":"Ngân sách tối thiểu (min_budget) không được lớn hơn ngân sách tối đa (max_budget)."}

=== 4. F5 SPOOFED X-USER HEADER REJECTION ===
spoof_x_user: 401 {"detail":{"code":"AUTH_REQUIRED","message":"Signed session token or cookie is required."}}

=== 5. F9 LIVE RECOMMENDATION SMOKE ===
f9_live: 200 mode= rule_based_fallback fallback= True items= [('v2', 55.8), ('v-hcmc-001', 55.7), ('rest_08_sakura_izakaya_d1', 55.7)]
```
