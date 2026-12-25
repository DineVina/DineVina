from __future__ import annotations

import re
from datetime import UTC, date, datetime, time, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .auth import ActorContext
from .availability_service import get_venue_or_404
from .constants import (
    DEFAULT_PAGE_SIZE,
)
from .models import (
    PromotionModel,
    PromotionModerationAuditModel,
    PromotionRevisionModel,
    VenueModel,
)
from .schemas import (
    AdminPromotionListResponse,
    PartnerPromotionListResponse,
    PromotionApproveIn,
    PromotionAuditOut,
    PromotionRejectIn,
    PromotionRevisionOut,
    PromotionSubmitIn,
    PromotionSuspendIn,
    PromotionUpdateIn,
    PromotionWithdrawIn,
    PromotionWriteIn,
    PublicPromotionListResponse,
    PublicPromotionOut,
    StaffPromotionOut,
)

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
DATE_ONLY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _api_error(status_code: int, code: str, message: str, **extra) -> None:
    detail = {"code": code, "message": message}
    detail.update(extra)
    raise HTTPException(status_code=status_code, detail=detail)


def _ensure_aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _format_vn(value: datetime) -> str:
    return _ensure_aware(value).astimezone(VN_TZ).strftime("%d/%m/%Y %H:%M")


def format_discount_label(discount_type: str, discount_value: int) -> str:
    if discount_type == "percent" and discount_value > 0:
        return f"Giảm {discount_value}%"
    if discount_type == "amount_vnd" and discount_value > 0:
        formatted = f"{discount_value:,}".replace(",", ".")
        return f"Giảm {formatted}đ"
    return ""


def _parse_vn_boundary(raw: str, *, is_end: bool) -> datetime:
    cleaned = raw.strip()
    if not cleaned:
        _api_error(
            422,
            "VALIDATION_ERROR",
            "Thời gian bắt đầu và kết thúc không được để trống.",
        )
    if DATE_ONLY_RE.fullmatch(cleaned):
        try:
            parsed_date = date.fromisoformat(cleaned)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "Ngày không hợp lệ (định dạng YYYY-MM-DD).",
                },
            ) from exc
        if is_end:
            parsed_date = parsed_date + timedelta(days=1)
        return datetime.combine(parsed_date, time(0, 0), tzinfo=VN_TZ).astimezone(UTC)

    normalized = f"{cleaned[:-1]}+00:00" if cleaned.endswith("Z") else cleaned
    try:
        parsed_dt = datetime.fromisoformat(normalized)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "VALIDATION_ERROR",
                "message": "Thời gian phải theo định dạng YYYY-MM-DD hoặc ISO-8601.",
            },
        ) from exc

    if parsed_dt.tzinfo is None:
        parsed_dt = parsed_dt.replace(tzinfo=VN_TZ)
    return parsed_dt.astimezone(UTC)


def parse_validity_window(starts_raw: str, ends_raw: str) -> tuple[datetime, datetime]:
    starts_clean = starts_raw.strip()
    ends_clean = ends_raw.strip()
    if DATE_ONLY_RE.fullmatch(starts_clean) and DATE_ONLY_RE.fullmatch(ends_clean):
        try:
            start_d = date.fromisoformat(starts_clean)
            end_d = date.fromisoformat(ends_clean)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "Ngày bắt đầu hoặc kết thúc không hợp lệ.",
                },
            ) from exc
        if end_d <= start_d:
            _api_error(
                422,
                "INVALID_DATE_RANGE",
                "Ngày kết thúc phải sau ngày bắt đầu.",
            )
    starts_at = _parse_vn_boundary(starts_clean, is_end=False)
    ends_at = _parse_vn_boundary(ends_clean, is_end=True)
    if ends_at <= starts_at:
        _api_error(
            422,
            "INVALID_DATE_RANGE",
            "Thời điểm kết thúc phải sau thời điểm bắt đầu.",
        )
    return starts_at, ends_at


