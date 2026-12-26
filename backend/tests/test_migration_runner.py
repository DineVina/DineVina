"""Integration tests: MIGRATION_TEST_DATABASE_URL must be a disposable database."""

import os

import pytest
from app.migrate import LOCK_ID, VERSIONS, apply_migrations, create_baseline_schema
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
        create_baseline_schema(connection)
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
        conn.execute(text(
            "INSERT INTO public.venues (id, name, slug, tagline, description, address, district, city, "
            "cuisine, price_range, min_budget_vnd, max_budget_vnd, max_capacity, rating, review_count, "
            "cover_image, gallery_images, amenities, opening_hours, contact_phone, cancellation_policy, "
            "available_slots, status, is_sample, sample_label) VALUES "
            "('migration-test-venue', 'Original name', 'migration-test-venue', '', '', 'Address', "
            "'District', 'HCM', 'Cuisine', 'Price', 0, 0, 20, 4.5, 0, '', '[]', '[]', '10:00 - 22:00', "
            "'', '', '[]', 'pending', true, 'test')"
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
    with db.connect() as conn:
        assert apply_migrations(conn, VERSIONS) >= 3
        assert apply_migrations(conn, VERSIONS) == 0
        inspector = inspect(conn)
        assert "customer_email" in {col["name"] for col in inspector.get_columns("reservations")}
        assert inspector.has_table("cancellation_emails")


def test_expiry_email_migration_matches_model(db):
    from app.models import ReservationExpiryEmailModel

    table = ReservationExpiryEmailModel.__table__
    with db.connect() as conn:
        apply_migrations(conn, VERSIONS)
        inspector = inspect(conn)
        columns = {col["name"]: col["nullable"] for col in inspector.get_columns(table.name)}
        assert columns == {col.name: col.nullable for col in table.columns}
        assert inspector.get_pk_constraint(table.name)["constrained_columns"] == [
            "reservation_id", "user_id",
        ]
        assert {fk["referred_table"] for fk in inspector.get_foreign_keys(table.name)} == {
            "reservations", "users",
        }


def test_real_versions_apply_from_baseline_and_preserve_dishes_and_create_f8_tables(db):
    with db.begin() as conn:
        conn.execute(text(
            "INSERT INTO public.venues (id, name, slug, tagline, description, address, district, city, "
            "cuisine, price_range, min_budget_vnd, max_budget_vnd, max_capacity, rating, review_count, "
            "cover_image, gallery_images, amenities, opening_hours, contact_phone, cancellation_policy, "
            "available_slots, status, is_sample, sample_label) VALUES "
            "('v-mig-1', 'Mig Venue', 'v-mig-1', '', '', 'Addr', 'Q1', 'HCM', 'Viet', '100K', "
            "100000, 200000, 20, 4.5, 1, '', '[]', '[]', '10:00 - 22:00', '', '', '[]', 'approved', true, 'test')"
        ))
        conn.execute(text(
            "INSERT INTO public.dishes (id, venue_id, category_name, name, description, price_vnd, "
            "image_url, dietary_tags, is_signature, is_available) VALUES "
            "('d-mig-1', 'v-mig-1', 'Món chính', 'Phở', '', 85000, '', '[]', true, true)"
        ))

    with db.connect() as conn:
        applied = apply_migrations(conn, VERSIONS)
        assert applied >= 4
        assert apply_migrations(conn, VERSIONS) == 0
        assert "recipient_verified" in {
            col["name"] for col in inspect(conn).get_columns("cancellation_emails")
        }
        dish_cols = {col["name"] for col in inspect(conn).get_columns("dishes")}
        assert {"revision", "deleted_at", "created_at", "updated_at", "updated_by"} <= dish_cols
        venue_cols = {col["name"] for col in inspect(conn).get_columns("venues")}
        assert {
            "owner_user_id",
            "published_revision_id",
            "latest_revision_id",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
        } <= venue_cols
        row = conn.execute(text(
            "SELECT name, price_vnd, revision, deleted_at, updated_by FROM public.dishes WHERE id = 'd-mig-1'"
        )).one()
        assert row[0] == "Phở"
        assert row[1] == 85000
        assert row[2] == 1
        assert row[3] is None
        assert row[4] == "seed"
        tables = set(inspect(conn).get_table_names(schema="public"))
        assert {
            "promotions",
            "promotion_revisions",
            "promotion_moderation_audits",
            "venue_revisions",
            "venue_moderation_audits",
            "cancellation_emails",
            "users",
            "user_venue_memberships",
            "password_reset_tokens",
        } <= tables


def test_cancellation_upgrade_after_existing_f4_f8_migrations(db, tmp_path):
    import shutil

    for filename in (
        "0001_f4_menu_audit_soft_delete.sql",
        "0002_f8_promotions_moderation.sql",
    ):
        shutil.copyfile(VERSIONS / filename, tmp_path / filename)
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 2
        assert apply_migrations(conn, VERSIONS) >= 1
        assert apply_migrations(conn, VERSIONS) == 0
        assert inspect(conn).has_table("cancellation_emails")
        columns = {col["name"] for col in inspect(conn).get_columns("reservations")}
        assert "customer_email" in columns


def test_verification_upgrade_keeps_existing_accounts_active(db, tmp_path):
    import shutil

    for path in sorted(VERSIONS.glob('*.sql')):
        if path.name < '0006_':
            shutil.copyfile(path, tmp_path / path.name)
    with db.connect() as conn:
        assert apply_migrations(conn, tmp_path) == 5
    with db.begin() as conn:
        conn.execute(text("INSERT INTO users (id, email, full_name, password_hash) VALUES ('legacy-user', 'legacy@example.test', 'Legacy User', 'hash')"))
    with db.connect() as conn:
        assert apply_migrations(conn, VERSIONS) == len(list(VERSIONS.glob('*.sql'))) - 5
        assert apply_migrations(conn, VERSIONS) == 0
        assert inspect(conn).has_table('email_verification_tokens')
        assert conn.execute(text("SELECT status FROM users WHERE id = 'legacy-user'")).scalar_one() == 'active'


def test_wifi_migration_normalizes_both_tables_and_is_idempotent(db):
    from app.models import VenueModel, VenueRevisionModel
    from sqlalchemy.orm import Session

    with db.connect() as conn:
        apply_migrations(conn)
    with Session(db) as session:
        venue = VenueModel(
            id="wifi-test", name="Test", slug="wifi-test", address="A", district="D",
            cuisine="C", price_range="P",
            amenities=["Phòng riêng", "Wi-Fi miễn phí", "Wi-Fi", "Phòng riêng", "Free WiFi"],
        )
        venue.revisions = [VenueRevisionModel(
            id="wifi-revision", venue_id="wifi-test", revision_number=1, name="Test",
            amenities=["free_wifi", "Ghế trẻ em", "wifi", "Free Wi-Fi"],
        )]
        session.add(venue)
        session.commit()

    migration = (VERSIONS / "0011_normalize_wifi_amenities.sql").read_text(encoding="utf-8")
    with db.begin() as conn:
        conn.exec_driver_sql(migration)
        conn.exec_driver_sql(migration)
        venue_amenities = conn.execute(text(
            "SELECT amenities FROM venues WHERE id = 'wifi-test'"
        )).scalar_one()
        revision_amenities = conn.execute(text(
            "SELECT amenities FROM venue_revisions WHERE id = 'wifi-revision'"
        )).scalar_one()
    assert venue_amenities == ["Phòng riêng", "Wi-Fi", "Phòng riêng"]
    assert revision_amenities == ["Wi-Fi", "Ghế trẻ em"]
