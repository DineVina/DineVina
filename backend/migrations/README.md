# PostgreSQL migrations

The dev API uses the PostgreSQL database on GCP. On every backend rollout the new API image runs `python -m app.migrate` over the existing EC2 tunnel before the API is replaced. It checks the migration history in `public.dinevina_schema_migrations`; if there is nothing pending, no application schema changes are made. A failed check or migration stops the rollout while the current API continues running.

## Existing database baseline

`backend/app/migration_baseline.json` is a frozen snapshot of the public schema inspected on the dev GCP database on 2026-12-18. On the first run, the migrator checks tables, columns, types, nullability, defaults, primary/foreign keys, indexes, unique constraints and checks against that snapshot. Only an exact match permits it to create the history table and record the baseline. The initial baseline and pending migrations commit together. The historical `001_f5_reservations.sql` and `002_f7_availability_dashboard.sql` are retained for reference and are **not** replayed or assumed to have been run; the baseline represents the observed resulting schema.

A mismatch fails closed and prints only the affected table names. Compare the actual schema and migration history, resolve the drift deliberately, and update the baseline only before it is adopted by any database. Never change a baseline or migration already recorded in a database. If migration state is lost, recover the history from backup and investigate; do not blindly create or stamp it.

The baseline is for an existing schema, not an empty database bootstrap. For a new environment, provision a schema matching the baseline and verify it before the first deployment; `Base.metadata.create_all()` is available for disposable development/CI databases but is not an upgrade mechanism. The production Compose configuration disables automatic table creation with `AUTO_CREATE_SCHEMA=false`; local development retains the existing default.

## Add a change

1. Update the SQLAlchemy model, then add a forward-only SQL file under `backend/migrations/versions/`, named `0001_description.sql`, `0002_description.sql`, and so on. Review the SQL: changing the model alone does not generate a migration.
2. Keep the previous API compatible with the new schema. Use multiple releases for renames, removals, backfills and new non-null requirements: add first, migrate data/code, then remove old fields in a later release. Make backups and test restoring them before schema changes.
3. Run the PostgreSQL integration tests against a **disposable** database. The tests drop its `public` schema:

   ```bash
   PYTHONPATH=backend MIGRATION_TEST_DATABASE_URL=postgresql://USER:PASSWORD@HOST/DISPOSABLE_DB \
     .venv/bin/pytest backend/tests/test_migration_runner.py -q
   ```

   The suite verifies baseline drift, migration order and data preservation, retry after failure, and rejection of changed or missing history.

4. Review and merge the PR into `dev`. CD pulls the SHA-tagged image, applies pending SQL from that same image and only then switches the API. Each migration is recorded with a SHA-256 checksum; never edit, rename or delete an applied file. History must remain a contiguous prefix of the files in the release.

The runner serializes deployments with a PostgreSQL advisory transaction lock, sets a 5-second lock timeout and 5-minute statement timeout, and commits all pending migrations and history together. SQL files must be valid inside one transaction: do not use `BEGIN`, `COMMIT`, `ROLLBACK`, `CREATE INDEX CONCURRENTLY`, or other commands requiring transaction control. Keep migrations short; large backfills and operations with special transaction requirements need a separate, reviewed runbook. Even transactional DDL can lock tables and interrupt requests.

API rollback does **not** undo schema changes. If the new API fails after migrations commit, CD restores the previous API image against the newer schema. Plan backward compatibility and recovery explicitly; do not automatically run destructive down migrations. Check deployment logs for the failure and use the database backup and tested recovery procedure when necessary.
