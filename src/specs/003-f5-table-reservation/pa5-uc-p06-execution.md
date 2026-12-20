# PA5 Test Execution — UC-P06 Partner Reservation Decisions

**Run date:** 20 December 2026 (Asia/Ho_Chi_Minh).
**Baseline:** `dev` at `65151d3`, local PostgreSQL 17 with disposable data, and Playwright Chromium.

| Scenario | Observed result |
| --- | --- |
| Partner confirms a pending booking | Pass. The Partner queue showed Confirmed and recorded the transition. The customer saw the same status in their reservation list. |
| Partner declines without a reason | Pass. A whitespace-only reason was rejected and the pending booking remained actionable. |
| Partner declines with a reason | Pass. The Partner queue showed Declined and the history displayed the reason. The customer saw the Declined status. |

Each browser scenario creates a different pending reservation for a seeded partner's venue. Run `npm run test:e2e -- tests-e2e/f5-uc-p06.spec.ts` against an isolated local database. The HTML report includes images of both recorded decisions.

Related work: [UC-P06 #79](https://github.com/DineVina/DineVina/issues/79), [PA5 integration and test evidence #109](https://github.com/DineVina/DineVina/issues/109).
