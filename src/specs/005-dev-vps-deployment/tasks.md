# Tasks: Deploy dev to AWS VPS

- [x] Define deployment behavior, limitations, and acceptance scenarios.
- [x] Reuse CI for the `dev` push pipeline and publish SHA-tagged images to GHCR.
- [x] Add SSH host verification, serialized deployments, and stale commit check.
- [x] Add persistent Compose stack, health checks, and previous-release rollback.
- [x] Add PR checks for rollout logic and the production Compose stack.
- [x] Document AWS, GitHub secrets, registry access, operations, and verification.
- [ ] Configure the actual AWS instance, secrets, and GHCR permissions.
- [ ] Run live first deploy, update, failure/rollback, restart, and data-persistence acceptance tests.
