# Feature Specification: Deploy dev to AWS VPS

## Scope and assumptions

A single Linux EC2 instance (or other AWS-hosted VPS) runs Docker Compose with a persistent PostgreSQL volume. The `dev` branch is the deployment source. A push to `dev`, including a merged PR, starts the pipeline; the team coordinates deployments through PRs, and direct pushes also deploy. The existing `main` publishing workflow is separate.

## User scenarios and acceptance criteria

1. **Deploy a change:** Given all CI jobs pass for the `dev` commit, the workflow builds API and web images tagged with that exact SHA, pushes them to GHCR, connects to the configured VPS over host-verified SSH, and starts the matching release. Deployment succeeds only when the database, API, and web proxy pass health checks.
2. **CI or publish fails:** No SSH rollout occurs and the running release remains unchanged.
3. **Rollout fails:** The job fails; when a previous successful release exists, Compose attempts to restart its image pair and configuration. On a first deployment the application services are stopped. Database data is retained.
4. **Multiple updates:** Deployments do not run concurrently. An older queued commit is skipped if `dev` has moved before its head check.
5. **Restart:** Containers start again after Docker or the VPS restarts, with the PostgreSQL data retained.
6. **Access:** The API and database are only exposed on the Compose network; the web port is configurable. SSH verifies the host key; credentials live in GitHub secrets or on the VPS, not in Git.

## Boundaries

Single-instance Compose replaces containers in place: brief downtime is expected, and this is not a zero-downtime rolling deployment. Image rollback does not reverse schema/data changes; migrations must remain compatible with the previous version and backups are an operator responsibility. TLS, a domain, database backup automation and production authentication are outside this change. Existing demo actor headers are not production authentication; do not expose sensitive real data on a public instance.
