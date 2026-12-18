# F1 — Implementation Plan

1. Define the provider-neutral magic-link/session contract, identity normalization and account/membership lifecycle. Review rate limits, session/cookie/CSRF policy, token redaction and provider failure modes before selecting provider. Do not mix public registration with privileged role provisioning.
2. Add account, profile, venue membership and session mapping with idempotent PostgreSQL migrations; identify existing demo IDs without silently claiming old records. Keep rollback and seed behavior documented.
3. Implement FastAPI authentication adapter, actor dependency and authorization policy; migrate F5/F7 to server-derived actor scopes. Gate demo headers explicitly to isolated development/test, never production. Add typed OpenAPI schemas and stable errors.
4. Implement accessible email-link, verification, session and profile screens; preserve F3 public access and F5/F6 booking continuation.
5. Verify real provider in a non-production project, expiry/replay, enumeration resistance, CSRF, role/scope bypass, audit redaction, storage failure and migration; E2E against real API and isolated delivery adapter. Document configuration without secrets.

Dependencies: F2 membership and F5/F7 actor contracts. Decisions affecting existing sessions/data need a migration review; no deployment or external provider configuration is implied by this plan.
