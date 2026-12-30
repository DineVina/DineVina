from __future__ import annotations

import re
import unicodedata
from datetime import UTC, datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .auth import ActorContext
from .constants import (
    DEFAULT_PAGE_SIZE,
)
from .filter_taxonomy import resolve_amenity
from .models import (
    UserVenueMembershipModel,
    VenueModel,
    VenueModerationAuditModel,
    VenueRevisionModel,
)
from .schemas import (
    AdminVenueListResponse,
    PartnerVenueListResponse,
    StaffVenueOut,
    VenueApproveIn,
    VenueAuditOut,
    VenueReturnIn,
    VenueRevisionOut,
    VenueSubmitIn,
    VenueSuspendIn,
    VenueUpdateIn,
    VenueWriteIn,
)

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
PHONE_RE = re.compile(r"^[0-9+\-\s().]{8,32}$")
STATUS_SORT_ORDER = {
    "pending": 0,
    "returned": 1,
    "draft": 2,
    "approved": 3,
    "suspended": 4,
    "rejected": 5,
}

REQUIRED_FIELD_LABELS = {
    "name": "Tên nhà hàng",
    "description": "Mô tả",
    "address": "Địa chỉ",
    "district": "Quận",
    "cuisine": "Loại ẩm thực",
    "price_range": "Khoảng giá (min/max VNĐ > 0)",
    "max_capacity": "Sức chứa (> 0)",
    "opening_hours": "Giờ mở cửa",
    "contact_phone": "Số điện thoại hợp lệ",
    "cover_image": "Ảnh bìa",
}


def _api_error(status_code: int, code: str, message: str, **extra) -> None:
    detail = {"code": code, "message": message}
    detail.update(extra)
    raise HTTPException(status_code=status_code, detail=detail)


def _validate_amenities(db: Session, amenities: list[str], existing: list[str] | None = None) -> None:
    """Validate amenities against approved venue amenities.
    
    Only validates on update when existing amenities are provided.
    On create, allows any amenities to support initial venue onboarding.
    """
    if not amenities or existing is None:
        # Skip validation on create (existing is None) or empty amenities
        return
    
    approved = db.scalars(select(VenueModel.amenities).where(VenueModel.status == "approved"))
    available = [item for group in approved for item in (group or [])] + existing
    allowed = {resolved[0] for item in available if (resolved := resolve_amenity(item))}
    
    # Skip validation if no approved venues exist (fresh DB / test env)
    if not allowed:
        return
    
    if any((resolved := resolve_amenity(item)) is None or resolved[0] not in allowed for item in amenities):
        _api_error(422, "INVALID_AMENITY", "Vui lòng chọn tiện ích trong danh sách có sẵn.")


def _ensure_aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _format_vn(value: datetime) -> str:
    return _ensure_aware(value).astimezone(VN_TZ).strftime("%d/%m/%Y %H:%M")


def format_price_range(min_vnd: int, max_vnd: int, explicit: str = "") -> str:
    if explicit.strip():
        return explicit.strip()
    if min_vnd <= 0 and max_vnd <= 0:
        return ""

    def _short(val: int) -> str:
        if val >= 1_000_000:
            millions = val / 1_000_000
            return f"{millions:g}tr"
        if val >= 1000:
            return f"{round(val / 1000)}K"
        return f"{val}đ"

    if min_vnd > 0 and max_vnd > min_vnd:
        return f"{_short(min_vnd)} – {_short(max_vnd)}"
    target = max_vnd if max_vnd > 0 else min_vnd
    return f"Từ {_short(target)}"


def _slugify_venue(name: str, db: Session) -> str:
    normalized = unicodedata.normalize("NFKD", name.replace("đ", "d").replace("Đ", "D"))
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii").lower()
    base = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-") or "nha-hang"
    base = base[:180]
    candidate = f"{base}-{uuid4().hex[:6]}"
    while db.query(VenueModel.id).filter(VenueModel.slug == candidate).first() is not None:
        candidate = f"{base}-{uuid4().hex[:6]}"
    return candidate


