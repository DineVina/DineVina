"""F6 Event Inquiries, Versioned Proposals, Multi-Slot Capacity Allocations & Cancellation."""
from datetime import UTC, date, datetime, time
from typing import Literal
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import ActorContext, require_roles
from .availability_service import expire_due_reservations, get_or_create_settings
from .constants import (
    SLOT_END_TIME_PATTERN,
    SLOT_GRANULARITY_MINUTES,
    SLOT_TIME_PATTERN,
)
from .database import get_db
from .event_capacity import (
    ALLOCATION_ACTIVE,
    ALLOCATION_RELEASED,
    active_event_seats_for_slot,
    expand_30m_slots,
)
from .models import (
    EventActivityModel,
    EventAllocationModel,
    EventInquiryModel,
    EventProposalModel,
    ReservationModel,
    VenueAvailabilitySettingsModel,
    VenueModel,
)

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ACTIVE_HOLD_STATES = ("Pending confirmation", "Confirmed")

STATUS_SUBMITTED = "Submitted"
STATUS_UNDER_REVIEW = "Under review"
STATUS_CLARIFICATION = "Clarification requested"
STATUS_PROPOSAL_SENT = "Proposal sent"
STATUS_REVISION = "Revision requested"
STATUS_ACCEPTED = "Proposal accepted"
STATUS_CONFIRMED = "Event confirmed"
STATUS_CLOSED = "Closed"
STATUS_CANCELLED = "Cancelled"

# Legacy F7 fixture rows use "New" / "In discussion"
SUBMITTED_STATES = frozenset({STATUS_SUBMITTED, "New"})
REVIEW_STATES = frozenset({STATUS_UNDER_REVIEW, "In discussion"})
PARTNER_MUTABLE_STATES = SUBMITTED_STATES | REVIEW_STATES | {STATUS_CLARIFICATION, STATUS_REVISION}

router = APIRouter(prefix="/api", tags=["event-inquiries"])
_DB = Depends(get_db)
_CUSTOMER = Depends(require_roles("customer"))
_PARTNER = Depends(require_roles("partner_staff"))
_ADMIN = Depends(require_roles("administrator"))


class InquiryCreateIn(BaseModel):
    venue_id: str = Field(min_length=1, max_length=64)
    customer_name: str = Field(min_length=1, max_length=120)
    customer_phone: str = Field(min_length=8, max_length=32)
    occasion: str = Field(min_length=1, max_length=160)
    preferred_date: date
    preferred_time: str = Field(default="19:00", pattern=SLOT_TIME_PATTERN)
    party_size: int = Field(ge=1, le=2000)
    budget_min_vnd: int = Field(ge=0)
    budget_max_vnd: int = Field(ge=0)
    special_needs: str = Field(default="", max_length=2000)
    idempotency_key: str | None = Field(default=None, max_length=128)

    @field_validator("customer_name", "customer_phone", "occasion")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Không được để trống.")
        return clean