def _validity_state(
    starts_at: datetime, ends_at: datetime, now_utc: datetime
) -> str:
    start_aware = _ensure_aware(starts_at)
    end_aware = _ensure_aware(ends_at)
    if now_utc < start_aware:
        return "upcoming"
    if now_utc >= end_aware:
        return "expired"
    return "active"


def ensure_strict_partner_promotion_access(actor: ActorContext, venue_id: str) -> None:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "Chỉ tài khoản đối tác mới có quyền quản lý khuyến mãi nhà hàng.",
        )
    if venue_id not in actor.owned_venue_ids:
        _api_error(
            403,
            "VENUE_ACCESS_DENIED",
            "Bạn không có quyền quản lý khuyến mãi của nhà hàng này.",
            venue_id=venue_id,
        )


def _serialize_revision(
    rev: PromotionRevisionModel, now_utc: datetime
) -> PromotionRevisionOut:
    starts_aware = _ensure_aware(rev.starts_at)
    ends_aware = _ensure_aware(rev.ends_at)
    return PromotionRevisionOut(
        id=rev.id,
        promotion_id=rev.promotion_id,
        revision_number=rev.revision_number,
        kind=rev.kind,
        title=rev.title,
        description=rev.description,
        discount_type=rev.discount_type,
        discount_value=rev.discount_value,
        discount_label=format_discount_label(rev.discount_type, rev.discount_value),
        conditions=rev.conditions,
        image_url=rev.image_url,
        starts_at=starts_aware,
        ends_at=ends_aware,
        starts_at_vn=_format_vn(starts_aware),
        ends_at_vn=_format_vn(ends_aware),
        status=rev.status,
        validity_state=_validity_state(starts_aware, ends_aware, now_utc),  # type: ignore[arg-type]
        submitted_by=rev.submitted_by,
        submitted_at=_ensure_aware(rev.submitted_at) if rev.submitted_at else None,
        reviewed_by=rev.reviewed_by,
        reviewed_at=_ensure_aware(rev.reviewed_at) if rev.reviewed_at else None,
        decision_reason=rev.decision_reason,
        created_by=rev.created_by,
        created_at=_ensure_aware(rev.created_at),
        updated_at=_ensure_aware(rev.updated_at),
    )


def _serialize_public_promotion(
    promo: PromotionModel,
    rev: PromotionRevisionModel,
    venue: VenueModel,
) -> PublicPromotionOut:
    starts_aware = _ensure_aware(rev.starts_at)
    ends_aware = _ensure_aware(rev.ends_at)
    return PublicPromotionOut(
        id=promo.id,
        venue_id=venue.id,
        venue_name=venue.name,
        venue_slug=venue.slug,
        venue_district=venue.district,
        venue_cuisine=venue.cuisine,
        venue_cover_image=venue.cover_image,
        revision_id=rev.id,
        revision_number=rev.revision_number,
        kind=rev.kind,  # type: ignore[arg-type]
        title=rev.title,
        description=rev.description,
        discount_type=rev.discount_type,  # type: ignore[arg-type]
        discount_value=rev.discount_value,
        discount_label=format_discount_label(rev.discount_type, rev.discount_value),
        conditions=rev.conditions,
        image_url=rev.image_url or venue.cover_image,
        starts_at=starts_aware,
        ends_at=ends_aware,
        starts_at_vn=_format_vn(starts_aware),
        ends_at_vn=_format_vn(ends_aware),
        is_sample=promo.is_sample,
        sample_label=promo.sample_label,
    )


def _is_promotion_public_active(
    promo: PromotionModel,
    published_rev: PromotionRevisionModel | None,
    venue: VenueModel,
    now_utc: datetime,
) -> bool:
    if promo.lifecycle_status in ("withdrawn", "suspended"):
        return False
    if venue.status != "approved":
        return False
    if published_rev is None or published_rev.status != "approved":
        return False
    return _validity_state(published_rev.starts_at, published_rev.ends_at, now_utc) == "active"