def compute_missing_required_fields(
    *,
    name: str,
    description: str,
    address: str,
    district: str,
    cuisine: str,
    min_budget_vnd: int,
    max_budget_vnd: int,
    max_capacity: int,
    opening_hours: str,
    contact_phone: str,
    cover_image: str,
) -> list[str]:
    missing: list[str] = []
    if not name.strip():
        missing.append("name")
    if not description.strip():
        missing.append("description")
    if not address.strip():
        missing.append("address")
    if not district.strip():
        missing.append("district")
    if not cuisine.strip():
        missing.append("cuisine")
    if min_budget_vnd <= 0 or max_budget_vnd < min_budget_vnd:
        missing.append("price_range")
    if max_capacity <= 0:
        missing.append("max_capacity")
    if not opening_hours.strip():
        missing.append("opening_hours")
    if not contact_phone.strip() or not PHONE_RE.fullmatch(contact_phone.strip()):
        missing.append("contact_phone")
    if not cover_image.strip() or not cover_image.strip().startswith(
        ("https://", "http://", "/")
    ):
        missing.append("cover_image")
    return missing


def can_partner_access_venue(actor: ActorContext, venue: VenueModel) -> bool:
    return venue.id in actor.owned_venue_ids


def ensure_strict_partner_venue_access(actor: ActorContext, venue: VenueModel) -> None:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "Chỉ tài khoản đối tác mới có quyền thao tác hồ sơ nhà hàng.",
        )
    if not can_partner_access_venue(actor, venue):
        _api_error(
            403,
            "VENUE_ACCESS_DENIED",
            "Bạn không có quyền truy cập hoặc chỉnh sửa nhà hàng này.",
            venue_id=venue.id,
        )


def _get_venue_loaded_or_404(
    db: Session, venue_id: str, *, lock: bool = False
) -> VenueModel:
    stmt = (
        select(VenueModel)
        .options(
            selectinload(VenueModel.revisions),
            selectinload(VenueModel.onboarding_audits),
        )
        .where(VenueModel.id == venue_id)
    )
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    venue = db.scalars(stmt).first()
    if venue is None:
        _api_error(
            404,
            "VENUE_NOT_FOUND",
            "Không tìm thấy hồ sơ nhà hàng.",
            venue_id=venue_id,
        )
    assert venue is not None
    return venue


