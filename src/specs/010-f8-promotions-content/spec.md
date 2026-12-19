# F8 — Promotions and Editorial Content: Feature Specification

**Status:** Draft. **Trace:** FR-8.1–8.4, UC-P10, UC-A03, UC-C07. **Related:** #78. Decision 2026-12-18: partner submissions require administrator approval before publication; menu edits remain direct under F4.

## Behavior

An authorized partner submits a venue promotion with title, description, valid start/end in Asia/Ho_Chi_Minh, eligibility conditions and expiration, or a venue-content submission with text and supported media references. Admin reviews the exact submitted revision, approves or rejects with a required reason. Only approved content for an approved, non-suspended venue is visible publicly; promotions are visible only while within their stated validity interval. A pending, rejected, expired or suspended promotion is never presented as a currently valid offer. Conditions and expiry are visible with each offer. Content edits produce a new pending revision; the prior approved version remains visible until replacement is approved or it expires/is withdrawn. No claim is made that a discount is guaranteed without meeting its conditions.

## Acceptance scenarios

1. Partner submits a valid promotion with conditions and future end after start; it appears in moderation queue but not public UI. Invalid dates or missing fields do not create a submission; an unrelated partner cannot mutate it.
2. Admin approves a pending revision; the offer becomes public only once start is reached, and disappears as a current offer at end. Display includes eligibility, venue and expiry. Admin rejection requires a reason and preserves review history.
3. A proposed edit cannot change a public approved revision before review. Stale/moderated revisions and simultaneous decisions yield a conflict; approval and audit write are atomic.
4. A suspended/unapproved venue or suspended promotion is absent from public search and detail even if previously approved. Public content does not expose partner-only drafts or moderation notes.
5. Empty, expired and persistence-error states are usable; text is rendered as text or through an explicitly sanitized supported format. No unsafe HTML execution, hidden eligibility, or fake dynamic promotion from demo data.

## Boundaries

F1 owns authorization, F2 owns venue publication, F3 consumes eligible public offer data, F4 manages menu items directly. Offer redemption, payment, deposits and a marketing delivery service are outside this slice. Start-inclusive/end-exclusive interval `[start, end)` is the proposed default and must be represented consistently in UI and API.
