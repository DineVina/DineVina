# ADR: Bound startup seed backfill to venues missing revisions

Status: Accepted.

## Context

`ensure_db_seeded()` runs synchronously inside the FastAPI `lifespan` on every
process start, and `seed_f2_onboarding()` backfills `venue_revisions` plus
`venue_moderation_audits` for every venue lacking `latest_revision_id`. The
production database holds tens of thousands of imported venues, so the first
startup after the F2 onboarding schema shipped attempted to insert on the
order of 100k+ rows inside a single transaction while the API was not yet
accepting connections. Nginx health checks timed out and the site returned
502; rolling back to the previous image ran the same seed path and failed
identically, so rollback could not restore service.

Two scaling problems compounded each other:

- `db.query(VenueModel).all()` hydrated the entire venues table on every boot,
  even when nothing needed backfilling.
- All inserts were committed in one transaction at the end, producing a very
  large write transaction against the remote GCP PostgreSQL instance.

## Decision

`seed_f2_onboarding()` now queries only venues with
`latest_revision_id IS NULL` and commits in batches of 500 processed venues
instead of one final commit. Once the backfill has completed, steady-state
starts issue a query that matches zero rows and the seed step becomes
negligible. The backfill remains idempotent: venues that already have a
revision link, or whose `rev-1` row already exists, are linked without
inserting duplicates.

## Alternatives

- Gate all seeding behind an environment flag (for example `RUN_DB_SEED=false`)
  in production: fastest mitigation, but leaves the expensive backfill
  unscheduled and makes local/test seeding diverge from production behavior.
  Kept as an option for a future hardening change, not required by this fix.
- Move the backfill to a standalone CLI/migration job: cleanest separation,
  but adds operational steps to every environment that still relies on
  automatic seeding (local dev, CI, fresh databases).
- Keep the full-table scan but commit in batches only: still pays the
  full-table hydration cost on every boot, which is the dominant steady-state
  expense once inserts are done.

## Consequences

- First startup on a large database still performs the full backfill, but in
  bounded transactions; total wall-clock time may be similar or slightly
  longer, while lock/undo pressure per transaction drops sharply.
- Steady-state startups no longer scale with total venue count.
- New venues created without a revision link are still backfilled lazily on
  the next process start, preserving the existing demo-data behavior.
- If the backfill is ever interrupted mid-run, committed batches persist and
  the next start resumes with the remaining unlinked venues; no data is lost
  or duplicated because revision IDs are deterministic (`{venue_id}-rev-1`).

## Update 2026-12-21: bulk statements per batch

Batching commits was not enough. Each venue still cost several round trips
(`db.get` for an existing revision, a `flush`, and a refresh of the expired
venue after every commit). With about 41k imported venues and a remote GCP
database, the backfill ran far longer than the container health check window,
so every `Deploy dev` run since PR #176 marked the API unhealthy, and the
rollback to the previous image (which ran the same slow seed) failed too.

`seed_f2_onboarding()` now loads only the IDs of unlinked venues, then for each
batch of 500 issues a fixed set of statements: one venue select, one select of
existing `rev-1` rows, bulk inserts of revisions and audits, and two set-based
`UPDATE venues` statements for `latest_revision_id` / `published_revision_id`.
A 1,200-venue backfill went from about 5,500 SQL statements to about 20.
`backend/tests/test_seed_backfill.py` guards that the statement count does not
grow per venue.

The deployment also gives the API more room on a first start against a large
database: the compose healthcheck has `start_period: 60s` and
`deployment/rollout.sh` waits up to 300 seconds for a healthy container.