def _ensure_initial_revision(db: Session, venue: VenueModel) -> VenueRevisionModel:
    if venue.revisions:
        revs = sorted(venue.revisions, key=lambda r: r.revision_number)
        return revs[-1]
    now_utc = datetime.now(UTC)
    rev_id = f"{venue.id}-rev-1"
    rev = VenueRevisionModel(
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
        status=venue.status or "draft",
        created_by=venue.created_by or "system",
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(rev)
    db.flush()
    venue.latest_revision_id = rev_id
    if venue.status == "approved":
        venue.published_revision_id = rev_id
    db.commit()
    return rev


def _serialize_revision(rev: VenueRevisionModel) -> VenueRevisionOut:
    missing = compute_missing_required_fields(
        name=rev.name,
        description=rev.description,
        address=rev.address,
        district=rev.district,
        cuisine=rev.cuisine,
        min_budget_vnd=rev.min_budget_vnd,
        max_budget_vnd=rev.max_budget_vnd,
        max_capacity=rev.max_capacity,
        opening_hours=rev.opening_hours,
        contact_phone=rev.contact_phone,
        cover_image=rev.cover_image,
    )
    return VenueRevisionOut(
        id=rev.id,
        venue_id=rev.venue_id,
        revision_number=rev.revision_number,
        name=rev.name,
        tagline=rev.tagline,
        description=rev.description,
        address=rev.address,
        district=rev.district,
        city=rev.city,
        cuisine=rev.cuisine,
        price_range=format_price_range(rev.min_budget_vnd, rev.max_budget_vnd, rev.price_range),
        min_budget_vnd=rev.min_budget_vnd,
        max_budget_vnd=rev.max_budget_vnd,
        max_capacity=rev.max_capacity,
        cover_image=rev.cover_image,
        gallery_images=list(rev.gallery_images or []),
        amenities=list(rev.amenities or []),
        opening_hours=rev.opening_hours,
        contact_phone=rev.contact_phone,
        cancellation_policy=rev.cancellation_policy,
        status=rev.status,
        submitted_by=rev.submitted_by,
        submitted_at=_ensure_aware(rev.submitted_at) if rev.submitted_at else None,
        submitted_at_vn=_format_vn(rev.submitted_at) if rev.submitted_at else None,
        reviewed_by=rev.reviewed_by,
        reviewed_at=_ensure_aware(rev.reviewed_at) if rev.reviewed_at else None,
        reviewed_at_vn=_format_vn(rev.reviewed_at) if rev.reviewed_at else None,
        decision_reason=rev.decision_reason,
        missing_required_fields=missing,
        created_by=rev.created_by,
        created_at=_ensure_aware(rev.created_at),
        updated_at=_ensure_aware(rev.updated_at),
    )


def _serialize_audit(audit: VenueModerationAuditModel) -> VenueAuditOut:
    return VenueAuditOut(
        id=audit.id,
        revision_id=audit.revision_id,
        revision_number=audit.revision_number,
        action=audit.action,
        from_status=audit.from_status,
        to_status=audit.to_status,
        actor_id=audit.actor_id,
        actor_role=audit.actor_role,
        reason=audit.reason,
        created_at=_ensure_aware(audit.created_at),
        created_at_vn=_format_vn(audit.created_at),
    )


def _serialize_staff_venue(db: Session, venue: VenueModel) -> StaffVenueOut:
    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue.id)

    revisions = sorted(venue.revisions, key=lambda r: r.revision_number)
    rev_by_id = {r.id: r for r in revisions}
    latest_rev = rev_by_id.get(venue.latest_revision_id or "") or revisions[-1]
    published_rev = (
        rev_by_id.get(venue.published_revision_id)
        if venue.published_revision_id
        else None
    )
    audits = sorted(venue.onboarding_audits, key=lambda a: a.created_at)
    lifecycle_status = (
        "suspended"
        if venue.status == "suspended"
        else latest_rev.status
    )

    return StaffVenueOut(
        id=venue.id,
        slug=venue.slug,
        owner_user_id=venue.owner_user_id,
        published_status=venue.status,
        lifecycle_status=lifecycle_status,
        is_public=venue.status == "approved",
        has_published_version=published_rev is not None and venue.status == "approved",
        published_revision=_serialize_revision(published_rev) if published_rev else None,
        latest_revision=_serialize_revision(latest_rev),
        revisions=[_serialize_revision(r) for r in revisions],
        audits=[_serialize_audit(a) for a in audits],
        created_by=venue.created_by,
        created_at=_ensure_aware(venue.created_at),
        updated_at=_ensure_aware(venue.updated_at),
        updated_by=venue.updated_by,
        is_sample=venue.is_sample,
        sample_label=venue.sample_label,
    )


def _record_audit(
    db: Session,
    *,
    venue_id: str,
    revision: VenueRevisionModel,
    action: str,
    from_status: str | None,
    to_status: str,
    actor: ActorContext,
    reason: str = "",
    created_at: datetime,
) -> None:
    db.add(
        VenueModerationAuditModel(
            id=f"vaudit-{uuid4().hex[:12]}",
            venue_id=venue_id,
            revision_id=revision.id,
            revision_number=revision.revision_number,
            action=action,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.user_id,
            actor_role=actor.role,
            reason=reason,
            created_at=created_at,
        )
    )


