# F6 — Tasks *(Reconciled 2026-12-26 against `dev`)*

- [x] F6-T01 Freeze inquiry/proposal state machine, actor and typed API, including expiry and idempotency ([ADR 0006](../../../docs/adr/0006-f6-event-inquiries-and-slot-allocations.md), `backend/app/schemas.py`).
- [x] F6-T02 Agree shared F5/F7/F6 capacity ledger, multi-slot lock ordering and migration/legacy fixture mapping (`backend/app/event_capacity.py`).
- [x] F6-T03 Add inquiries, proposal versions, history and allocations via idempotent migrations (`backend/app/models.py`, `backend/migrations/versions/0007_f6_event_inquiries.sql`).
- [x] F6-T04 Implement scoped inquiry, clarification, proposal, decision, admin lookup and dashboard projection APIs (`backend/app/event_service.py`, `backend/app/main.py`, PR `#199` proposal capacity validation).
- [x] F6-T05 Implement atomic confirmation and integrate F5 reservation/availability, blocks and capacity-setting checks (`backend/app/event_capacity.py`, `backend/app/event_service.py`).
- [x] F6-T06 Build customer/partner/admin UI and preserve proposal terms in acceptance (`EventBookingModal.tsx`, `CustomerEvents.tsx`, `PartnerEvents.tsx`, `PartnerEventDetail.tsx`, `PartnerEventSummary.tsx`, `AdminEvents.tsx`, `AdminEventDetail.tsx`, PR `#196`).
- [x] F6-T07 Test all state transitions, races, forbidden scopes, retry, multi-slot rollback and cross-portal E2E (`backend/tests/test_f6_event_inquiries.py`, `tests-e2e/f6-event-inquiries.spec.ts`, `docs/f6-event-inquiry-test-cases.md`).
- [x] F6-T08 Implement and test customer/partner cancellation requests, partner/admin approval guard and atomic capacity release (PR `#157`, [docs/f6-event-cancellation-approval-guard.md](../../../docs/f6-event-cancellation-approval-guard.md)).
- [ ] F6-T09 *(Open policy)* Settle and implement external notification delivery channel (email/outbox) for F6 inquiry/proposal/cancellation events.
