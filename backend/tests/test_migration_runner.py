"""Integration tests: MIGRATION_TEST_DATABASE_URL must be a disposable database."""

import os
from pathlib import Path

import pytest
from app import models
from app.database import Base
from app.migrate import LOCK_ID, apply_migrations
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import SQLAlchemyError

URL = os.environ.get("MIGRATION_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="Requires a disposable PostgreSQL database")


@pytest.fixture
def db():
    engine = create_engine(URL)
    with engine.begin() as connection:
        connection.exec_driver_sql("DROP SCHEMA public CASCADE")
        connection.exec_driver_sql("CREATE SCHEMA public")
        Base.metadata.create_all(connection)
        # Recreate the frozen pre-0001 baseline, not the current ORM schema.
        connection.exec_driver_sql("DROP TABLE public.cancellation_emails")
        connection.exec_driver_sql("ALTER TABLE public.reservations DROP COLUMN customer_email")
    yield engine
    engine.dispose()


def test_baseline_and_forward_migration_are_atomic_and_idempotent(db, tmp_path):
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 0
        assert apply_migrations(conn, tmp_path) == 0
    path = tmp_path / "0001_add_example.sql"
    path.write_text("ALTER TABLE public.venues ADD COLUMN migration_example TEXT;")
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 1
        assert apply_migrations(conn, tmp_path) == 0
    path.write_text("SELECT 1;")
    with db.connect() as conn, pytest.raises(RuntimeError, match="modified"):
        apply_migrations(conn, tmp_path)


def test_failure_rolls_back_all_pending_migrations(db, tmp_path):
    (tmp_path / "0001_good.sql").write_text("ALTER TABLE public.venues ADD COLUMN tmp_migration TEXT;")
    (tmp_path / "0002_bad.sql").write_text("SELECT * FROM public.missing_migration_table;")
    with db.connect() as conn, pytest.raises(SQLAlchemyError):
        apply_migrations(conn, tmp_path)
    with db.connect() as conn:
        assert "tmp_migration" not in {col["name"] for col in inspect(conn).get_columns("venues")}
        assert not inspect(conn).has_table("dinevina_schema_migrations")


def test_baseline_mismatch_fails_closed(db, tmp_path):
    with db.begin() as conn:
        conn.exec_driver_sql("ALTER TABLE public.venues ADD COLUMN unexpected_column TEXT")
    with db.connect() as conn, pytest.raises(RuntimeError, match="does not match baseline"):
        apply_migrations(conn, tmp_path)
    with db.connect() as conn:
        assert not inspect(conn).has_table("dinevina_schema_migrations")


def test_concurrent_runner_fails_without_waiting(db, tmp_path):
    with db.begin() as lock_conn:
        lock_conn.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": LOCK_ID})
        with db.connect() as conn, pytest.raises(RuntimeError, match="already running"):
            apply_migrations(conn, tmp_path)



def test_multiple_migrations_apply_in_order_and_preserve_existing_data(db, tmp_path):
    with db.begin() as conn:
        conn.execute(models.VenueModel.__table__.insert().values(
            id="migration-test-venue", name="Original name", slug="migration-test-venue",
            address="Address", district="District", cuisine="Cuisine", price_range="Price",
        ))
    (tmp_path / "0001_add_note.sql").write_text("ALTER TABLE public.venues ADD COLUMN note TEXT;")
    (tmp_path / "0002_backfill_note.sql").write_text(
        "UPDATE public.venues SET note = 'backfilled' WHERE id = 'migration-test-venue';"
    )
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 2
        assert apply_migrations(conn, tmp_path) == 0
        row = conn.execute(text("SELECT name, note FROM public.venues WHERE id = :id"),
                           {"id": "migration-test-venue"}).one()
        assert tuple(row) == ("Original name", "backfilled")
        history = conn.execute(text("SELECT version FROM public.dinevina_schema_migrations "
                                    "ORDER BY version")).scalars().all()
        assert history == ["0001_add_note.sql", "0002_backfill_note.sql", "baseline"]


def test_failed_upgrade_keeps_committed_history_and_can_be_retried(db, tmp_path):
    (tmp_path / "0001_add_note.sql").write_text("ALTER TABLE public.venues ADD COLUMN note TEXT;")
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 1
    pending = tmp_path / "0002_add_source.sql"
    pending.write_text("ALTER TABLE public.venues ADD COLUMN source TEXT; SELECT 1 / 0;")
    with db.connect() as conn, pytest.raises(SQLAlchemyError):
        apply_migrations(conn, tmp_path)
    with db.connect() as conn:
        columns = {column["name"] for column in inspect(conn).get_columns("venues")}
        assert "note" in columns
        assert "source" not in columns
        history = conn.execute(text("SELECT version FROM public.dinevina_schema_migrations "
                                    "ORDER BY version")).scalars().all()
        assert history == ["0001_add_note.sql", "baseline"]
    pending.write_text("ALTER TABLE public.venues ADD COLUMN source TEXT;")
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 1
        assert apply_migrations(conn, tmp_path) == 0


@pytest.mark.parametrize("change", ["removed", "renamed", "out_of_order"])
def test_applied_history_must_remain_an_unchanged_prefix(db, tmp_path, change):
    first = tmp_path / "0002_first.sql"
    first.write_text("ALTER TABLE public.venues ADD COLUMN note TEXT;")
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 1
    if change == "removed":
        first.unlink()
    elif change == "renamed":
        first.rename(tmp_path / "0002_renamed.sql")
    else:
        (tmp_path / "0001_inserted.sql").write_text("SELECT 1;")
    with db.connect() as conn, pytest.raises(RuntimeError, match="history"):
        apply_migrations(conn, tmp_path)
    with db.connect() as conn:
        assert "note" in {column["name"] for column in inspect(conn).get_columns("venues")}
        assert conn.execute(text("SELECT count(*) FROM public.dinevina_schema_migrations")).scalar_one() == 2


def test_existing_history_with_missing_baseline_is_rejected(db, tmp_path):
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 0
    with db.begin() as conn:
        conn.exec_driver_sql("DELETE FROM public.dinevina_schema_migrations WHERE version = 'baseline'")
    (tmp_path / "0001_add_note.sql").write_text("ALTER TABLE public.venues ADD COLUMN note TEXT;")
    with db.connect() as conn, pytest.raises(RuntimeError, match="baseline"):
        apply_migrations(conn, tmp_path)
    with db.connect() as conn:
        assert "note" not in {column["name"] for column in inspect(conn).get_columns("venues")}


def test_cancellation_email_migration_applies_to_frozen_baseline(db):
    migrations = Path(__file__).resolve().parents[1] / "migrations" / "versions"
    with db.connect() as conn:
        assert apply_migrations(conn, migrations) == 1
        assert apply_migrations(conn, migrations) == 0
        inspector = inspect(conn)
        assert "customer_email" in {col["name"] for col in inspector.get_columns("reservations")}
        assert inspector.has_table("cancellation_emails")