def _apply_revision_to_venue(venue: VenueModel, rev: VenueRevisionModel) -> None:
    venue.name = rev.name
    venue.tagline = rev.tagline
    venue.description = rev.description
    venue.address = rev.address
    venue.district = rev.district
    venue.city = rev.city
    venue.cuisine = rev.cuisine
    venue.price_range = format_price_range(
        rev.min_budget_vnd, rev.max_budget_vnd, rev.price_range
    )
    venue.min_budget_vnd = rev.min_budget_vnd
    venue.max_budget_vnd = rev.max_budget_vnd
    venue.max_capacity = rev.max_capacity
    venue.cover_image = rev.cover_image
    venue.gallery_images = list(rev.gallery_images or [])
    venue.amenities = list(rev.amenities or [])
    venue.opening_hours = rev.opening_hours
    venue.contact_phone = rev.contact_phone
    venue.cancellation_policy = rev.cancellation_policy


def list_partner_venues(
    db: Session,
    actor: ActorContext,
    status_filter: str | None = None,
) -> PartnerVenueListResponse:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "Chỉ tài khoản đối tác mới có quyền xem danh sách hồ sơ nhà hàng.",
        )


    stmt = (
        select(VenueModel)
        .options(
            selectinload(VenueModel.revisions),
            selectinload(VenueModel.onboarding_audits),
        )
        .where(VenueModel.id.in_(sorted(actor.owned_venue_ids)))
        .order_by(VenueModel.updated_at.desc(), VenueModel.id.asc())
    )
    venues = list(db.scalars(stmt).all())

    items = [_serialize_staff_venue(db, v) for v in venues]
    if status_filter and status_filter not in ("all", ""):
        items = [item for item in items if item.lifecycle_status == status_filter]
    return PartnerVenueListResponse(total=len(items), items=items)


def get_partner_venue_detail(
    db: Session, actor: ActorContext, venue_id: str
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id)
    ensure_strict_partner_venue_access(actor, venue)
    return _serialize_staff_venue(db, venue)