def _serialize_staff_promotion(
    promo: PromotionModel, now_utc: datetime
) -> StaffPromotionOut:
    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    rev_by_id = {r.id: r for r in revisions}
    latest_rev = rev_by_id.get(promo.latest_revision_id or "") or revisions[-1]
    published_rev = (
        rev_by_id.get(promo.published_revision_id)
        if promo.published_revision_id
        else None
    )
    venue = promo.venue
    audits = sorted(promo.audits, key=lambda a: a.created_at)
    return StaffPromotionOut(
        id=promo.id,
        venue_id=promo.venue_id,
        venue_name=venue.name,
        venue_status=venue.status,
        kind=promo.kind,
        lifecycle_status=promo.lifecycle_status,
        has_published_version=published_rev is not None,
        is_public_active=_is_promotion_public_active(
            promo, published_rev, venue, now_utc
        ),
        published_revision=(
            _serialize_revision(published_rev, now_utc) if published_rev else None
        ),
        latest_revision=_serialize_revision(latest_rev, now_utc),
        revisions=[_serialize_revision(r, now_utc) for r in revisions],
        audits=[PromotionAuditOut.model_validate(a) for a in audits],
        created_by=promo.created_by,
        created_at=_ensure_aware(promo.created_at),
        updated_at=_ensure_aware(promo.updated_at),
        updated_by=promo.updated_by,
        is_sample=promo.is_sample,
        sample_label=promo.sample_label,
    )


def _get_promotion_or_404(
    db: Session,
    promotion_id: str,
    *,
    venue_id: str | None = None,
    lock: bool = False,
) -> PromotionModel:
    stmt = (
        select(PromotionModel)
        .options(
            selectinload(PromotionModel.venue),
            selectinload(PromotionModel.revisions),
            selectinload(PromotionModel.audits),
        )
        .where(PromotionModel.id == promotion_id)
    )
    if venue_id is not None:
        stmt = stmt.where(PromotionModel.venue_id == venue_id)
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    promo = db.scalars(stmt).first()
    if promo is None:
        _api_error(
            404,
            "PROMOTION_NOT_FOUND",
            "Không tìm thấy khuyến mãi.",
            promotion_id=promotion_id,
        )
    assert promo is not None
    return promo


