# F9 — Tasks

- [x] F9-T01 Define recommendation contract, consent, hard constraints, scoring/relaxation rules and explanation provenance.
- [x] F9-T02 Create reviewed evaluation dataset (30 scenarios) and measurable relevance, factuality and latency procedure.
- [x] F9-T03 Implement approved-only eligibility, live shared F7 capacity query, deterministic ranking, optional LLM + `<500 ms` rule-based fallback.
- [x] F9-T04 Build preference/consent, results, no-match, fallback and F5 handoff UI in `apps/web` (`<= 20 KB` per file).
- [x] F9-T05 Test provenance, no consent, stale/hidden data, relaxed criteria, outage fallback, performance and Playwright E2E.
- [x] F9-T06a *(PR `#170`, [ADR 0008](../../../docs/adr/0008-f9-rag-and-menu-ocr.md))* Implement initial frontend-guide RAG retrieval slice with citations (`backend/app/rag_service.py`, `scripts/build-rag-index.py`, `apps/web/src/GuideAssistant.tsx`, `backend/tests/test_f9_rag.py`, `tests-e2e/f9-guide-rag.spec.ts`). Grounded explanation date handling hardened in PR `#171`.
- [ ] F9-T06b *(Open)* Complete offline retrieval evaluation and production deployment/sync for approved restaurant & menu RAG index (`UC-AI02`).
- [ ] F9-T07 *(Deferred, out of PA5 core scope)* Specify OCR upload limits, extraction, human-reviewed F4 draft and retention before implementation (`UC-AI03`).