class ProposalCreateIn(BaseModel):
    menu_summary: str = Field(min_length=1, max_length=4000)
    area: str = Field(min_length=1, max_length=200)
    price_vnd: int = Field(gt=0)
    terms: str = Field(min_length=1, max_length=4000)
    event_date: date
    start_time: str = Field(pattern=SLOT_TIME_PATTERN)
    end_time: str = Field(pattern=SLOT_END_TIME_PATTERN)
    seats_to_reserve: int = Field(ge=1, le=2000)
    expires_at: datetime
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("menu_summary", "area", "terms")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Không được để trống.")
        return clean

    @field_validator("expires_at")
    @classmethod
    def _require_tz(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("expires_at phải có múi giờ.")
        return value


class MessageActionIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("message")
    @classmethod
    def _strip_msg(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Vui lòng nhập nội dung.")
        return clean


class OptionalReasonIn(BaseModel):
    reason: str = Field(default="", max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)


class ProposalDecisionIn(BaseModel):
    proposal_id: str = Field(min_length=1, max_length=64)
    expected_version: int | None = Field(default=None, ge=1)


class CancellationRequestIn(BaseModel):
    reason: str = Field(min_length=1, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("reason")
    @classmethod
    def _strip_reason(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Vui lòng nhập lý do hủy tiệc.")
        return clean


class CancellationDecisionIn(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str = Field(min_length=1, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("reason")
    @classmethod
    def _strip_reason(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Vui lòng nhập lý do xử lý yêu cầu hủy.")
        return clean


class EventProposalOut(BaseModel):
    id: str
    version: int
    menu_summary: str
    area: str
    price_vnd: int
    terms: str
    event_date: str
    start_time: str
    end_time: str
    seats_to_reserve: int
    expires_at: datetime
    is_expired: bool
    created_by: str
    created_at: datetime


class EventAllocationOut(BaseModel):
    id: str
    proposal_id: str
    slot_date: str
    slot_time: str
    seats_reserved: int
    status: str
    created_at: datetime
    released_at: datetime | None = None
    released_by: str | None = None


class EventActivityOut(BaseModel):
    id: str
    actor_id: str
    actor_role: str
    action: str
    from_status: str | None = None
    to_status: str | None = None
    proposal_id: str | None = None
    message: str
    created_at: datetime


class EventInquiryOut(BaseModel):
    id: str
    inquiry_code: str
    venue_id: str
    venue_name: str
    venue_max_capacity: int
    customer_id: str
    customer_name: str
    customer_phone: str
    occasion: str
    preferred_date: str
    preferred_time: str
    party_size: int
    budget_min_vnd: int
    budget_max_vnd: int
    special_needs: str
    status: str
    version: int
    accepted_proposal_id: str | None = None
    confirmed_proposal_id: str | None = None
    closed_reason: str
    cancellation_pending: bool
    cancellation_requested_by: str | None = None
    cancellation_requested_role: str | None = None
    cancellation_reason: str
    cancellation_requested_at: datetime | None = None
    cancellation_decision_reason: str
    cancellation_decided_by: str | None = None
    cancellation_decided_at: datetime | None = None
    last_message_preview: str
    created_at: datetime
    updated_at: datetime
    proposals: list[EventProposalOut]
    allocations: list[EventAllocationOut]
    activities: list[EventActivityOut]


def _err(status: int, code: str, message: str, **extra: object) -> None:
    raise HTTPException(
        status_code=status,
        detail={"code": code, "message": message, **extra},
    )


def _is_pg(db: Session) -> bool:
    return db.bind is not None and db.bind.dialect.name == "postgresql"


def _utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def _now_utc() -> datetime:
    return datetime.now(UTC)


def _lock_venue(db: Session, venue_id: str, *, require_approved: bool = False) -> VenueModel:
    stmt = select(VenueModel).where(VenueModel.id == venue_id)
    if require_approved:
        stmt = stmt.where(VenueModel.status == "approved")
    if _is_pg(db):
        stmt = stmt.with_for_update()
    venue = db.scalars(stmt).first()
    if venue is None:
        _err(404, "VENUE_NOT_FOUND", "Không tìm thấy nhà hàng phù hợp.")
    assert venue is not None
    return venue


def _load_inquiry(
    db: Session,
    inquiry_id: str,
    actor: ActorContext,
    *,
    lock: bool = False,
) -> EventInquiryModel:
    stmt = select(EventInquiryModel).where(EventInquiryModel.id == inquiry_id)
    if lock and _is_pg(db):
        stmt = stmt.with_for_update()
    row = db.scalars(stmt).first()
    if row is None:
        _err(404, "EVENT_NOT_FOUND", "Không tìm thấy yêu cầu đặt tiệc.")
    assert row is not None
    if actor.role == "customer" and row.customer_id != actor.user_id:
        _err(403, "EVENT_FORBIDDEN", "Bạn không có quyền truy cập yêu cầu này.")
    if actor.role == "partner_staff" and row.venue_id not in actor.owned_venue_ids:
        _err(403, "EVENT_FORBIDDEN", "Bạn không có quyền quản lý yêu cầu của nhà hàng này.")
    return row


def _lock_venue_then_inquiry(
    db: Session,
    inquiry_id: str,
    actor: ActorContext,
    *,
    require_approved_venue: bool = False,
) -> tuple[VenueModel, EventInquiryModel]:
    """Always acquire locks in F5/F7/F6 canonical order: venue -> event_inquiry."""
    preview = _load_inquiry(db, inquiry_id, actor, lock=False)
    venue = _lock_venue(db, preview.venue_id, require_approved=require_approved_venue)
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    return venue, row


def _check_expected_version(row: EventInquiryModel, expected: int | None) -> None:
    if expected is not None and row.version != expected:
        _err(
            409,
            "STALE_VERSION",
            "Yêu cầu đã thay đổi. Vui lòng tải lại trước khi thao tác.",
            current_version=row.version,
        )


def _latest_proposal(db: Session, inquiry_id: str) -> EventProposalModel | None:
    return db.scalars(
        select(EventProposalModel)
        .where(EventProposalModel.inquiry_id == inquiry_id)
        .order_by(EventProposalModel.version.desc())
    ).first()


def _record_activity(
    db: Session,
    row: EventInquiryModel,
    actor: ActorContext,
    action: str,
    *,
    from_status: str | None = None,
    to_status: str | None = None,
    proposal_id: str | None = None,
    message: str = "",
) -> None:
    now = _now_utc()
    row.updated_at = now
    row.version = int(row.version or 1) + 1
    if message.strip():
        row.last_message_preview = message.strip()[:300]
    db.add(
        EventActivityModel(
            id=f"eva-{uuid4().hex[:16]}",
            inquiry_id=row.id,
            actor_id=actor.user_id,
            actor_role=actor.role,
            action=action,
            from_status=from_status,
            to_status=to_status,
            proposal_id=proposal_id,
            message=message.strip(),
            created_at=now,
        )
    )


def _serialize(db: Session, row: EventInquiryModel) -> EventInquiryOut:
    now = _now_utc()
    venue = db.get(VenueModel, row.venue_id)
    proposals = db.scalars(
        select(EventProposalModel)
        .where(EventProposalModel.inquiry_id == row.id)
        .order_by(EventProposalModel.version.asc())
    ).all()
    allocations = db.scalars(
        select(EventAllocationModel)
        .where(EventAllocationModel.inquiry_id == row.id)
        .order_by(EventAllocationModel.slot_date.asc(), EventAllocationModel.slot_time.asc())
    ).all()
    activities = db.scalars(
        select(EventActivityModel)
        .where(EventActivityModel.inquiry_id == row.id)
        .order_by(EventActivityModel.created_at.asc(), EventActivityModel.id.asc())
    ).all()

    return EventInquiryOut(
        id=row.id,
        inquiry_code=row.inquiry_code,
        venue_id=row.venue_id,
        venue_name=venue.name if venue else "",
        venue_max_capacity=venue.max_capacity if venue else 0,
        customer_id=row.customer_id,
        customer_name=row.customer_name,
        customer_phone=row.customer_phone,
        occasion=row.occasion,
        preferred_date=row.preferred_date,
        preferred_time=row.preferred_time or "19:00",
        party_size=row.party_size,
        budget_min_vnd=row.budget_min_vnd,
        budget_max_vnd=row.budget_max_vnd,
        special_needs=row.special_needs,
        status=row.status,
        version=int(row.version or 1),
        accepted_proposal_id=row.accepted_proposal_id,
        confirmed_proposal_id=row.confirmed_proposal_id,
        closed_reason=row.closed_reason or "",
        cancellation_pending=row.cancellation_requested_at is not None,
        cancellation_requested_by=row.cancellation_requested_by,
        cancellation_requested_role=row.cancellation_requested_role,
        cancellation_reason=row.cancellation_reason or "",
        cancellation_requested_at=_utc(row.cancellation_requested_at),
        cancellation_decision_reason=row.cancellation_decision_reason or "",
        cancellation_decided_by=row.cancellation_decided_by,
        cancellation_decided_at=_utc(row.cancellation_decided_at),
        last_message_preview=row.last_message_preview or "",
        created_at=_utc(row.created_at) or now,
        updated_at=_utc(row.updated_at) or now,
        proposals=[
            EventProposalOut(
                id=p.id,
                version=p.version,
                menu_summary=p.menu_summary,
                area=p.area,
                price_vnd=p.price_vnd,
                terms=p.terms,
                event_date=p.event_date,
                start_time=p.start_time,
                end_time=p.end_time,
                seats_to_reserve=p.seats_to_reserve,
                expires_at=_utc(p.expires_at) or now,
                is_expired=(_utc(p.expires_at) or now) <= now,
                created_by=p.created_by,
                created_at=_utc(p.created_at) or now,
            )
            for p in proposals
        ],
        allocations=[
            EventAllocationOut(
                id=a.id,
                proposal_id=a.proposal_id,
                slot_date=a.slot_date,
                slot_time=a.slot_time,
                seats_reserved=a.seats_reserved,
                status=a.status,
                created_at=_utc(a.created_at) or now,
                released_at=_utc(a.released_at),
                released_by=a.released_by,
            )
            for a in allocations
        ],
        activities=[
            EventActivityOut(
                id=act.id,
                actor_id=act.actor_id,
                actor_role=act.actor_role,
                action=act.action,
                from_status=act.from_status,
                to_status=act.to_status,
                proposal_id=act.proposal_id,
                message=act.message,
                created_at=_utc(act.created_at) or now,
            )
            for act in activities
        ],
    )


def _check_slot_capacity(
    db: Session,
    venue: VenueModel,
    settings: VenueAvailabilitySettingsModel,
    event_date: date,
    slot_hhmm: str,
    seats_needed: int,
    now_vn: datetime,
) -> tuple[bool, str, dict[str, object]]:
    slot_t = time.fromisoformat(slot_hhmm)
    slot_dt = datetime.combine(event_date, slot_t, tzinfo=VN_TZ)
    if slot_dt <= now_vn:
        return False, "Khung giờ tổ chức đã qua.", {"slot": slot_hhmm, "reason": "past"}

    hour_row = next(
        (
            h
            for h in settings.operating_hours
            if h.day_of_week == event_date.weekday() and h.is_active
        ),
        None,
    )
    if hour_row is None or not (hour_row.open_time <= slot_t < hour_row.close_time):
        return (
            False,
            f"Nhà hàng không mở cửa vào khung {slot_hhmm}.",
            {"slot": slot_hhmm, "reason": "closed"},
        )

    slot_start_m = slot_t.hour * 60 + slot_t.minute
    for block in settings.blocked_slots:
        if block.status != "Active" or block.blocked_date != event_date:
            continue
        b_start = block.start_time.hour * 60 + block.start_time.minute
        b_end = block.end_time.hour * 60 + block.end_time.minute
        if slot_start_m < b_end and slot_start_m + SLOT_GRANULARITY_MINUTES > b_start:
            return (
                False,
                f"Khung giờ {slot_hhmm} đang bị khóa.",
                {"slot": slot_hhmm, "reason": "blocked"},
            )

    f5_rows = db.scalars(
        select(ReservationModel).where(
            ReservationModel.venue_id == venue.id,
            ReservationModel.reserved_date == event_date.isoformat(),
            ReservationModel.reserved_time == slot_hhmm,
            ReservationModel.status.in_(ACTIVE_HOLD_STATES),
        )
    ).all()
    f5_occupied = sum(int(r.party_size) for r in f5_rows)
    f6_occupied = active_event_seats_for_slot(db, venue.id, event_date.isoformat(), slot_hhmm)
    effective_capacity = min(int(venue.max_capacity), int(settings.default_slot_capacity))
    total_after = f5_occupied + f6_occupied + seats_needed
    if total_after > effective_capacity:
        return (
            False,
            f"Khung {slot_hhmm} không đủ sức chứa (còn {max(0, effective_capacity - f5_occupied - f6_occupied)}/{effective_capacity} ghế).",
            {
                "slot": slot_hhmm,
                "reason": "insufficient_capacity",
                "effective_capacity": effective_capacity,
                "occupied_f5": f5_occupied,
                "occupied_f6": f6_occupied,
                "requested_seats": seats_needed,
            },
        )
    return True, "", {}


# ---------------------------------------------------------------------------
# Customer endpoints
# ---------------------------------------------------------------------------


@router.post("/event-inquiries", response_model=EventInquiryOut, status_code=201)
def create_event_inquiry(
    payload: InquiryCreateIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
    idempotency_key_header: str | None = Header(default=None, alias="Idempotency-Key"),
) -> EventInquiryOut:
    idem_key = (payload.idempotency_key or idempotency_key_header or "").strip() or None
    if idem_key:
        existing = db.scalars(
            select(EventInquiryModel).where(
                EventInquiryModel.customer_id == actor.user_id,
                EventInquiryModel.idempotency_key == idem_key,
            )
        ).first()
        if existing is not None:
            return _serialize(db, existing)

    venue = db.scalars(
        select(VenueModel).where(
            VenueModel.id == payload.venue_id, VenueModel.status == "approved"
        )
    ).first()
    if venue is None:
        _err(404, "VENUE_NOT_FOUND", "Nhà hàng chưa được duyệt hoặc không tồn tại.")
    assert venue is not None

    preferred_dt = datetime.fromisoformat(
        f"{payload.preferred_date.isoformat()}T{payload.preferred_time}"
    ).replace(tzinfo=VN_TZ)
    if preferred_dt <= datetime.now(VN_TZ):
        _err(422, "PAST_DATETIME", "Ngày giờ tổ chức tiệc phải ở tương lai.")
    if payload.budget_min_vnd > payload.budget_max_vnd:
        _err(422, "INVALID_INQUIRY", "Ngân sách tối thiểu không được lớn hơn tối đa.")
    if payload.party_size > venue.max_capacity:
        _err(
            422,
            "INVALID_INQUIRY",
            f"Số khách vượt sức chứa tối đa của nhà hàng ({venue.max_capacity}).",
        )

    now = _now_utc()
    row = EventInquiryModel(
        id=f"evt-{uuid4().hex[:16]}",
        inquiry_code=f"EV-{uuid4().hex[:8].upper()}",
        venue_id=venue.id,
        customer_id=actor.user_id,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        occasion=payload.occasion,
        preferred_date=payload.preferred_date.isoformat(),
        preferred_time=payload.preferred_time,
        party_size=payload.party_size,
        budget_min_vnd=payload.budget_min_vnd,
        budget_max_vnd=payload.budget_max_vnd,
        special_needs=payload.special_needs.strip(),
        status=STATUS_SUBMITTED,
        idempotency_key=idem_key,
        version=1,
        closed_reason="",
        cancellation_reason="",
        cancellation_decision_reason="",
        last_message_preview=payload.special_needs.strip()[:300] or f"Yêu cầu tiệc {payload.occasion}",
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    try:
        db.flush()
        db.add(
            EventActivityModel(
                id=f"eva-{uuid4().hex[:16]}",
                inquiry_id=row.id,
                actor_id=actor.user_id,
                actor_role=actor.role,
                action="submitted",
                from_status=None,
                to_status=STATUS_SUBMITTED,
                message=payload.special_needs.strip() or f"Gửi yêu cầu tiệc: {payload.occasion}",
                created_at=now,
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        if idem_key:
            existing = db.scalars(
                select(EventInquiryModel).where(
                    EventInquiryModel.customer_id == actor.user_id,
                    EventInquiryModel.idempotency_key == idem_key,
                )
            ).first()
            if existing is not None:
                return _serialize(db, existing)
        raise
    return _serialize(db, row)


@router.get("/event-inquiries", response_model=list[EventInquiryOut])
def list_customer_inquiries(
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> list[EventInquiryOut]:
    rows = db.scalars(
        select(EventInquiryModel)
        .where(EventInquiryModel.customer_id == actor.user_id)
        .order_by(EventInquiryModel.updated_at.desc(), EventInquiryModel.id.desc())
    ).all()
    return [_serialize(db, row) for row in rows]


@router.get("/event-inquiries/{inquiry_id}", response_model=EventInquiryOut)
def get_customer_inquiry(
    inquiry_id: str,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor)
    return _serialize(db, row)


@router.post("/event-inquiries/{inquiry_id}/reply", response_model=EventInquiryOut)
def customer_reply(
    inquiry_id: str,
    payload: MessageActionIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_CLARIFICATION:
        _err(409, "INVALID_TRANSITION", "Chỉ trả lời khi nhà hàng đang yêu cầu làm rõ.")
    prev = row.status
    row.status = STATUS_UNDER_REVIEW
    _record_activity(
        db, row, actor, "clarification_replied",
        from_status=prev, to_status=row.status, message=payload.message,
    )
    db.commit()
    return _serialize(db, row)


@router.post("/event-inquiries/{inquiry_id}/revise", response_model=EventInquiryOut)
def customer_request_revision(
    inquiry_id: str,
    payload: MessageActionIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_PROPOSAL_SENT:
        _err(409, "INVALID_TRANSITION", "Chỉ xin chỉnh sửa khi đang có đề xuất đã gửi.")
    prev = row.status
    row.status = STATUS_REVISION
    _record_activity(
        db, row, actor, "revision_requested",
        from_status=prev, to_status=row.status, message=payload.message,
    )
    db.commit()
    return _serialize(db, row)


@router.post("/event-inquiries/{inquiry_id}/decline", response_model=EventInquiryOut)
def customer_decline_proposal(
    inquiry_id: str,
    payload: OptionalReasonIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_PROPOSAL_SENT:
        _err(409, "INVALID_TRANSITION", "Chỉ từ chối khi đang có đề xuất đã gửi.")
    prev = row.status
    reason = payload.reason.strip()
    row.status = STATUS_CLOSED
    row.closed_reason = reason or "Khách đã từ chối đề xuất."
    _record_activity(
        db, row, actor, "proposal_declined",
        from_status=prev, to_status=row.status, message=row.closed_reason,
    )
    db.commit()
    return _serialize(db, row)


@router.post("/event-inquiries/{inquiry_id}/accept", response_model=EventInquiryOut)
def customer_accept_proposal(
    inquiry_id: str,
    payload: ProposalDecisionIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_PROPOSAL_SENT:
        _err(409, "INVALID_TRANSITION", "Yêu cầu không ở trạng thái chờ chấp nhận đề xuất.")
    latest = _latest_proposal(db, row.id)
    if latest is None or latest.id != payload.proposal_id:
        _err(409, "STALE_VERSION", "Đề xuất đã được thay thế bằng phiên bản mới hơn.")
    assert latest is not None
    expires_at = _utc(latest.expires_at)
    if expires_at is None or expires_at <= _now_utc():
        _err(409, "PROPOSAL_EXPIRED", "Đề xuất đã hết hiệu lực. Vui lòng yêu cầu báo giá mới.")
    prev = row.status
    row.status = STATUS_ACCEPTED
    row.accepted_proposal_id = latest.id
    _record_activity(
        db, row, actor, "proposal_accepted",
        from_status=prev, to_status=row.status, proposal_id=latest.id,
        message=f"Khách chấp nhận đề xuất v{latest.version} ({latest.event_date} {latest.start_time}-{latest.end_time}, {latest.seats_to_reserve} ghế).",
    )
    db.commit()
    return _serialize(db, row)


@router.post("/event-inquiries/{inquiry_id}/cancellation-requests", response_model=EventInquiryOut)
def customer_request_cancellation(
    inquiry_id: str,
    payload: CancellationRequestIn,
    actor: ActorContext = _CUSTOMER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    return _submit_cancellation_request(db, row, actor, payload)


# ---------------------------------------------------------------------------
# Partner endpoints
# ---------------------------------------------------------------------------


@router.get("/partner/event-inquiries", response_model=list[EventInquiryOut])
def list_partner_inquiries(
    venue_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> list[EventInquiryOut]:
    if not actor.owned_venue_ids:
        return []
    if venue_id and venue_id not in actor.owned_venue_ids:
        _err(403, "EVENT_FORBIDDEN", "Bạn không có quyền xem yêu cầu của nhà hàng này.")
    stmt = select(EventInquiryModel).where(
        EventInquiryModel.venue_id.in_([venue_id] if venue_id else list(actor.owned_venue_ids))
    )
    if status:
        stmt = stmt.where(EventInquiryModel.status == status)
    rows = list(
        db.scalars(
            stmt.order_by(EventInquiryModel.updated_at.desc(), EventInquiryModel.id.desc())
        ).all()
    )
    term = (q or "").strip().lower()
    if term:
        rows = [
            r
            for r in rows
            if term in f"{r.inquiry_code} {r.customer_name} {r.occasion} {r.customer_phone}".lower()
        ]
    return [_serialize(db, row) for row in rows]


@router.get("/partner/event-inquiries/{inquiry_id}", response_model=EventInquiryOut)
def get_partner_inquiry(
    inquiry_id: str,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor)
    return _serialize(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/review", response_model=EventInquiryOut)
def partner_start_review(
    inquiry_id: str,
    payload: OptionalReasonIn | None = None,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version if payload else None)
    if row.status not in SUBMITTED_STATES | {STATUS_REVISION}:
        _err(409, "INVALID_TRANSITION", "Không thể chuyển sang đang xem xét ở trạng thái hiện tại.")
    prev = row.status
    row.status = STATUS_UNDER_REVIEW
    _record_activity(
        db, row, actor, "review_started",
        from_status=prev, to_status=row.status,
        message=(payload.reason if payload else "") or "Đối tác bắt đầu xem xét yêu cầu.",
    )
    db.commit()
    return _serialize(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/clarify", response_model=EventInquiryOut)
def partner_clarify(
    inquiry_id: str,
    payload: MessageActionIn,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status not in PARTNER_MUTABLE_STATES:
        _err(409, "INVALID_TRANSITION", "Không thể yêu cầu làm rõ ở trạng thái hiện tại.")
    prev = row.status
    row.status = STATUS_CLARIFICATION
    _record_activity(
        db, row, actor, "clarification_requested",
        from_status=prev, to_status=row.status, message=payload.message,
    )
    db.commit()
    return _serialize(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/close", response_model=EventInquiryOut)
def partner_close(
    inquiry_id: str,
    payload: MessageActionIn,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    _check_expected_version(row, payload.expected_version)
    if row.status not in PARTNER_MUTABLE_STATES:
        _err(409, "INVALID_TRANSITION", "Không thể đóng yêu cầu ở trạng thái hiện tại.")
    prev = row.status
    row.status = STATUS_CLOSED
    row.closed_reason = payload.message
    _record_activity(
        db, row, actor, "closed_unavailable",
        from_status=prev, to_status=row.status, message=payload.message,
    )
    db.commit()
    return _serialize(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/proposals", response_model=EventInquiryOut)
def partner_send_proposal(
    inquiry_id: str,
    payload: ProposalCreateIn,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    venue, row = _lock_venue_then_inquiry(db, inquiry_id, actor)
    _check_expected_version(row, payload.expected_version)

    latest = _latest_proposal(db, row.id)
    now = _now_utc()
    latest_expired = latest is not None and (_utc(latest.expires_at) or now) <= now
    allowed_status = row.status in (SUBMITTED_STATES | REVIEW_STATES | {STATUS_REVISION}) or (
        row.status == STATUS_PROPOSAL_SENT and latest_expired
    )
    if not allowed_status:
        _err(
            409,
            "INVALID_TRANSITION",
            "Không thể gửi đề xuất mới khi đề xuất hiện tại chưa hết hạn hoặc yêu cầu đã chốt.",
        )

    if _utc(payload.expires_at) <= now:
        _err(422, "INVALID_PROPOSAL", "Hạn hiệu lực đề xuất phải ở tương lai.")

    try:
        slots = expand_30m_slots(payload.start_time, payload.end_time)
    except ValueError as exc:
        _err(422, "INVALID_SLOT_BOUNDARY", str(exc))
        slots = []

    if payload.seats_to_reserve > venue.max_capacity:
        _err(
            422,
            "INVALID_PROPOSAL",
            f"Số ghế giữ chỗ vượt sức chứa tối đa của nhà hàng ({venue.max_capacity}).",
        )

    first_slot_dt = datetime.fromisoformat(
        f"{payload.event_date.isoformat()}T{slots[0]}"
    ).replace(tzinfo=VN_TZ)
    if first_slot_dt <= datetime.now(VN_TZ):
        _err(422, "PAST_DATETIME", "Khoảng thời gian tổ chức phải ở tương lai.")

    now_vn = datetime.now(VN_TZ)
    expire_due_reservations(db, venue.id, commit=False, now=now_vn)
    settings = get_or_create_settings(db, venue, commit_if_created=False, lock_row=True)
    for slot_hhmm in slots:
        ok, message, conflict_info = _check_slot_capacity(
            db, venue, settings, payload.event_date, slot_hhmm, payload.seats_to_reserve, now_vn
        )
        if not ok:
            db.rollback()
            _err(409, "CAPACITY_CONFLICT", message, conflict=conflict_info)

    next_ver = 1 if latest is None else int(latest.version) + 1
    prop_id = f"evp-{uuid4().hex[:16]}"
    proposal = EventProposalModel(
        id=prop_id,
        inquiry_id=row.id,
        version=next_ver,
        menu_summary=payload.menu_summary,
        area=payload.area,
        price_vnd=payload.price_vnd,
        terms=payload.terms,
        event_date=payload.event_date.isoformat(),
        start_time=payload.start_time,
        end_time=payload.end_time,
        seats_to_reserve=payload.seats_to_reserve,
        expires_at=_utc(payload.expires_at) or now,
        created_by=actor.user_id,
        created_at=now,
    )
    db.add(proposal)
    db.flush()
    prev = row.status
    row.status = STATUS_PROPOSAL_SENT
    _record_activity(
        db,
        row,
        actor,
        "proposal_sent",
        from_status=prev,
        to_status=row.status,
        proposal_id=prop_id,
        message=(
            f"Gửi đề xuất v{next_ver}: {payload.price_vnd:,}đ · "
            f"{payload.event_date.isoformat()} {payload.start_time}–{payload.end_time} · "
            f"giữ {payload.seats_to_reserve} ghế."
        ),
    )
    db.commit()
    return _serialize(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/confirm", response_model=EventInquiryOut)
def partner_confirm_event(
    inquiry_id: str,
    payload: ProposalDecisionIn | None = None,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    venue, row = _lock_venue_then_inquiry(db, inquiry_id, actor, require_approved_venue=True)
    _check_expected_version(row, payload.expected_version if payload else None)
    if row.status != STATUS_ACCEPTED:
        _err(409, "INVALID_TRANSITION", "Chỉ xác nhận sau khi khách đã chấp nhận đề xuất.")

    target_id = (payload.proposal_id if payload else None) or row.accepted_proposal_id
    if not target_id or target_id != row.accepted_proposal_id:
        _err(409, "STALE_VERSION", "Phiên bản đề xuất xác nhận không khớp phiên bản khách đã chấp nhận.")

    proposal = db.get(EventProposalModel, target_id)
    if proposal is None or proposal.inquiry_id != row.id:
        _err(409, "STALE_VERSION", "Không tìm thấy đề xuất đã chấp nhận.")
    assert proposal is not None

    try:
        slots = expand_30m_slots(proposal.start_time, proposal.end_time)
    except ValueError as exc:
        _err(422, "INVALID_SLOT_BOUNDARY", str(exc))
        slots = []

    now_vn = datetime.now(VN_TZ)
    expire_due_reservations(db, venue.id, commit=False, now=now_vn)
    settings = get_or_create_settings(db, venue, commit_if_created=False, lock_row=True)
    event_date = date.fromisoformat(proposal.event_date)

    for slot_hhmm in slots:
        ok, message, conflict_info = _check_slot_capacity(
            db, venue, settings, event_date, slot_hhmm, proposal.seats_to_reserve, now_vn
        )
        if not ok:
            db.rollback()
            _err(409, "CAPACITY_CONFLICT", message, conflict=conflict_info)

    now = _now_utc()
    for slot_hhmm in slots:
        db.add(
            EventAllocationModel(
                id=f"eva-{uuid4().hex[:16]}",
                inquiry_id=row.id,
                proposal_id=proposal.id,
                venue_id=venue.id,
                slot_date=proposal.event_date,
                slot_time=slot_hhmm,
                seats_reserved=proposal.seats_to_reserve,
                status=ALLOCATION_ACTIVE,
                created_at=now,
            )
        )
    prev = row.status
    row.status = STATUS_CONFIRMED
    row.confirmed_proposal_id = proposal.id
    _record_activity(
        db,
        row,
        actor,
        "event_confirmed",
        from_status=prev,
        to_status=row.status,
        proposal_id=proposal.id,
        message=(
            f"Đã xác nhận tiệc & giữ {proposal.seats_to_reserve} ghế cho "
            f"{len(slots)} khung giờ ({proposal.event_date} {proposal.start_time}–{proposal.end_time})."
        ),
    )
    db.commit()
    return _serialize(db, row)


@router.post(
    "/partner/event-inquiries/{inquiry_id}/cancellation-requests",
    response_model=EventInquiryOut,
)
def partner_request_cancellation(
    inquiry_id: str,
    payload: CancellationRequestIn,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor, lock=True)
    return _submit_cancellation_request(db, row, actor, payload)


@router.post(
    "/partner/event-inquiries/{inquiry_id}/cancellation-requests/decide",
    response_model=EventInquiryOut,
)
def partner_decide_cancellation(
    inquiry_id: str,
    payload: CancellationDecisionIn,
    actor: ActorContext = _PARTNER,
    db: Session = _DB,
) -> EventInquiryOut:
    return _decide_cancellation(db, inquiry_id, actor, payload)


# ---------------------------------------------------------------------------
# Admin endpoints (UC-A04 read-only audit + cancellation decision)
# ---------------------------------------------------------------------------


@router.get("/admin/event-inquiries", response_model=list[EventInquiryOut])
def admin_list_inquiries(
    venue_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
    _actor: ActorContext = _ADMIN,
    db: Session = _DB,
) -> list[EventInquiryOut]:
    stmt = select(EventInquiryModel)
    if venue_id:
        stmt = stmt.where(EventInquiryModel.venue_id == venue_id)
    if status:
        stmt = stmt.where(EventInquiryModel.status == status)
    rows = list(
        db.scalars(
            stmt.order_by(EventInquiryModel.updated_at.desc(), EventInquiryModel.id.desc())
        ).all()
    )
    term = (q or "").strip().lower()
    if term:
        rows = [
            r
            for r in rows
            if term in f"{r.inquiry_code} {r.customer_name} {r.occasion} {r.venue_id}".lower()
        ]
    return [_serialize(db, row) for row in rows]


@router.get("/admin/event-inquiries/{inquiry_id}", response_model=EventInquiryOut)
def admin_get_inquiry(
    inquiry_id: str,
    actor: ActorContext = _ADMIN,
    db: Session = _DB,
) -> EventInquiryOut:
    row = _load_inquiry(db, inquiry_id, actor)
    return _serialize(db, row)


@router.post(
    "/admin/event-inquiries/{inquiry_id}/cancellation-requests/decide",
    response_model=EventInquiryOut,
)
def admin_decide_cancellation(
    inquiry_id: str,
    payload: CancellationDecisionIn,
    actor: ActorContext = _ADMIN,
    db: Session = _DB,
) -> EventInquiryOut:
    return _decide_cancellation(db, inquiry_id, actor, payload)


# ---------------------------------------------------------------------------
# Shared cancellation helpers
# ---------------------------------------------------------------------------


def _submit_cancellation_request(
    db: Session,
    row: EventInquiryModel,
    actor: ActorContext,
    payload: CancellationRequestIn,
) -> EventInquiryOut:
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_CONFIRMED:
        _err(409, "INVALID_TRANSITION", "Chỉ gửi yêu cầu hủy đối với tiệc đã xác nhận.")
    if row.cancellation_requested_at is not None:
        _err(409, "CANCELLATION_PENDING", "Đang có một yêu cầu hủy chờ xử lý.")
    now = _now_utc()
    row.cancellation_requested_by = actor.user_id
    row.cancellation_requested_role = actor.role
    row.cancellation_reason = payload.reason
    row.cancellation_requested_at = now
    _record_activity(
        db,
        row,
        actor,
        "cancellation_requested",
        from_status=row.status,
        to_status=row.status,
        message=f"Yêu cầu hủy tiệc: {payload.reason}",
    )
    db.commit()
    return _serialize(db, row)


def _decide_cancellation(
    db: Session,
    inquiry_id: str,
    actor: ActorContext,
    payload: CancellationDecisionIn,
) -> EventInquiryOut:
    _venue, row = _lock_venue_then_inquiry(db, inquiry_id, actor)
    _check_expected_version(row, payload.expected_version)
    if row.status != STATUS_CONFIRMED or row.cancellation_requested_at is None:
        _err(409, "NO_CANCELLATION_REQUEST", "Không có yêu cầu hủy đang chờ xử lý.")
    if actor.role == "partner_staff" and (
        row.cancellation_requested_role == "partner_staff"
        or row.cancellation_requested_by == actor.user_id
    ):
        _err(
            403,
            "SELF_APPROVAL_FORBIDDEN",
            "Đối tác không thể tự xử lý yêu cầu hủy do phía đối tác tạo. Vui lòng chờ quản trị viên phê duyệt.",
        )

    now = _now_utc()
    prev = row.status
    row.cancellation_decision_reason = payload.reason
    row.cancellation_decided_by = actor.user_id
    row.cancellation_decided_at = now
    row.cancellation_requested_at = None
    row.cancellation_requested_by = None
    row.cancellation_requested_role = None
    row.cancellation_reason = ""

    if payload.decision == "approve":
        alloc_stmt = select(EventAllocationModel).where(
            EventAllocationModel.inquiry_id == row.id,
            EventAllocationModel.status == ALLOCATION_ACTIVE,
        )
        if _is_pg(db):
            alloc_stmt = alloc_stmt.with_for_update()
        active_allocs = db.scalars(alloc_stmt).all()
        for alloc in active_allocs:
            alloc.status = ALLOCATION_RELEASED
            alloc.released_at = now
            alloc.released_by = actor.user_id
        row.status = STATUS_CANCELLED
        _record_activity(
            db,
            row,
            actor,
            "cancellation_approved",
            from_status=prev,
            to_status=row.status,
            message=f"Đã duyệt hủy và nhả {len(active_allocs)} khung giờ. Lý do: {payload.reason}",
        )
    else:
        _record_activity(
            db,
            row,
            actor,
            "cancellation_rejected",
            from_status=prev,
            to_status=row.status,
            message=f"Từ chối yêu cầu hủy, giữ nguyên sức chứa. Lý do: {payload.reason}",
        )
    db.commit()
    return _serialize(db, row)