def _record_audit(
    db: Session,
    *,
    promotion_id: str,
    revision: PromotionRevisionModel,
    action: str,
    from_status: str | None,
    to_status: str,
    actor: ActorContext,
    reason: str = "",
    created_at: datetime,
) -> None:
    db.add(
        PromotionModerationAuditModel(
            id=f"audit-{uuid4().hex[:12]}",
            promotion_id=promotion_id,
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


def list_partner_promotions(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    status_filter: str | None = None,
) -> PartnerPromotionListResponse:
    ensure_strict_partner_promotion_access(actor, venue_id)
    venue = get_venue_or_404(db, venue_id)
    stmt = (
        select(PromotionModel)
        .options(
            selectinload(PromotionModel.venue),
            selectinload(PromotionModel.revisions),
            selectinload(PromotionModel.audits),
        )
        .where(PromotionModel.venue_id == venue_id)
        .order_by(PromotionModel.updated_at.desc(), PromotionModel.id.asc())
    )
    promos = list(db.scalars(stmt).all())
    if status_filter and status_filter not in ("all", ""):
        promos = [p for p in promos if p.lifecycle_status == status_filter]
    now_utc = datetime.now(UTC)
    serialized = [_serialize_staff_promotion(p, now_utc) for p in promos]
    return PartnerPromotionListResponse(
        venue_id=venue.id,
        venue_name=venue.name,
        venue_status=venue.status,
        total=len(serialized),
        items=serialized,
    )


def create_partner_promotion_draft(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    payload: PromotionWriteIn,
) -> StaffPromotionOut:
    ensure_strict_partner_promotion_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    starts_at, ends_at = parse_validity_window(payload.starts_at, payload.ends_at)
    now_utc = datetime.now(UTC)
    promo_id = f"promo-{uuid4().hex[:10]}"
    rev_id = f"{promo_id}-rev-1"

    promo = PromotionModel(
        id=promo_id,
        venue_id=venue_id,
        kind=payload.kind,
        lifecycle_status="draft",
        published_revision_id=None,
        latest_revision_id=rev_id,
        created_by=actor.user_id,
        created_at=now_utc,
        updated_at=now_utc,
        updated_by=actor.user_id,
        is_sample=False,
        sample_label="",
    )
    rev = PromotionRevisionModel(
        id=rev_id,
        promotion_id=promo_id,
        revision_number=1,
        kind=payload.kind,
        title=payload.title,
        description=payload.description,
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
        conditions=payload.conditions,
        image_url=payload.image_url,
        starts_at=starts_at,
        ends_at=ends_at,
        status="draft",
        created_by=actor.user_id,
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(promo)
    db.flush()
    db.add(rev)
    db.flush()
    _record_audit(
        db,
        promotion_id=promo_id,
        revision=rev,
        action="created_draft",
        from_status=None,
        to_status="draft",
        actor=actor,
        reason="",
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo_id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def update_partner_promotion(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    promotion_id: str,
    payload: PromotionUpdateIn,
) -> StaffPromotionOut:
    ensure_strict_partner_promotion_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    starts_at, ends_at = parse_validity_window(payload.starts_at, payload.ends_at)
    promo = _get_promotion_or_404(db, promotion_id, venue_id=venue_id, lock=True)
    if promo.lifecycle_status in ("withdrawn", "suspended"):
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Khuyến mãi đã bị rút hoặc tạm ngưng nên không thể chỉnh sửa.",
            promotion_id=promotion_id,
            status=promo.lifecycle_status,
        )

    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    if (
        payload.expected_revision is not None
        and latest.revision_number != payload.expected_revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Khuyến mãi vừa được cập nhật ở nơi khác. Vui lòng tải lại trước khi lưu.",
            promotion_id=promotion_id,
            current_revision=latest.revision_number,
            expected_revision=payload.expected_revision,
        )

    now_utc = datetime.now(UTC)
    promo.kind = payload.kind
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id

    if latest.status == "draft":
        latest.kind = payload.kind
        latest.title = payload.title
        latest.description = payload.description
        latest.discount_type = payload.discount_type
        latest.discount_value = payload.discount_value
        latest.conditions = payload.conditions
        latest.image_url = payload.image_url
        latest.starts_at = starts_at
        latest.ends_at = ends_at
        latest.updated_at = now_utc
        promo.lifecycle_status = "draft"
        _record_audit(
            db,
            promotion_id=promo.id,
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
        new_rev_id = f"{promo.id}-rev-{next_num}"
        new_rev = PromotionRevisionModel(
            id=new_rev_id,
            promotion_id=promo.id,
            revision_number=next_num,
            kind=payload.kind,
            title=payload.title,
            description=payload.description,
            discount_type=payload.discount_type,
            discount_value=payload.discount_value,
            conditions=payload.conditions,
            image_url=payload.image_url,
            starts_at=starts_at,
            ends_at=ends_at,
            status="draft",
            created_by=actor.user_id,
            created_at=now_utc,
            updated_at=now_utc,
        )
        db.add(new_rev)
        db.flush()
        promo.latest_revision_id = new_rev_id
        # Keep published_revision_id untouched so already-approved version remains visible until new revision is approved
        promo.lifecycle_status = "draft"
        _record_audit(
            db,
            promotion_id=promo.id,
            revision=new_rev,
            action="created_draft",
            from_status=prior_status,
            to_status="draft",
            actor=actor,
            reason="Tạo bản nháp chỉnh sửa mới",
            created_at=now_utc,
        )

    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def submit_partner_promotion(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    promotion_id: str,
    payload: PromotionSubmitIn | None = None,
) -> StaffPromotionOut:
    ensure_strict_partner_promotion_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    promo = _get_promotion_or_404(db, promotion_id, venue_id=venue_id, lock=True)
    if promo.lifecycle_status in ("withdrawn", "suspended"):
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Khuyến mãi đã rút hoặc tạm ngưng không thể gửi duyệt.",
            promotion_id=promotion_id,
        )

    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    if (
        payload is not None
        and payload.expected_revision is not None
        and latest.revision_number != payload.expected_revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Phiên bản khuyến mãi đã thay đổi. Vui lòng tải lại trước khi gửi duyệt.",
            promotion_id=promotion_id,
            current_revision=latest.revision_number,
            expected_revision=payload.expected_revision,
        )
    if latest.status != "draft":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Chỉ bản nháp (draft) mới có thể gửi duyệt.",
            promotion_id=promotion_id,
            current_status=latest.status,
        )

    now_utc = datetime.now(UTC)
    latest.status = "pending"
    latest.submitted_by = actor.user_id
    latest.submitted_at = now_utc
    latest.updated_at = now_utc
    promo.lifecycle_status = "pending"
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id
    _record_audit(
        db,
        promotion_id=promo.id,
        revision=latest,
        action="submitted",
        from_status="draft",
        to_status="pending",
        actor=actor,
        reason="",
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def withdraw_partner_promotion(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    promotion_id: str,
    payload: PromotionWithdrawIn | None = None,
) -> StaffPromotionOut:
    ensure_strict_partner_promotion_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    promo = _get_promotion_or_404(db, promotion_id, venue_id=venue_id, lock=True)
    if promo.lifecycle_status == "withdrawn":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Khuyến mãi đã được rút trước đó.",
            promotion_id=promotion_id,
        )
    if promo.lifecycle_status == "suspended":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Khuyến mãi đang bị quản trị viên tạm ngưng; đối tác không thể rút.",
            promotion_id=promotion_id,
            current_status=promo.lifecycle_status,
        )

    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    prev_status = promo.lifecycle_status
    now_utc = datetime.now(UTC)
    if latest.status in ("draft", "pending"):
        latest.status = "withdrawn"
        latest.updated_at = now_utc
    promo.lifecycle_status = "withdrawn"
    promo.published_revision_id = None
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id
    _record_audit(
        db,
        promotion_id=promo.id,
        revision=latest,
        action="withdrawn",
        from_status=prev_status,
        to_status="withdrawn",
        actor=actor,
        reason=(payload.reason.strip() if payload and payload.reason else ""),
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def admin_list_promotions(
    db: Session,
    *,
    status_filter: str | None = None,
    venue_id: str | None = None,
    kind: str | None = None,
    q: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> AdminPromotionListResponse:
    stmt = (
        select(PromotionModel)
        .options(
            selectinload(PromotionModel.venue),
            selectinload(PromotionModel.revisions),
            selectinload(PromotionModel.audits),
        )
        .order_by(PromotionModel.updated_at.desc(), PromotionModel.id.asc())
    )
    all_promos = list(db.scalars(stmt).all())
    pending_count = sum(1 for p in all_promos if p.lifecycle_status == "pending")

    filtered = all_promos
    if status_filter and status_filter not in ("all", ""):
        filtered = [p for p in filtered if p.lifecycle_status == status_filter]
    if venue_id:
        filtered = [p for p in filtered if p.venue_id == venue_id]
    if kind:
        filtered = [p for p in filtered if p.kind == kind]
    if q and q.strip():
        needle = q.strip().casefold()
        next_filtered: list[PromotionModel] = []
        for p in filtered:
            revs = sorted(p.revisions, key=lambda r: r.revision_number)
            latest = revs[-1]
            haystack = f"{p.venue.name} {latest.title} {latest.description} {latest.conditions}".casefold()
            if needle in haystack:
                next_filtered.append(p)
        filtered = next_filtered

    total = len(filtered)
    start = (page - 1) * page_size
    paged = filtered[start : start + page_size]
    now_utc = datetime.now(UTC)
    return AdminPromotionListResponse(
        total=total,
        page=page,
        page_size=page_size,
        pending_count=pending_count,
        items=[_serialize_staff_promotion(p, now_utc) for p in paged],
    )


def admin_get_promotion(db: Session, promotion_id: str) -> StaffPromotionOut:
    promo = _get_promotion_or_404(db, promotion_id)
    return _serialize_staff_promotion(promo, datetime.now(UTC))


def _resolve_pending_target_revision(
    promo: PromotionModel,
    *,
    revision_id: str | None,
    expected_revision: int | None,
) -> PromotionRevisionModel:
    if promo.lifecycle_status in ("withdrawn", "suspended"):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Khuyến mãi đã bị rút hoặc tạm ngưng; không thể duyệt phiên bản này.",
            promotion_id=promo.id,
            status=promo.lifecycle_status,
        )
    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]

    if revision_id and revision_id != latest.id:
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Phiên bản khuyến mãi đang xem đã cũ hoặc đã có chỉnh sửa mới.",
            promotion_id=promo.id,
            current_revision_id=latest.id,
            requested_revision_id=revision_id,
        )
    if expected_revision is not None and latest.revision_number != expected_revision:
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Phiên bản khuyến mãi vừa thay đổi. Vui lòng tải lại hàng chờ duyệt.",
            promotion_id=promo.id,
            current_revision=latest.revision_number,
            expected_revision=expected_revision,
        )
    if latest.status != "pending":
        _api_error(
            409,
            "REVISION_CONFLICT",
            f"Phiên bản hiện tại ở trạng thái '{latest.status}', không thể duyệt/từ chối.",
            promotion_id=promo.id,
            current_status=latest.status,
        )
    return latest


