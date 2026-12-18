"""Integration tests: MIGRATION_TEST_DATABASE_URL must be a disposable database."""

import os

import pytest
from app import models  # noqa: F401 - register tables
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
