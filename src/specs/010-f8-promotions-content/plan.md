# F8 — Implementation Plan

1. Define typed promotion/content revision, venue scope, moderation decisions, publication windows and audit entities. Add PostgreSQL migrations and seeded sample labels without altering existing venue data.
2. Establish exact state transitions and boundary timestamps; implement conditional revision moderation and approved-venue public query. Ensure previously published version remains stable across edits.
3. Add partner submit/edit and admin queue/decision endpoints; expose public eligible offers for F3/venue detail through a versioned contract. Use plain text or a reviewed sanitized content format.
4. Implement accessible partner, admin and public UI with eligibility/expiry and moderation feedback; replace or clearly label static demo offers.
5. Test publication window boundaries in Vietnam time, authorization, rejection, stale decisions, venue suspension, XSS boundaries and restart persistence; include E2E and F3 regression.
