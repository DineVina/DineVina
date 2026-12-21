from uuid import uuid4

from app.database import SessionLocal
from app.main import ensure_db_seeded
from app.models import (
    VenueModel,
    VenueModerationAuditModel,
    VenueRevisionModel,
)
from app.seed import seed_f2_onboarding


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
