# ADR: External PostgreSQL for the EC2 API deployment

Status: Partially superseded by [ADR 0002](0002-versioned-database-migrations.md) for migration execution.

## Context

The dev API runs on EC2 and uses PostgreSQL on GCP via a separately managed Docker tunnel. The deployment Compose file also started an unused PostgreSQL container on EC2. Rollbacks to an older Compose release could restart that local container.

## Decision

The dev production Compose stack manages the API only. It receives the GCP database URL from the host environment; the GCP tunnel is provisioned and monitored separately on the Compose network. Rollout removes old Compose orphans without deleting volumes. Rollback explicitly starts only the application services with `--no-deps`, including for older releases. CI supplies a disposable PostgreSQL service using a test-only Compose override.

The existing PostgreSQL volume on EC2 is retained for review and recovery. SQL migrations remain manual; application image rollback does not roll back database schema or data.

## Alternatives

- Keep the unused EC2 PostgreSQL service: simpler Compose history, but wastes resources and can mislead operators about the database in use.
- Manage the GCP tunnel inside this Compose stack: would unify lifecycle management, but requires a separately designed and tested tunnel configuration and credential lifecycle.

## Consequences

The API depends on GCP connectivity and the independently managed tunnel. Operators must monitor and restore the tunnel, keep database backups, and verify database connectivity separately from API health. Single-container API rollout can still interrupt requests. Old release definitions must be restored with `--no-deps` to avoid starting the retired database service.
