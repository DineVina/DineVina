import json
import os
from datetime import UTC, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import update
from sqlalchemy.orm import Session

from .auth_service import hash_password
from .constants import (
    RESERVATION_CANCELLATION_HOURS,
    RESERVATION_RESPONSE_MINUTES,
    SLOT_GRANULARITY_MINUTES,
)
from .models import (
    DishModel,
    EventInquiryModel,
    PromotionModel,
    PromotionModerationAuditModel,
    PromotionRevisionModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    UserModel,
    UserVenueMembershipModel,
    VenueAvailabilitySettingsModel,
    VenueBlockedSlotModel,
    VenueModel,
    VenueModerationAuditModel,
    VenueOperatingHoursModel,
    VenueRevisionModel,
)

FIXTURE_PATH = Path(__file__).parent / "fixtures" / "f3_venues_fixture.json"
F5_FIXTURE_PATH = Path(__file__).parent / "fixtures" / "f5_reservations_fixture.json"


def load_fixture_data() -> dict:
    with open(FIXTURE_PATH, encoding="utf-8") as f:
        return json.load(f)


def seed_f3_database(db: Session, force_refresh: bool = False) -> dict[str, int]:
    """
    Idempotently seeds the F3 venue and dish fixture into the relational database.
    Includes both approved venues (for public discovery) and unapproved venues
    (to verify moderation filtering invariants).
    """
    payload = load_fixture_data()
    venues_data = payload.get("venues", [])

    if force_refresh:
        db.query(DishModel).delete()
        db.query(VenueModel).delete()
        db.commit()

    inserted_venues = 0
    inserted_dishes = 0

    for v_item in venues_data:
        existing = db.query(VenueModel).filter(VenueModel.id == v_item["id"]).first()
        dishes_list = v_item.get("dishes", [])

        if existing is None:
            venue_obj = VenueModel(
                id=v_item["id"],
                name=v_item["name"],
                slug=v_item["slug"],
                tagline=v_item.get("tagline", ""),
                description=v_item.get("description", ""),
                address=v_item["address"],
                district=v_item["district"],
                city=v_item.get("city", "TP. Hồ Chí Minh"),
                cuisine=v_item["cuisine"],
                price_range=v_item["price_range"],
                min_budget_vnd=v_item["min_budget_vnd"],
                max_budget_vnd=v_item["max_budget_vnd"],
                max_capacity=v_item["max_capacity"],
                rating=v_item.get("rating", 4.5),
                review_count=v_item.get("review_count", 0),
                cover_image=v_item.get("cover_image", ""),
                gallery_images=v_item.get("gallery_images", []),
                amenities=v_item.get("amenities", []),
                opening_hours=v_item.get("opening_hours", "10:00 - 22:00"),
                contact_phone=v_item.get("contact_phone", ""),
                cancellation_policy=v_item.get("cancellation_policy", ""),
                available_slots=v_item.get("available_slots", []),
                status=v_item.get("status", "pending"),
                is_sample=v_item.get("is_sample", True),
                sample_label=v_item.get(
                    "sample_label", "Sample Data — PA3 Validated Fixture"
                ),
            )
            db.add(venue_obj)
            inserted_venues += 1

        for d_item in dishes_list:
            existing_dish = (
                db.query(DishModel).filter(DishModel.id == d_item["id"]).first()
            )
            if existing_dish is None:
                dish_obj = DishModel(
                    id=d_item["id"],
                    venue_id=v_item["id"],
                    category_name=d_item.get("category_name", "Món chính"),
                    name=d_item["name"],
                    description=d_item.get("description", ""),
                    price_vnd=d_item["price_vnd"],
                    image_url=d_item.get("image_url", ""),
                    dietary_tags=d_item.get("dietary_tags", []),
                    is_signature=d_item.get("is_signature", False),
                    is_available=d_item.get("is_available", True),
                )
                db.add(dish_obj)
                inserted_dishes += 1

    db.commit()
    
    # Invalidate filter options cache after seeding
    from .cache import invalidate_filter_options_cache
    invalidate_filter_options_cache()
    
    total_approved = (
        db.query(VenueModel).filter(VenueModel.status == "approved").count()
    )
    total_all = db.query(VenueModel).count()
    return {
        "inserted_venues": inserted_venues,
        "inserted_dishes": inserted_dishes,
        "total_approved_venues": total_approved,
        "total_venues_in_db": total_all,
    }


