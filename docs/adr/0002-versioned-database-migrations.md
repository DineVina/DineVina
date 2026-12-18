# ADR: Versioned PostgreSQL migrations before API rollout

Status: Proposed; supersedes the manual-migration decision in [ADR 0001](0001-external-postgres-cd.md).

## Context

The dev API connects to an existing GCP PostgreSQL database over an EC2 tunnel. SQLAlchemy `create_all` does not upgrade existing tables; historical manual SQL files do not form a verified schema history. API rollback does not reverse database changes.

## Decision

Each backend deployment runs a PostgreSQL migrator from the candidate image before replacing the running API. It checks immutable, ordered SQL files and checksums against a database history table and executes pending files in one locked transaction. The first run records a baseline only if the live public schema matches the frozen schema snapshot; it does not replay legacy SQL. The production API disables automatic schema creation. CI uses a disposable database and tests the runner and failure handling. Migration authors must preserve compatibility with the previous API and provide backups and recovery for schema changes.

## Alternatives

- Detect changed model files with Git: misses migrations when earlier deployments are skipped or fail.
- Automatically run legacy scripts on the live database: their starting assumptions are not verified for this instance.
- Adopt Alembic: offers a mature ecosystem and autogeneration, but would add a dependency and require converting the existing manually maintained SQL workflow. A small explicit SQL runner keeps existing review conventions; revisit if migration complexity grows.

## Consequences

Migration checks occur on every backend deployment and need database connectivity. Baseline mismatch stops rollout until drift is investigated. Schema changes can still lock tables, and API rollout can briefly interrupt requests. Automatic down migrations and empty database bootstrap are outside this decision. A committed database migration remains after API rollback.
