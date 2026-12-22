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

## Retest — 22 December 2026

Performed and edited by Hoàng Cao Phong. Assigned reviewer Võ Mỹ Ngọc.

Baseline: `dev` at `312f7c9` plus the UC-P06 retest changes, with disposable
local PostgreSQL 17, FastAPI, Playwright Chromium and the customer and partner
portals. The two Playwright decision checks exercise three case IDs because the
decline scenario verifies reason validation before recording a valid decline.

| Case | Result | Observed |
| --- | --- | --- |
| TC-P06-01 | Pass | The partner queue and customer list showed Confirmed, and partner history showed the pending-to-confirmed transition. |
| TC-P06-02 | Pass | Submitting three spaces displayed a reason validation error and left the request actionable. |
| TC-P06-03 | Pass | Both portals showed Declined, and partner history recorded the supplied reason. |
| TC-P06-04 | Pass | A partner assigned to another restaurant saw no matching reservation in the date-filtered queue. |
| TC-P06-05 | Pass | The other partner's confirm request returned HTTP 403. The booking status and history were unchanged. |
| TC-P06-06 | Pass | Confirming after the deadline returned HTTP 409 with `RESERVATION_EXPIRED`. The booking became Expired and its seats were released. |
| TC-P06-07 | Pass | A decline after confirmation returned HTTP 409 with `INVALID_STATE_TRANSITION`. History contained one decision. |
| TC-P06-08 | Pass | A successful decline restored exactly the three held seats. |
| TC-P06-09 | Pass | Switching the partner queue between the two booking dates showed only the reservation on the selected date. |
| TC-P06-10 | Pass after fix | Competing confirm and decline requests returned one HTTP 200 and one HTTP 409. The stored status matched the successful decision, with one decision entry. |

### BUG-P06-01 — Concurrent confirm and decline both accepted

Performed and edited by Hoàng Cao Phong. Assigned reviewer Võ Mỹ Ngọc.

- Severity: High. Opposing decisions could both be acknowledged for one booking.
- Reproduction: On disposable PostgreSQL 17, create one pending reservation and
  submit confirm and a valid decline concurrently as the assigned partner.
- Expected: One response succeeds, the competing response returns HTTP 409,
  and history contains exactly one decision.
- Initial result on `312f7c9`: Both requests returned HTTP 200.
- Resolution: Confirmation locks the venue and then locks and refreshes the
  reservation row. Decline already locks the reservation row. The losing
  request checks the committed status before writing its decision.
- Status: Fixed and retested on this branch. Release verification follows merge.

With `DATABASE_URL` pointing at disposable PostgreSQL and dependencies installed,
run `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f5_reservations.py -k p06_ -v`
and `npm run test:e2e -- tests-e2e/f5-uc-p06.spec.ts`.
