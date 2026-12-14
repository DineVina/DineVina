# Implementation Plan: Deploy dev to AWS VPS

## Architecture

`push dev` → reusable CI (backend, frontend, container builds) → build and push two SHA-tagged GHCR images → check current dev head → SSH upload deployment files → Compose pull and health-checked rollout. A single Actions concurrency group serializes deployment runs. The head check skips runs already superseded at that point; a new push during a rollout is handled by a subsequent run.

The VPS uses `~/.dinevina/.env` for runtime settings, `releases/<sha>/compose.prod.yaml` for release-specific configuration, `current` for the last successful SHA, and a fixed Compose project name so its PostgreSQL volume survives releases. The previous configuration and SHA are used for automatic image rollback if `up --wait` or committing the current marker fails. Pull and validation happen before changing running containers. No registry token or SSH key is copied into the release bundle.

## Decisions and operational constraints

- Use `push` on `dev` instead of a PR-closed event: the actual resulting branch SHA is tested and deployed for merge, squash, and rebase merges.
- Use a reusable CI workflow rather than `workflow_run`: the workflow and tested SHA come from the same `dev` commit, without requiring the CD workflow to exist on the repository default branch.
- Use GHCR SHA tags, not `latest`; the workflow supplies its short-lived read-only package token to the VPS; Docker credentials are stored temporarily and removed on exit. Retain the deployed and previous image tags in registry cleanup policy.
- Pin the VPS SSH host key through `known_hosts`; configure a dedicated deploy account. Docker group membership grants root-equivalent access.
- Compose recreates containers; health checks cover API readiness and access through nginx. This is not a load-balanced zero-downtime rollout.
- The backend initializes tables and demo fixtures at startup. SQL migrations are not applied by this pipeline. Before schema changes, coordinate an idempotent migration, compatibility with the previous image, and a tested backup/restore plan.
- `dev` environment protection rules, if configured on GitHub, can gate deployment. The team coordinates changes through PRs; direct pushes also trigger deployment.

## Validation

Check workflow and shell syntax; validate Compose when Docker is available; exercise success, pre-pull failure, rollout failure and rollback with a controlled Docker mock. Run existing CI checks as environment permits. On the configured VPS, verify first deployment, a second SHA rollout, induced health failure and rollback, container restart, data persistence, and inaccessible API/database ports. Live verification requires VPS and GitHub configuration and is not assumed complete locally.