def seed_f5_database(db: Session, force_refresh: bool = False) -> dict[str, int]:
    """Idempotently seeds PA4 F5 reservations and status history fixtures."""
    if not F5_FIXTURE_PATH.exists():
        return {"inserted_reservations": 0, "total_reservations": 0}

    payload = json.loads(F5_FIXTURE_PATH.read_text(encoding="utf-8"))
    items = payload.get("reservations", [])

    if force_refresh:
        db.query(ReservationStatusHistoryModel).delete()
        db.query(ReservationModel).delete()
        db.commit()

    inserted = 0
    base_now = datetime.now(UTC)
    for item in items:
        if (
            db.query(ReservationModel)
            .filter(ReservationModel.id == item["id"])
            .first()
            is not None
        ):
            continue
        venue_exists = (
            db.query(VenueModel)
            .filter(VenueModel.id == item["venue_id"])
            .first()
        )
        if venue_exists is None:
            continue

        reserved_dt = datetime.fromisoformat(
            f"{item['reserved_date']}T{item['reserved_time']}:00+07:00"
        )
        res_obj = ReservationModel(
            id=item["id"],
            reservation_code=item["reservation_code"],
            venue_id=item["venue_id"],
            customer_id=item["customer_id"],
            customer_name=item["customer_name"],
            customer_phone=item["customer_phone"],
            reserved_date=item["reserved_date"],
            reserved_time=item["reserved_time"],
            party_size=int(item["party_size"]),
            special_requests=item.get("special_requests", ""),
            status=item["status"],
            idempotency_key=None,
            response_deadline=base_now + timedelta(minutes=RESERVATION_RESPONSE_MINUTES),
            cancellation_deadline=(reserved_dt - timedelta(hours=RESERVATION_CANCELLATION_HOURS)).astimezone(UTC),
            created_at=base_now,
            updated_at=base_now,
        )
        db.add(res_obj)
        db.flush()
        for idx, h in enumerate(item.get("history", [])):
            db.add(
                ReservationStatusHistoryModel(
                    id=f"hist-{item['id']}-{idx + 1}",
                    reservation_id=item["id"],
                    from_state=h.get("from_state"),
                    to_state=h["to_state"],
                    actor_id=h["actor_id"],
                    actor_role=h["actor_role"],
                    reason=h.get("reason", ""),
                    created_at=base_now + timedelta(seconds=idx),
                )
            )
        inserted += 1

    db.commit()
    total = db.query(ReservationModel).count()
    return {"inserted_reservations": inserted, "total_reservations": total}


F7_FIXTURE_PATH = (
    Path(__file__).parent / "fixtures" / "f7_availability_dashboard_fixture.json"
)


