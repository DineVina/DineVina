# PA5 Weekly Report — Week 8–9

**Performed by:** Nguyễn Trung Kiên (`24127068`, Backend Engineer)  
**Reviewed by:** Võ Mỹ Ngọc & Hoàng Cao Phong  
**Edited by:** Nguyễn Trung Kiên  
**Period:** PA5 Sprint (Week 8–9, ending `2026-12-22`, ICT)  
**Baseline:** `DineVina/DineVina` branch `dev` @ `06b6d83`

---

## 1. Summary of Completed Work

**Performed by:** Nguyễn Trung Kiên · **Reviewed by:** Võ Mỹ Ngọc · **Edited by:** Nguyễn Trung Kiên

- **F1 Backend & Domain Cutover (`#103`):** Supported real authentication integration (`PR #125`, `PR #143`, `PR #158`, `PR #169`, `PR #180`, `PR #198`) and completed the GCP Nginx + Let's Encrypt cutover of the Customer Portal to `https://dinevina.duckdns.org` with a `301` redirect from `dinevina-demo.duckdns.org` and intact Partner/Admin subdomains.
- **F2 Venue Onboarding (`#104`):** Delivered and verified backend onboarding lifecycle, moderation audit history, and approved-only F3/F9 visibility (`PR #120`, `PR #134`, `PR #166`, `PR #181`, `PR #188`).
- **F6 Event Inquiries, Proposals & Confirmation (`#106`):** Verified full end-to-end persistence across Customer, Partner, and Admin portals, including PostgreSQL `event_activities` FK fix (`PR #147`), decoupled F7 `event_queue` pagination (`PR #154`), partner self-approval cancellation guard (`PR #157`), and 3-portal UI polish (`PR #196`).
- **Feature Reviews (`#105` F4, `#108` F9):** Verified F4 menu CRUD/RBAC/soft-delete (`PR #116`) and reviewed F9 verification artifacts (`PR #168`), confirming live resolution of the `v1–v3` zero-budget defect while flagging a new live latency issue (`BUG-F9-01`, `POST /api/recommendations` timing out after `35.04s` over the `1,992`-venue live catalog).
- **PA5 Testing & Alignment (`#85`, `#109`):** Executed all **10 `UC-C09` test cases** (`TC-C09-01`..`10`) aligned with the team's `DineVina PA5 - Test Cases.xlsx` and `DineVina PA5 - Test Report.xlsx` workbooks, consolidated the final PA5 §A report across **9 product features (`119` total checks: `118 Pass, 1 Fail`)**, and retested previously open F3/CORS defects on live `https://dinevina.duckdns.org`.

---

## 2. Verification Evidence (`dev` @ `06b6d83`, `2026-12-22`)

**Performed by:** Nguyễn Trung Kiên · **Reviewed by:** Võ Mỹ Ngọc · **Edited by:** Nguyễn Trung Kiên

| Suite / Check | Result |
| --- | --- |
| `ruff check backend/app backend/tests` | `All checks passed!` (`exit 0`) |
| `pytest backend/tests -v --tb=short` | `195 passed, 17 skipped (PG-only / env), 0 failed` (`62.67s`) |
| Dedicated `UC-C09` (`TC-C09-01`..`10`) | `10/10 Pass` |
| `npm run build` (`web`, `partner`, `admin`) | `3/3` production builds passed (`exit 0`) |
| Playwright E2E (`f5-reservations`, `f5-uc-p06`, `f6-event-inquiries`, `f7-partner-dashboard`, `f9-recommendations`) | `15 passed (1.9m)` |
| Live probes (`https://dinevina.duckdns.org`) | CORS (`BUG-DEPLOY-01`), bilingual filters (`BUG-F3-02`), and `v1–v3` budgets (`BUG-F3-03`) **Fixed & Retested**; `POST /api/recommendations` timed out at `35.04s` (**`BUG-F9-01`**, Open) |

---

## 3. Artifacts & References

**Performed by:** Nguyễn Trung Kiên · **Reviewed by:** Võ Mỹ Ngọc · **Edited by:** Nguyễn Trung Kiên

- `docs/test-cases/f5-table-reservation.md` (`TC-C09-01`..`10` + 8 F5 lifecycle cases)
- `docs/test-cases/f7-availability-partner-dashboard.md` (10 F7 cases)
- `docs/test-cases/pa5-test-execution-and-defect-report.md` (PA5 §A consolidated execution log, defect log, and summary across F1–F9)
- Team workbooks updated with `UC-C09` execution results: `DineVina PA5 - Test Cases.xlsx` & `DineVina PA5 - Test Report.xlsx`
- Related PRs: `#116`, `#120`, `#124`, `#125`, `#134`, `#135`, `#136`, `#143`, `#144`/`#147`, `#154`, `#157`, `#166`, `#168`, `#178`, `#182`, `#184`, `#196`, `#197`, `#198`

---

## 4. Individual Reflection

**Performed by:** Nguyễn Trung Kiên · **Reviewed by:** Võ Mỹ Ngọc · **Edited by:** Nguyễn Trung Kiên

Working on the PA5 backend integration for F1, F2, and F6 taught me how critical database-level invariants—such as foreign-key flush ordering on PostgreSQL and atomic multi-slot capacity allocations—are compared to local SQLite smoke tests. Coordinating state transitions across the Customer, Partner, and Admin portals highlighted the value of sharing a single capacity ledger across F5, F6, F7, and F9 rather than keeping separate demo flows. Executing the full PA5 regression suite and live probes against the deployed environment also uncovered real operational defects, including stale CORS allowlists, zero-budget venue records, and live recommendation latency over the expanded `1,992`-venue catalog that local fixtures alone had missed. If I were to repeat this sprint, I would run PostgreSQL-backed CI checks and live staging probes earlier alongside each pull request to catch deployment drift and scaling bottlenecks before integration freeze.
