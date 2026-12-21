from uuid import uuid4

from app.database import SessionLocal, engine
from app.main import ensure_db_seeded
from app.models import (
    VenueModel,
    VenueModerationAuditModel,
    VenueRevisionModel,
)
from app.seed import seed_f2_onboarding
from sqlalchemy import event


def _make_venue(venue_id: str, **overrides) -> VenueModel:
    fields = {
        "id": venue_id,
        "name": f"Seed Backfill {venue_id}",
        "slug": f"seed-backfill-{venue_id}",
        "address": "1 Đường Test",
        "district": "Quận 1",
        "cuisine": "Món Việt",
        "price_range": "200K – 400K",
        "min_budget_vnd": 200000,
        "max_budget_vnd": 400000,
        "max_capacity": 50,
        "status": "approved",
    }
    fields.update(overrides)
    return VenueModel(**fields)


def _cleanup(venue_id: str) -> None:
    with SessionLocal() as db:
        db.query(VenueModerationAuditModel).filter(
            VenueModerationAuditModel.venue_id == venue_id
        ).delete()
        db.query(VenueRevisionModel).filter(
            VenueRevisionModel.venue_id == venue_id
        ).delete()
        venue = db.get(VenueModel, venue_id)
        if venue is not None:
            db.delete(venue)
        db.commit()


def test_seed_f2_onboarding_backfills_once_and_then_noops() -> None:
    ensure_db_seeded()
    venue_id = f"seed-backfill-{uuid4().hex[:12]}"
    _cleanup(venue_id)
    try:
        with SessionLocal() as db:
            db.add(_make_venue(venue_id))
            db.commit()

            seed_f2_onboarding(db)
            revisions = (
                db.query(VenueRevisionModel)
                .filter(VenueRevisionModel.venue_id == venue_id)
                .count()
            )
            audits = (
                db.query(VenueModerationAuditModel)
                .filter(VenueModerationAuditModel.venue_id == venue_id)
                .count()
            )
            assert revisions == 1
            assert audits >= 2

            second = seed_f2_onboarding(db)
            assert second["backfilled_revisions"] == 0
            assert (
                db.query(VenueRevisionModel)
                .filter(VenueRevisionModel.venue_id == venue_id)
                .count()
                == 1
            )
    finally:
        _cleanup(venue_id)


def test_seed_f2_onboarding_skips_venues_with_revision_link() -> None:
    ensure_db_seeded()
    venue_id = f"seed-linked-{uuid4().hex[:12]}"
    _cleanup(venue_id)
    try:
        with SessionLocal() as db:
            db.add(_make_venue(venue_id, latest_revision_id="external-rev-1"))
            db.commit()

            seed_f2_onboarding(db)

            assert (
                db.query(VenueRevisionModel)
                .filter(VenueRevisionModel.venue_id == venue_id)
                .count()
                == 0
            )
            assert (
                db.query(VenueModerationAuditModel)
                .filter(VenueModerationAuditModel.venue_id == venue_id)
                .count()
                == 0
            )
            venue = db.get(VenueModel, venue_id)
            assert venue is not None
            assert venue.latest_revision_id == "external-rev-1"
    finally:
        _cleanup(venue_id)


def test_seed_f2_onboarding_statement_count_does_not_scale_per_venue() -> None:
    """Large imports must backfill in bulk, not with round trips per venue.

    The dev deployment health check timed out because the backfill issued
    several queries per venue against the remote database.
    """
    ensure_db_seeded()
    prefix = f"seed-bulk-{uuid4().hex[:8]}"
    venue_ids = [f"{prefix}-{i:04d}" for i in range(1200)]
    statuses = ["approved", "pending", "draft", "returned"]
    try:
        with SessionLocal() as db:
            db.add_all(
                _make_venue(venue_id, status=statuses[i % len(statuses)])
                for i, venue_id in enumerate(venue_ids)
            )
            db.commit()

            statements: list[str] = []

            def _count(_conn, _cursor, statement, *_args) -> None:
                statements.append(statement)

            event.listen(engine, "before_cursor_execute", _count)
            try:
                result = seed_f2_onboarding(db)
            finally:
                event.remove(engine, "before_cursor_execute", _count)

            assert result["backfilled_revisions"] == len(venue_ids)
            # Three batches of 500; a per-venue loop would need thousands.
            assert len(statements) < 40, len(statements)

            linked = (
                db.query(VenueModel)
                .filter(VenueModel.id.in_(venue_ids))
                .filter(VenueModel.latest_revision_id.is_(None))
                .count()
            )
            assert linked == 0
            approved = db.get(VenueModel, venue_ids[0])
            assert approved is not None
            assert approved.published_revision_id == f"{venue_ids[0]}-rev-1"
            draft = db.get(VenueModel, venue_ids[2])
            assert draft is not None
            assert draft.published_revision_id is None
            assert (
                db.query(VenueModerationAuditModel)
                .filter(VenueModerationAuditModel.venue_id == venue_ids[2])
                .count()
                == 1
            )
    finally:
        for venue_id in venue_ids:
            _cleanup(venue_id)