def seed_f7_availability_dashboard(
    db: Session, force_refresh: bool = False
) -> dict[str, int]:
    """Idempotently seed deterministic F7 operational demo data."""
    if not F7_FIXTURE_PATH.exists():
        return {"inserted_settings": 0, "inserted_reservations": 0, "inserted_events": 0}
    payload = json.loads(F7_FIXTURE_PATH.read_text(encoding="utf-8"))
    if force_refresh:
        db.query(EventInquiryModel).delete()
        db.query(ReservationStatusHistoryModel).delete()
        db.query(ReservationModel).delete()
        db.query(VenueBlockedSlotModel).delete()
        db.query(VenueOperatingHoursModel).delete()
        db.query(VenueAvailabilitySettingsModel).delete()
        db.commit()

    now_vn = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    today = now_vn.date()
    now = now_vn.astimezone(UTC)
    inserted_settings = 0
    inserted_reservations = 0
    inserted_events = 0
    inserted_blocks = 0

    for item in payload.get("availability_settings", []):
        venue_id = item["venue_id"]
        if db.get(VenueAvailabilitySettingsModel, venue_id) is None:
            db.add(
                VenueAvailabilitySettingsModel(
                    venue_id=venue_id,
                    default_slot_capacity=item["default_slot_capacity"],
                    slot_granularity_minutes=SLOT_GRANULARITY_MINUTES,
                    revision=1,
                    updated_by="f7-seed",
                    updated_at=now,
                )
            )
            inserted_settings += 1
            open_time = time.fromisoformat(item["open_time"])
            close_time = time.fromisoformat(item["close_time"])
            closed_days = set(item.get("closed_days", []))
            for day in range(7):
                db.add(
                    VenueOperatingHoursModel(
                        id=f"f7-hours-{venue_id}-{day}",
                        venue_id=venue_id,
                        day_of_week=day,
                        open_time=open_time,
                        close_time=close_time,
                        is_active=day not in closed_days,
                        created_at=now,
                        updated_at=now,
                    )
                )

    for item in payload.get("blocked_slots", []):
        if db.get(VenueBlockedSlotModel, item["id"]) is None:
            db.add(
                VenueBlockedSlotModel(
                    id=item["id"],
                    venue_id=item["venue_id"],
                    blocked_date=today + timedelta(days=item["day_offset"]),
                    start_time=time.fromisoformat(item["start_time"]),
                    end_time=time.fromisoformat(item["end_time"]),
                    reason=item["reason"],
                    status="Active",
                    created_by="f7-seed",
                    created_at=now,
                )
            )
            inserted_blocks += 1

    for item in payload.get("reservations", []):
        if db.get(ReservationModel, item["id"]) is not None:
            continue
        reserved_date = today + timedelta(days=item["day_offset"])
        deadline = now + timedelta(minutes=item.get("response_minutes", RESERVATION_RESPONSE_MINUTES))
        reservation_dt = datetime.combine(
            reserved_date,
            time.fromisoformat(item["reserved_time"]),
            tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"),
        ).astimezone(UTC)
        db.add(
            ReservationModel(
                id=item["id"],
                reservation_code=item["reservation_code"],
                venue_id=item["venue_id"],
                customer_id=item["customer_id"],
                customer_name=item["customer_name"],
                customer_phone=item["customer_phone"],
                reserved_date=reserved_date.isoformat(),
                reserved_time=item["reserved_time"],
                party_size=item["party_size"],
                special_requests=item.get("special_requests", ""),
                status=item["status"],
                idempotency_key=f"seed-{item['id']}",
                response_deadline=deadline,
                cancellation_deadline=reservation_dt - timedelta(hours=RESERVATION_CANCELLATION_HOURS),
                created_at=now - timedelta(minutes=5),
                updated_at=now - timedelta(minutes=5),
            )
        )
        db.add(
            ReservationStatusHistoryModel(
                id=f"f7-hist-{item['id']}-created",
                reservation_id=item["id"],
                from_state=None,
                to_state=item["status"],
                actor_id="f7-seed",
                actor_role="system",
                reason="Dữ liệu mẫu",
                created_at=now - timedelta(minutes=5),
            )
        )
        inserted_reservations += 1

    for item in payload.get("event_inquiries", []):
        if db.get(EventInquiryModel, item["id"]) is None:
            db.add(
                EventInquiryModel(
                    id=item["id"],
                    inquiry_code=item["inquiry_code"],
                    venue_id=item["venue_id"],
                    customer_id=item["customer_id"],
                    customer_name=item["customer_name"],
                    customer_phone=item["customer_phone"],
                    occasion=item["occasion"],
                    preferred_date=(
                        today + timedelta(days=item["day_offset"])
                    ).isoformat(),
                    party_size=item["party_size"],
                    budget_min_vnd=item["budget_min_vnd"],
                    budget_max_vnd=item["budget_max_vnd"],
                    special_needs=item.get("special_needs", ""),
                    status=item["status"],
                    last_message_preview=item.get("last_message_preview", ""),
                    created_at=now - timedelta(hours=2),
                    updated_at=now - timedelta(minutes=30),
                )
            )
            inserted_events += 1

    db.commit()
    return {
        "inserted_settings": inserted_settings,
        "inserted_reservations": inserted_reservations,
        "inserted_events": inserted_events,
        "inserted_blocked_slots": inserted_blocks,
    }