def create_partner_venue_draft(
    db: Session, actor: ActorContext, payload: VenueWriteIn
) -> StaffVenueOut:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "Chỉ tài khoản đối tác mới có quyền tạo hồ sơ nhà hàng.",
        )

    _validate_amenities(db, payload.amenities)

    now_utc = datetime.now(UTC)
    venue_id = f"v-onboard-{uuid4().hex[:8]}"
    rev_id = f"{venue_id}-rev-1"
    slug = _slugify_venue(payload.name, db)
    formatted_price = format_price_range(
        payload.min_budget_vnd, payload.max_budget_vnd, payload.price_range
    )

    venue = VenueModel(
        id=venue_id,
        name=payload.name,
        slug=slug,
        tagline=payload.tagline,
        description=payload.description,
        address=payload.address,
        district=payload.district,
        city=payload.city,
        cuisine=payload.cuisine,
        price_range=formatted_price,
        min_budget_vnd=payload.min_budget_vnd,
        max_budget_vnd=payload.max_budget_vnd,
        max_capacity=payload.max_capacity,
        rating=4.5,
        review_count=0,
        cover_image=payload.cover_image,
        gallery_images=list(payload.gallery_images),
        amenities=list(payload.amenities),
        opening_hours=payload.opening_hours,
        contact_phone=payload.contact_phone,
        cancellation_policy=payload.cancellation_policy,
        available_slots=[],
        status="draft",
        owner_user_id=actor.user_id,
        published_revision_id=None,
        latest_revision_id=rev_id,
        created_by=actor.user_id,
        updated_by=actor.user_id,
        created_at=now_utc,
        updated_at=now_utc,
        is_sample=False,
        sample_label="",
    )
    rev = VenueRevisionModel(
        id=rev_id,
        venue_id=venue_id,
        revision_number=1,
        name=payload.name,
        tagline=payload.tagline,
        description=payload.description,
        address=payload.address,
        district=payload.district,
        city=payload.city,
        cuisine=payload.cuisine,
        price_range=formatted_price,
        min_budget_vnd=payload.min_budget_vnd,
        max_budget_vnd=payload.max_budget_vnd,
        max_capacity=payload.max_capacity,
        cover_image=payload.cover_image,
        gallery_images=list(payload.gallery_images),
        amenities=list(payload.amenities),
        opening_hours=payload.opening_hours,
        contact_phone=payload.contact_phone,
        cancellation_policy=payload.cancellation_policy,
        status="draft",
        created_by=actor.user_id,
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(venue)
    db.flush()
    db.add(rev)
    db.flush()
    db.add(
        UserVenueMembershipModel(
            id=f"uvm-{uuid4().hex}",
            user_id=actor.user_id,
            venue_id=venue_id,
            role="owner",
            created_at=now_utc,
        )
    )
    _record_audit(
        db,
        venue_id=venue_id,
        revision=rev,
        action="created_draft",
        from_status=None,
        to_status="draft",
        actor=actor,
        reason="",
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue_id)
    return _serialize_staff_venue(db, loaded)


def update_partner_venue_draft(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: VenueUpdateIn,
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id, lock=True)
    ensure_strict_partner_venue_access(actor, venue)
    if venue.status in ("rejected", "suspended"):
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Nhà hàng đang tạm ngưng hoặc đã bị từ chối nên không thể chỉnh sửa trực tiếp.",
            venue_id=venue_id,
            status=venue.status,
        )

    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue_id, lock=True)

    revisions = sorted(venue.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    if (
        payload.expected_revision is not None
        and latest.revision_number != payload.expected_revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Hồ sơ nhà hàng vừa được cập nhật ở phiên làm việc khác. Vui lòng tải lại.",
            venue_id=venue_id,
            current_revision=latest.revision_number,
            expected_revision=payload.expected_revision,
        )

    _validate_amenities(db, payload.amenities, latest.amenities)

    now_utc = datetime.now(UTC)
    price_label = payload.price_range.strip()
    # The edit form can send the previous generated label along with new budgets.
    previous_generated_label = format_price_range(latest.min_budget_vnd, latest.max_budget_vnd)
    if price_label == latest.price_range == previous_generated_label:
        price_label = ""
    formatted_price = format_price_range(
        payload.min_budget_vnd, payload.max_budget_vnd, price_label
    )
    venue.updated_at = now_utc
    venue.updated_by = actor.user_id

    if latest.status == "draft":
        latest.name = payload.name
        latest.tagline = payload.tagline
        latest.description = payload.description
        latest.address = payload.address
        latest.district = payload.district
        latest.city = payload.city
        latest.cuisine = payload.cuisine
        latest.price_range = formatted_price
        latest.min_budget_vnd = payload.min_budget_vnd
        latest.max_budget_vnd = payload.max_budget_vnd
        latest.max_capacity = payload.max_capacity
        latest.cover_image = payload.cover_image
        latest.gallery_images = list(payload.gallery_images)
        latest.amenities = list(payload.amenities)
        latest.opening_hours = payload.opening_hours
        latest.contact_phone = payload.contact_phone
        latest.cancellation_policy = payload.cancellation_policy
        latest.updated_at = now_utc

        if venue.published_revision_id is None and venue.status != "approved":
            _apply_revision_to_venue(venue, latest)
            venue.status = "draft"

        _record_audit(
            db,
            venue_id=venue.id,
            revision=latest,
            action="edited_draft",
            from_status="draft",
            to_status="draft",
            actor=actor,
            reason="",
            created_at=now_utc,
        )
    else:
        prior_status = latest.status
        if prior_status == "pending":
            latest.status = "superseded"
            latest.updated_at = now_utc

        next_num = latest.revision_number + 1
        new_rev_id = f"{venue.id}-rev-{next_num}"
        new_rev = VenueRevisionModel(
            id=new_rev_id,
            venue_id=venue.id,
            revision_number=next_num,
            name=payload.name,
            tagline=payload.tagline,
            description=payload.description,
            address=payload.address,
            district=payload.district,
            city=payload.city,
            cuisine=payload.cuisine,
            price_range=formatted_price,
            min_budget_vnd=payload.min_budget_vnd,
            max_budget_vnd=payload.max_budget_vnd,
            max_capacity=payload.max_capacity,
            cover_image=payload.cover_image,
            gallery_images=list(payload.gallery_images),
            amenities=list(payload.amenities),
            opening_hours=payload.opening_hours,
            contact_phone=payload.contact_phone,
            cancellation_policy=payload.cancellation_policy,
            status="draft",
            created_by=actor.user_id,
            created_at=now_utc,
            updated_at=now_utc,
        )
        db.add(new_rev)
        db.flush()
        venue.latest_revision_id = new_rev_id
        # Keep published snapshot intact if venue is already approved
        if venue.published_revision_id is None and venue.status != "approved":
            _apply_revision_to_venue(venue, new_rev)
            venue.status = "draft"

        _record_audit(
            db,
            venue_id=venue.id,
            revision=new_rev,
            action="created_draft",
            from_status=prior_status,
            to_status="draft",
            actor=actor,
            reason="Chỉnh sửa hồ sơ để chuẩn bị gửi duyệt",
            created_at=now_utc,
        )

    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue.id)
    return _serialize_staff_venue(db, loaded)