def admin_approve_promotion(
    db: Session,
    actor: ActorContext,
    promotion_id: str,
    payload: PromotionApproveIn | None = None,
) -> StaffPromotionOut:
    promo = _get_promotion_or_404(db, promotion_id, lock=True)
    target = _resolve_pending_target_revision(
        promo,
        revision_id=payload.revision_id if payload else None,
        expected_revision=payload.expected_revision if payload else None,
    )
    now_utc = datetime.now(UTC)

    for rev in promo.revisions:
        if rev.id != target.id and rev.status == "approved":
            rev.status = "superseded"
            rev.updated_at = now_utc

    note = payload.note.strip() if payload and payload.note else ""
    target.status = "approved"
    target.reviewed_by = actor.user_id
    target.reviewed_at = now_utc
    target.decision_reason = note
    target.updated_at = now_utc

    promo.published_revision_id = target.id
    promo.lifecycle_status = "approved"
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id

    _record_audit(
        db,
        promotion_id=promo.id,
        revision=target,
        action="approved",
        from_status="pending",
        to_status="approved",
        actor=actor,
        reason=note,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def admin_reject_promotion(
    db: Session,
    actor: ActorContext,
    promotion_id: str,
    payload: PromotionRejectIn,
) -> StaffPromotionOut:
    promo = _get_promotion_or_404(db, promotion_id, lock=True)
    target = _resolve_pending_target_revision(
        promo,
        revision_id=payload.revision_id,
        expected_revision=payload.expected_revision,
    )
    now_utc = datetime.now(UTC)

    target.status = "rejected"
    target.reviewed_by = actor.user_id
    target.reviewed_at = now_utc
    target.decision_reason = payload.reason
    target.updated_at = now_utc

    # Keep prior published_revision_id intact if one existed!
    promo.lifecycle_status = "rejected"
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id

    _record_audit(
        db,
        promotion_id=promo.id,
        revision=target,
        action="rejected",
        from_status="pending",
        to_status="rejected",
        actor=actor,
        reason=payload.reason,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def admin_suspend_promotion(
    db: Session,
    actor: ActorContext,
    promotion_id: str,
    payload: PromotionSuspendIn,
) -> StaffPromotionOut:
    promo = _get_promotion_or_404(db, promotion_id, lock=True)
    if promo.lifecycle_status == "suspended":
        _api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Khuyến mãi đã ở trạng thái tạm ngưng.",
            promotion_id=promotion_id,
        )
    revisions = sorted(promo.revisions, key=lambda r: r.revision_number)
    latest = revisions[-1]
    prev_status = promo.lifecycle_status
    now_utc = datetime.now(UTC)

    promo.lifecycle_status = "suspended"
    promo.published_revision_id = None
    promo.updated_at = now_utc
    promo.updated_by = actor.user_id

    _record_audit(
        db,
        promotion_id=promo.id,
        revision=latest,
        action="suspended",
        from_status=prev_status,
        to_status="suspended",
        actor=actor,
        reason=payload.reason,
        created_at=now_utc,
    )
    db.commit()
    loaded = _get_promotion_or_404(db, promo.id)
    return _serialize_staff_promotion(loaded, datetime.now(UTC))


def get_active_public_promotions_by_venue(
    db: Session,
    venue_ids: list[str] | None = None,
    *,
    now_utc: datetime | None = None,
) -> dict[str, list[PublicPromotionOut]]:
    now = now_utc or datetime.now(UTC)
    stmt = (
        select(PromotionModel, PromotionRevisionModel, VenueModel)
        .join(
            PromotionRevisionModel,
            PromotionModel.published_revision_id == PromotionRevisionModel.id,
        )
        .join(VenueModel, PromotionModel.venue_id == VenueModel.id)
        .where(
            PromotionModel.lifecycle_status.notin_(("withdrawn", "suspended")),
            PromotionModel.published_revision_id.is_not(None),
            PromotionRevisionModel.status == "approved",
            VenueModel.status == "approved",
        )
        .order_by(PromotionRevisionModel.ends_at.asc(), PromotionModel.id.asc())
    )
    if venue_ids is not None:
        if not venue_ids:
            return {}
        stmt = stmt.where(PromotionModel.venue_id.in_(venue_ids))

    grouped: dict[str, list[PublicPromotionOut]] = {}
    for promo, rev, venue in db.execute(stmt).all():
        if _validity_state(rev.starts_at, rev.ends_at, now) != "active":
            continue
        grouped.setdefault(venue.id, []).append(
            _serialize_public_promotion(promo, rev, venue)
        )
    return grouped


def list_public_promotions(
    db: Session,
    *,
    venue_id: str | None = None,
    kind: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    now_utc: datetime | None = None,
) -> PublicPromotionListResponse:
    now = now_utc or datetime.now(UTC)
    stmt = (
        select(PromotionModel, PromotionRevisionModel, VenueModel)
        .join(
            PromotionRevisionModel,
            PromotionModel.published_revision_id == PromotionRevisionModel.id,
        )
        .join(VenueModel, PromotionModel.venue_id == VenueModel.id)
        .where(
            PromotionModel.lifecycle_status.notin_(("withdrawn", "suspended")),
            PromotionModel.published_revision_id.is_not(None),
            PromotionRevisionModel.status == "approved",
            VenueModel.status == "approved",
        )
        .order_by(
            PromotionRevisionModel.discount_value.desc(),
            PromotionRevisionModel.ends_at.asc(),
            PromotionModel.id.asc(),
        )
    )
    if venue_id:
        stmt = stmt.where(PromotionModel.venue_id == venue_id)
    if kind:
        stmt = stmt.where(PromotionRevisionModel.kind == kind)

    eligible = [
        _serialize_public_promotion(promo, rev, venue)
        for promo, rev, venue in db.execute(stmt).all()
        if _validity_state(rev.starts_at, rev.ends_at, now) == "active"
    ]
    total = len(eligible)
    start = (page - 1) * page_size
    return PublicPromotionListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=eligible[start : start + page_size],
    )