F8_FIXTURE_PATH = Path(__file__).parent / "fixtures" / "f8_promotions_fixture.json"
VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def seed_f8_promotions(db: Session, force_refresh: bool = False) -> dict[str, int]:
    """Idempotently seed F8 promotion fixtures with sample transparency metadata."""
    if not F8_FIXTURE_PATH.exists():
        return {"inserted_promotions": 0, "total_promotions": 0}
    payload = json.loads(F8_FIXTURE_PATH.read_text(encoding="utf-8"))
    sample_label = payload.get("sample_label", "Sample Data — PA5 F8 Fixture")
    if force_refresh:
        db.query(PromotionModerationAuditModel).delete()
        db.query(PromotionRevisionModel).delete()
        db.query(PromotionModel).delete()
        db.commit()

    now_utc = datetime.now(UTC)
    today_vn = now_utc.astimezone(VN_TZ).date()
    inserted = 0

    for item in payload.get("promotions", []):
        if db.get(PromotionModel, item["id"]) is not None:
            continue
        if db.get(VenueModel, item["venue_id"]) is None:
            continue

        start_date = today_vn + timedelta(days=int(item["start_day_offset"]))
        end_date = today_vn + timedelta(days=int(item["end_day_offset"]))
        starts_at = datetime.combine(start_date, time(0, 0), tzinfo=VN_TZ).astimezone(UTC)
        ends_at = datetime.combine(end_date, time(0, 0), tzinfo=VN_TZ).astimezone(UTC)

        status = item["status"]
        rev_id = f"{item['id']}-rev-1"
        created_by = item.get("created_by", "partner-demo")
        reviewed_by = item.get("reviewed_by")
        decision_reason = item.get("decision_reason", "")
        created_at = now_utc - timedelta(hours=3)
        submitted_at = now_utc - timedelta(hours=2) if status != "draft" else None
        reviewed_at = now_utc - timedelta(hours=1) if status in ("approved", "rejected") else None

        promo = PromotionModel(
            id=item["id"],
            venue_id=item["venue_id"],
            kind=item.get("kind", "promotion"),
            lifecycle_status=status,
            published_revision_id=rev_id if status == "approved" else None,
            latest_revision_id=rev_id,
            created_by=created_by,
            created_at=created_at,
            updated_at=reviewed_at or submitted_at or created_at,
            updated_by=reviewed_by or created_by,
            is_sample=True,
            sample_label=sample_label,
        )
        db.add(promo)
        db.flush()

        rev = PromotionRevisionModel(
            id=rev_id,
            promotion_id=item["id"],
            revision_number=1,
            kind=item.get("kind", "promotion"),
            title=item["title"],
            description=item.get("description", ""),
            discount_type=item.get("discount_type", "none"),
            discount_value=int(item.get("discount_value", 0)),
            conditions=item.get("conditions", ""),
            image_url=item.get("image_url", ""),
            starts_at=starts_at,
            ends_at=ends_at,
            status=status,
            submitted_by=created_by if submitted_at else None,
            submitted_at=submitted_at,
            reviewed_by=reviewed_by if reviewed_at else None,
            reviewed_at=reviewed_at,
            decision_reason=decision_reason,
            created_by=created_by,
            created_at=created_at,
            updated_at=reviewed_at or submitted_at or created_at,
        )
        db.add(rev)
        db.flush()

        db.add(
            PromotionModerationAuditModel(
                id=f"audit-{rev_id}-create",
                promotion_id=item["id"],
                revision_id=rev_id,
                revision_number=1,
                action="created_draft",
                from_status=None,
                to_status="draft",
                actor_id=created_by,
                actor_role="partner_staff",
                reason="Khởi tạo bản nháp",
                created_at=created_at,
            )
        )
        if submitted_at is not None:
            db.add(
                PromotionModerationAuditModel(
                    id=f"audit-{rev_id}-submit",
                    promotion_id=item["id"],
                    revision_id=rev_id,
                    revision_number=1,
                    action="submitted",
                    from_status="draft",
                    to_status="pending",
                    actor_id=created_by,
                    actor_role="partner_staff",
                    reason="",
                    created_at=submitted_at,
                )
            )
        if reviewed_at is not None and reviewed_by:
            db.add(
                PromotionModerationAuditModel(
                    id=f"audit-{rev_id}-review",
                    promotion_id=item["id"],
                    revision_id=rev_id,
                    revision_number=1,
                    action=status,
                    from_status="pending",
                    to_status=status,
                    actor_id=reviewed_by,
                    actor_role="administrator",
                    reason=decision_reason,
                    created_at=reviewed_at,
                )
            )
        inserted += 1

    db.commit()
    total = db.query(PromotionModel).count()
    return {"inserted_promotions": inserted, "total_promotions": total}