def submit_partner_venue(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: VenueSubmitIn | None = None,
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id, lock=True)
    ensure_strict_partner_venue_access(actor, venue)
    if venue.status in ("rejected", "suspended"):
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Nhà hàng đang tạm ngưng hoặc đã bị từ chối nên không thể gửi duyệt.",
            venue_id=venue_id,
            status=venue.status,
        )

    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue_id, lock=True)

    revisions = sorted(venue.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    if (
        payload is not None
        and payload.expected_revision is not None
        and latest.revision_number != payload.expected_revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Phiên bản hồ sơ đã thay đổi. Vui lòng tải lại trước khi gửi duyệt.",
            venue_id=venue_id,
            current_revision=latest.revision_number,
            expected_revision=payload.expected_revision,
        )
    if latest.status != "draft":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Chỉ hồ sơ ở trạng thái Bản nháp (draft) mới có thể gửi duyệt.",
            venue_id=venue_id,
            current_status=latest.status,
        )

    missing = compute_missing_required_fields(
        name=latest.name,
        description=latest.description,
        address=latest.address,
        district=latest.district,
        cuisine=latest.cuisine,
        min_budget_vnd=latest.min_budget_vnd,
        max_budget_vnd=latest.max_budget_vnd,
        max_capacity=latest.max_capacity,
        opening_hours=latest.opening_hours,
        contact_phone=latest.contact_phone,
        cover_image=latest.cover_image,
    )
    if missing:
        labels = [REQUIRED_FIELD_LABELS.get(f, f) for f in missing]
        _api_error(
            422,
            "INCOMPLETE_VENUE_PROFILE",
            f"Vui lòng điền đầy đủ các trường bắt buộc trước khi gửi duyệt: {', '.join(labels)}.",
            missing_fields=missing,
        )

    now_utc = datetime.now(UTC)
    latest.status = "pending"
    latest.submitted_by = actor.user_id
    latest.submitted_at = now_utc
    latest.updated_at = now_utc
    if venue.published_revision_id is None and venue.status != "approved":
        venue.status = "pending"
    venue.updated_at = now_utc
    venue.updated_by = actor.user_id

    _record_audit(
        db,
        venue_id=venue.id,
        revision=latest,
        action="submitted",
        from_status="draft",
        to_status="pending",
        actor=actor,
        reason="",
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue.id)
    return _serialize_staff_venue(db, loaded)


