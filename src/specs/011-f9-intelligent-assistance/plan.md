# F9 — Implementation Plan

1. Define input/consent schema, hard/soft filters, deterministic ranking features/weights, fact provenance and fallback contract. Build representative offline labeled dataset with versioned expected eligibility and explanations; avoid fabricated percentages.
2. Query only approved current F2/F4 data, using the shared F5/F6/F7 capacity read contract. Set explicit limits/pagination and stable ties; document snapshot consistency and performance targets.
3. Implement accessible preference form, consent, recommendation cards, explicit relaxation, empty/error states and link to F3 search. Recheck capacity when moving to F5 booking.
4. Evaluate eligibility/factual accuracy, no-match/failure and latency with recorded environment; test sensitive logging and no-consent behavior. Keep test set and release criteria under human review.
5. Keep RAG and OCR behind independent candidate plans and approval: define source access/citation and abstention evaluation for RAG; isolate uploads, flag confidence and require F4 human publishing for OCR. Do not provision external paid services as part of this plan.