_F2_BACKFILL_BATCH_SIZE = 500


_F2_DEFAULT_REASONS = {
    "returned": "Vui lòng bổ sung ảnh bìa rõ nét, cập nhật số điện thoại liên hệ và mô tả không gian chi tiết hơn.",
    "rejected": "Hồ sơ chưa đáp ứng điều kiện vận hành tại thời điểm kiểm duyệt.",
}


def _backfill_f2_batch(db: Session, venue_ids: list[str], now_utc: datetime) -> int:
    """Create revision 1 plus audit rows for one batch of unlinked venues.

    Issues a fixed number of bulk statements per batch: one venue select, one
    existing-revision select, bulk revision and audit inserts, and two
    set-based venue updates.
    """
    venues = (
        db.query(VenueModel)
        .filter(VenueModel.id.in_(venue_ids))
        .filter(VenueModel.latest_revision_id.is_(None))
        .all()
    )
    rev_ids = [f"{venue.id}-rev-1" for venue in venues]
    existing_rev_ids = {
        rev_id
        for (rev_id,) in db.query(VenueRevisionModel.id)
        .filter(VenueRevisionModel.id.in_(rev_ids))
        .all()
    }

    revisions: list[VenueRevisionModel] = []
    audits: list[VenueModerationAuditModel] = []
    for venue in venues:
        rev_id = f"{venue.id}-rev-1"
        status = venue.status or "pending"
        if rev_id in existing_rev_ids:
            continue

        created_at = now_utc - timedelta(hours=4)
        submitted_at = now_utc - timedelta(hours=3) if status != "draft" else None
        reviewed_at = (
            now_utc - timedelta(hours=1)
            if status in ("approved", "returned", "rejected", "suspended")
            else None
        )
        decision_reason = _F2_DEFAULT_REASONS.get(status, "")
        owner = venue.owner_user_id or "seed"
        reviewer = "admin-seed" if reviewed_at is not None else None

        revisions.append(
            VenueRevisionModel(
                id=rev_id,
                venue_id=venue.id,
                revision_number=1,
                name=venue.name,
                tagline=venue.tagline,
                description=venue.description,
                address=venue.address,
                district=venue.district,
                city=venue.city,
                cuisine=venue.cuisine,
                price_range=venue.price_range,
                min_budget_vnd=venue.min_budget_vnd,
                max_budget_vnd=venue.max_budget_vnd,
                max_capacity=venue.max_capacity,
                cover_image=venue.cover_image,
                gallery_images=list(venue.gallery_images or []),
                amenities=list(venue.amenities or []),
                opening_hours=venue.opening_hours,
                contact_phone=venue.contact_phone,
                cancellation_policy=venue.cancellation_policy,
                status=status,
                submitted_by=owner if submitted_at else None,
                submitted_at=submitted_at,
                reviewed_by=reviewer,
                reviewed_at=reviewed_at,
                decision_reason=decision_reason,
                created_by=owner,
                created_at=created_at,
                updated_at=reviewed_at or submitted_at or created_at,
            )
        )
        audits.append(
            VenueModerationAuditModel(
                id=f"vaudit-{rev_id}-create",
                venue_id=venue.id,
                revision_id=rev_id,
                revision_number=1,
                action="created_draft",
                from_status=None,
                to_status="draft",
                actor_id=owner,
                actor_role="partner_staff",
                reason="Khởi tạo hồ sơ nhà hàng",
                created_at=created_at,
            )
        )
        if submitted_at is not None:
            audits.append(
                VenueModerationAuditModel(
                    id=f"vaudit-{rev_id}-submit",
                    venue_id=venue.id,
                    revision_id=rev_id,
                    revision_number=1,
                    action="submitted",
                    from_status="draft",
                    to_status="pending",
                    actor_id=owner,
                    actor_role="partner_staff",
                    reason="",
                    created_at=submitted_at,
                )
            )
        if reviewed_at is not None and reviewer is not None:
            audits.append(
                VenueModerationAuditModel(
                    id=f"vaudit-{rev_id}-review",
                    venue_id=venue.id,
                    revision_id=rev_id,
                    revision_number=1,
                    action=status,
                    from_status="pending",
                    to_status=status,
                    actor_id=reviewer,
                    actor_role="administrator",
                    reason=decision_reason,
                    created_at=reviewed_at,
                )
            )

    # Revisions must exist before the audits and venue links that reference them.
    db.add_all(revisions)
    db.flush()
    db.add_all(audits)
    db.flush()
    linked_ids = [venue.id for venue in venues]
    rev_id_expr = VenueModel.id.concat("-rev-1")
    db.execute(
        update(VenueModel)
        .where(VenueModel.id.in_(linked_ids))
        .values(latest_revision_id=rev_id_expr)
        .execution_options(synchronize_session=False)
    )
    db.execute(
        update(VenueModel)
        .where(VenueModel.id.in_(linked_ids))
        .where(VenueModel.status == "approved")
        .values(published_revision_id=rev_id_expr)
        .execution_options(synchronize_session=False)
    )
    return len(revisions)