def admin_list_venues(
    db: Session,
    *,
    status_filter: str | None = None,
    district: str | None = None,
    q: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> AdminVenueListResponse:
    stmt = (
        select(VenueModel)
        .options(
            selectinload(VenueModel.revisions),
            selectinload(VenueModel.onboarding_audits),
        )
        .order_by(VenueModel.updated_at.desc(), VenueModel.id.asc())
    )
    all_venues = list(db.scalars(stmt).all())
    all_serialized = [_serialize_staff_venue(db, v) for v in all_venues]

    pending_count = sum(1 for v in all_serialized if v.lifecycle_status == "pending")
    returned_count = sum(1 for v in all_serialized if v.lifecycle_status == "returned")
    approved_count = sum(1 for v in all_serialized if v.lifecycle_status == "approved")
    draft_count = sum(1 for v in all_serialized if v.lifecycle_status == "draft")

    filtered = all_serialized
    if status_filter and status_filter not in ("all", ""):
        filtered = [v for v in filtered if v.lifecycle_status == status_filter]
    if district and district.strip() and district.strip().lower() not in ("all", "tat-ca"):
        needle_d = district.strip().lower()
        filtered = [
            v for v in filtered if needle_d in v.latest_revision.district.lower()
        ]
    if q and q.strip():
        needle = q.strip().lower()
        filtered = [
            v
            for v in filtered
            if needle in v.latest_revision.name.lower()
            or needle in v.latest_revision.address.lower()
            or needle in v.latest_revision.district.lower()
            or needle in v.latest_revision.cuisine.lower()
            or needle in v.owner_user_id.lower()
        ]

    filtered.sort(
        key=lambda item: (
            STATUS_SORT_ORDER.get(item.lifecycle_status, 9),
            -item.updated_at.timestamp(),
            item.id,
        )
    )

    total = len(filtered)
    start_idx = (page - 1) * page_size
    paged = filtered[start_idx : start_idx + page_size]

    return AdminVenueListResponse(
        total=total,
        page=page,
        page_size=page_size,
        pending_count=pending_count,
        returned_count=returned_count,
        approved_count=approved_count,
        draft_count=draft_count,
        items=paged,
    )


def admin_get_venue(db: Session, venue_id: str) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id)
    return _serialize_staff_venue(db, venue)


def _resolve_target_pending_revision(
    venue: VenueModel,
    *,
    revision_id: str | None,
    expected_revision: int | None,
) -> VenueRevisionModel:
    if venue.status in ("suspended", "rejected"):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Nhà hàng đã bị tạm ngưng hoặc từ chối; không thể duyệt/trả lại hồ sơ này.",
            venue_id=venue.id,
            status=venue.status,
        )
    revisions = sorted(venue.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]

    if revision_id:
        target = next((r for r in revisions if r.id == revision_id), None)
        if target is None:
            _api_error(
                404,
                "REVISION_NOT_FOUND",
                "Không tìm thấy phiên bản hồ sơ cần kiểm duyệt.",
                venue_id=venue.id,
                revision_id=revision_id,
            )
        assert target is not None
        if target.id != latest.id or target.status != "pending":
            _api_error(
                409,
                "REVISION_CONFLICT",
                "Phiên bản hồ sơ này đã được xử lý hoặc có bản cập nhật mới hơn.",
                venue_id=venue.id,
                requested_revision=target.revision_number,
                current_revision=latest.revision_number,
                current_status=latest.status,
            )
    else:
        target = latest

    if expected_revision is not None and target.revision_number != expected_revision:
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Phiên bản hồ sơ đã thay đổi. Vui lòng tải lại hàng chờ duyệt.",
            venue_id=venue.id,
            expected_revision=expected_revision,
            current_revision=target.revision_number,
        )

    if target.status != "pending":
        _api_error(
            409,
            "REVISION_CONFLICT",
            f"Chỉ có thể kiểm duyệt hồ sơ đang chờ duyệt (trạng thái hiện tại: {target.status}).",
            venue_id=venue.id,
            current_status=target.status,
            current_revision=target.revision_number,
        )
    return target