def seed_f2_onboarding(db: Session, force_refresh: bool = False) -> dict[str, int]:
    """Idempotently backfill F2 venue revisions and audit logs for existing venues.

    Only venues still missing ``latest_revision_id`` are loaded, so steady-state
    startups stay cheap even with large venue tables. Inserts are committed in
    batches to avoid one giant transaction on remote PostgreSQL.
    """
    if force_refresh:
        db.query(VenueModerationAuditModel).delete()
        db.query(VenueRevisionModel).delete()
        for v in db.query(VenueModel).all():
            v.latest_revision_id = None
            v.published_revision_id = None
        db.commit()

    now_utc = datetime.now(UTC)
    created_revs = 0
    # Load only primary keys up front; full rows are fetched one batch at a
    # time so every batch costs a handful of round trips instead of several
    # per venue (which took hours against the remote production database).
    pending_ids = [
        venue_id
        for (venue_id,) in db.query(VenueModel.id)
        .filter(VenueModel.latest_revision_id.is_(None))
        .order_by(VenueModel.id.asc())
        .all()
    ]

    for start in range(0, len(pending_ids), _F2_BACKFILL_BATCH_SIZE):
        batch_ids = pending_ids[start : start + _F2_BACKFILL_BATCH_SIZE]
        created_revs += _backfill_f2_batch(db, batch_ids, now_utc)
        db.commit()

    db.commit()
    return {"backfilled_revisions": created_revs}