def admin_approve_venue(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: VenueApproveIn | None = None,
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id, lock=True)
    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue_id, lock=True)

    target = _resolve_target_pending_revision(
        venue,
        revision_id=payload.revision_id if payload else None,
        expected_revision=payload.expected_revision if payload else None,
    )

    missing = compute_missing_required_fields(
        name=target.name,
        description=target.description,
        address=target.address,
        district=target.district,
        cuisine=target.cuisine,
        min_budget_vnd=target.min_budget_vnd,
        max_budget_vnd=target.max_budget_vnd,
        max_capacity=target.max_capacity,
        opening_hours=target.opening_hours,
        contact_phone=target.contact_phone,
        cover_image=target.cover_image,
    )
    if missing:
        labels = [REQUIRED_FIELD_LABELS.get(f, f) for f in missing]
        _api_error(
            422,
            "INCOMPLETE_VENUE_PROFILE",
            f"Hồ sơ thiếu thông tin bắt buộc nên không thể duyệt: {', '.join(labels)}.",
            missing_fields=missing,
        )

    now_utc = datetime.now(UTC)
    note = payload.note.strip() if payload and payload.note else ""

    for rev in venue.revisions:
        if rev.id != target.id and rev.status == "approved":
            rev.status = "superseded"
            rev.updated_at = now_utc

    target.status = "approved"
    target.reviewed_by = actor.user_id
    target.reviewed_at = now_utc
    target.decision_reason = note
    target.updated_at = now_utc

    _apply_revision_to_venue(venue, target)
    venue.status = "approved"
    venue.published_revision_id = target.id
    venue.latest_revision_id = target.id
    venue.updated_by = actor.user_id
    venue.updated_at = now_utc

    _record_audit(
        db,
        venue_id=venue.id,
        revision=target,
        action="approved",
        from_status="pending",
        to_status="approved",
        actor=actor,
        reason=note,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue.id)
    return _serialize_staff_venue(db, loaded)


def admin_return_venue(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: VenueReturnIn,
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id, lock=True)
    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue_id, lock=True)

    target = _resolve_target_pending_revision(
        venue,
        revision_id=payload.revision_id,
        expected_revision=payload.expected_revision,
    )

    now_utc = datetime.now(UTC)
    target.status = "returned"
    target.reviewed_by = actor.user_id
    target.reviewed_at = now_utc
    target.decision_reason = payload.reason
    target.updated_at = now_utc

    if venue.published_revision_id is None and venue.status != "approved":
        venue.status = "returned"
    venue.updated_by = actor.user_id
    venue.updated_at = now_utc

    _record_audit(
        db,
        venue_id=venue.id,
        revision=target,
        action="returned",
        from_status="pending",
        to_status="returned",
        actor=actor,
        reason=payload.reason,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue.id)
    return _serialize_staff_venue(db, loaded)


def admin_suspend_venue(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: VenueSuspendIn,
) -> StaffVenueOut:
    venue = _get_venue_loaded_or_404(db, venue_id, lock=True)
    if not venue.revisions:
        _ensure_initial_revision(db, venue)
        venue = _get_venue_loaded_or_404(db, venue_id, lock=True)

    if venue.status == "suspended":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Nhà hàng đã ở trạng thái tạm ngưng.",
            venue_id=venue.id,
        )

    revisions = sorted(venue.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    now_utc = datetime.now(UTC)
    prev_status = venue.status

    venue.status = "suspended"
    venue.published_revision_id = None
    venue.updated_by = actor.user_id
    venue.updated_at = now_utc

    if latest.status in ("draft", "pending"):
        latest.status = "superseded"
    latest.reviewed_by = actor.user_id
    latest.reviewed_at = now_utc
    latest.decision_reason = payload.reason
    latest.updated_at = now_utc

    _record_audit(
        db,
        venue_id=venue.id,
        revision=latest,
        action="suspended",
        from_status=prev_status,
        to_status="suspended",
        actor=actor,
        reason=payload.reason,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_venue_loaded_or_404(db, venue.id)
    return _serialize_staff_venue(db, loaded)