def seed_f1_accounts(db: Session) -> dict[str, int]:
    """Idempotently seed accounts for the 3 roles and partner venue memberships.

    In production (`DINEVINA_ENV=production` / `ENVIRONMENT=production`), accounts
    are only created when their explicit `SEED_*_PASSWORD` environment variable
    is configured so no default password is ever seeded in production.
    """
    env = (os.getenv("DINEVINA_ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
    is_prod = env in {"prod", "production"}
    dev_fallback = None if is_prod else "Demo12345"

    accounts = [
        {
            "id": "cust-demo-01",
            "email": "minhanh@dinevina.vn",
            "phone": "0901234567",
            "full_name": "Minh Anh",
            "role": "customer",
            "password": os.getenv("SEED_CUSTOMER_PASSWORD", "").strip() or dev_fallback,
            "venue_ids": [],
            "preferences": {
                "cuisines": ["Món Việt", "Hải sản"],
                "area": "Quận 1",
                "budget": "150K – 300K",
                "groupSize": "2 người",
            },
        },
        {
            "id": "seed-partner-001",
            "email": "partner@dinevina.vn",
            "phone": "0902345678",
            "full_name": "Quản lý Nhà hàng Demo",
            "role": "partner_staff",
            "password": os.getenv("SEED_PARTNER_PASSWORD", "").strip() or dev_fallback,
            "venue_ids": ["v-hcmc-001", "v-hcmc-002"],
            "preferences": {},
        },
        {
            "id": "seed-partner-002",
            "email": "partner2@dinevina.vn",
            "phone": "0903456789",
            "full_name": "Quản lý Nhà hàng 02",
            "role": "partner_staff",
            "password": os.getenv("SEED_PARTNER2_PASSWORD", "").strip() or dev_fallback,
            # Each seeded venue has exactly one seeded owner (issue #172).
            "venue_ids": ["v-hcmc-003"],
            "preferences": {},
        },
        {
            "id": "seed-admin-001",
            "email": "admin@dinevina.vn",
            "phone": "0904567890",
            "full_name": "Quản trị viên DineVina",
            "role": "administrator",
            "password": os.getenv("SEED_ADMIN_PASSWORD", "").strip() or dev_fallback,
            "venue_ids": [],
            "preferences": {},
        },
    ]

    now = datetime.now(UTC)
    created_users = 0
    created_memberships = 0

    for spec in accounts:
        user = db.query(UserModel).filter(UserModel.email == spec["email"]).first()
        if user is None:
            if not spec["password"]:
                continue
            user = UserModel(
                id=spec["id"],
                email=spec["email"],
                phone=spec["phone"],
                full_name=spec["full_name"],
                password_hash=hash_password(spec["password"]),
                role=spec["role"],
                status="active",
                preferences=dict(spec["preferences"]),
                failed_login_attempts=0,
                locked_until=None,
                token_version=1,
                created_at=now,
                updated_at=now,
            )
            db.add(user)
            db.flush()
            created_users += 1

        for venue_id in spec["venue_ids"]:
            if db.get(VenueModel, venue_id) is None:
                continue
            exists = (
                db.query(UserVenueMembershipModel)
                .filter(
                    UserVenueMembershipModel.user_id == user.id,
                    UserVenueMembershipModel.venue_id == venue_id,
                )
                .first()
            )
            if exists is None:
                db.add(
                    UserVenueMembershipModel(
                        id=f"uvm-{user.id}-{venue_id}"[:64],
                        user_id=user.id,
                        venue_id=venue_id,
                        role="owner",
                        created_at=now,
                    )
                )
                created_memberships += 1

    removed_memberships = _remove_retired_seed_memberships(db)

    db.commit()
    return {
        "created_users": created_users,
        "created_memberships": created_memberships,
        "removed_memberships": removed_memberships,
    }


# Seed memberships that older versions created and that no longer match the
# seed spec. Only these exact (user, venue) pairs owned by seed accounts are
# removed; memberships created by real users are never touched.
_RETIRED_SEED_MEMBERSHIPS: tuple[tuple[str, str], ...] = (
    ("seed-partner-002", "v-hcmc-002"),
)


def _remove_retired_seed_memberships(db: Session) -> int:
    removed = 0
    for user_id, venue_id in _RETIRED_SEED_MEMBERSHIPS:
        # (user_id, venue_id) is unique, so at most one row matches.
        retired = (
            db.query(UserVenueMembershipModel)
            .filter(
                UserVenueMembershipModel.user_id == user_id,
                UserVenueMembershipModel.venue_id == venue_id,
            )
            .first()
        )
        if retired is not None:
            db.delete(retired)
            removed += 1
    return removed
