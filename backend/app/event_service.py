"""Customer and partner event inquiries, proposals, and capacity confirmation."""
from datetime import UTC, date, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import ActorContext, require_roles
from .database import get_db
from .models import (
    EventActivityModel,
    EventInquiryModel,
    EventProposalModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    VenueAvailabilitySettingsModel,
    VenueModel,
)
from .reservations_service import (
    _expire_slot_pending,
    _get_approved_venue,
    _occupied_seats,
    current_vn_time,
)

router = APIRouter(prefix="/api", tags=["event-inquiries"])
_DB = Depends(get_db)
_CUSTOMER = Depends(require_roles("customer"))
_PARTNER = Depends(require_roles("partner_staff"))


class InquiryIn(BaseModel):
    venue_id: str
    customer_name: str = Field(min_length=1, max_length=120)
    customer_phone: str = Field(min_length=1, max_length=32)
    occasion: str = Field(min_length=1, max_length=160)
    preferred_date: date
    preferred_time: str = Field(default="19:00", pattern=r"^([01]\d|2[0-3]):(00|30)$")
    party_size: int = Field(ge=1, le=1000)
    budget_min_vnd: int = Field(ge=0)
    budget_max_vnd: int = Field(ge=0)
    special_needs: str = Field(default="", max_length=2000)

    @field_validator("customer_name", "customer_phone", "occasion")
    @classmethod
    def required_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Không được để trống.")
        return value.strip()


class ProposalIn(BaseModel):
    menu: str = Field(min_length=1, max_length=4000)
    room: str = Field(min_length=1, max_length=200)
    price_vnd: int = Field(ge=0)
    terms: str = Field(min_length=1, max_length=4000)
    preferred_time: str = Field(pattern=r"^([01]\d|2[0-3]):(00|30)$")
    expires_at: datetime

    @field_validator("menu", "room", "terms")
    @classmethod
    def required_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Không được để trống.")
        return value.strip()

    @field_validator("expires_at")
    @classmethod
    def aware_expiry(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("expires_at requires a timezone")
        return value


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class AcceptIn(BaseModel):
    proposal_id: str


def _error(status: int, code: str, message: str) -> None:
    raise HTTPException(status_code=status, detail={"code": code, "message": message})


def _get(db: Session, inquiry_id: str, actor: ActorContext, *, lock: bool = False) -> EventInquiryModel:
    stmt = select(EventInquiryModel).where(EventInquiryModel.id == inquiry_id)
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    row = db.scalars(stmt).first()
    if row is None:
        _error(404, "EVENT_NOT_FOUND", "Không tìm thấy yêu cầu tiệc.")
    assert row is not None
    if (actor.role == "customer" and row.customer_id != actor.user_id) or (actor.role == "partner_staff" and row.venue_id not in actor.owned_venue_ids):
        _error(403, "EVENT_FORBIDDEN", "Bạn không có quyền xem yêu cầu này.")
    return row


def _activity(db: Session, row: EventInquiryModel, actor: ActorContext, action: str, message: str = "") -> None:
    now = datetime.now(UTC)
    row.updated_at = now
    row.last_message_preview = message[:300]
    db.add(EventActivityModel(id=f"eva-{uuid4().hex}", inquiry_id=row.id, actor_id=actor.user_id, actor_role=actor.role, action=action, message=message, created_at=now))


def _out(db: Session, row: EventInquiryModel) -> dict:
    proposals = db.scalars(select(EventProposalModel).where(EventProposalModel.inquiry_id == row.id).order_by(EventProposalModel.version)).all()
    activities = db.scalars(select(EventActivityModel).where(EventActivityModel.inquiry_id == row.id).order_by(EventActivityModel.created_at, EventActivityModel.id)).all()
    venue = db.get(VenueModel, row.venue_id)
    return {"id": row.id, "inquiry_code": row.inquiry_code, "venue_id": row.venue_id, "venue_name": venue.name if venue else "", "customer_name": row.customer_name, "customer_phone": row.customer_phone, "occasion": row.occasion, "preferred_date": row.preferred_date, "preferred_time": row.preferred_time, "party_size": row.party_size, "budget_min_vnd": row.budget_min_vnd, "budget_max_vnd": row.budget_max_vnd, "special_needs": row.special_needs, "status": row.status, "proposals": [{"id": p.id, "version": p.version, "menu": p.menu, "room": p.room, "price_vnd": p.price_vnd, "terms": p.terms, "preferred_time": p.preferred_time, "expires_at": p.expires_at, "created_at": p.created_at} for p in proposals], "activities": [{"action": a.action, "message": a.message, "actor_role": a.actor_role, "created_at": a.created_at} for a in activities]}


@router.post("/event-inquiries", status_code=201)
def create_inquiry(payload: InquiryIn, actor: ActorContext = _CUSTOMER, db: Session = _DB) -> dict:
    venue = _get_approved_venue(db, payload.venue_id)
    proposed_when = datetime.fromisoformat(f"{payload.preferred_date}T{payload.preferred_time}").replace(tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
    if proposed_when <= datetime.now(UTC) or payload.budget_min_vnd > payload.budget_max_vnd or payload.party_size > venue.max_capacity:
        _error(422, "INVALID_INQUIRY", "Ngày, ngân sách hoặc số khách không hợp lệ.")
    now = datetime.now(UTC)
    row = EventInquiryModel(id=f"evt-{uuid4().hex}", inquiry_code=f"EV-{uuid4().hex[:8].upper()}", venue_id=venue.id, customer_id=actor.user_id, customer_name=payload.customer_name.strip(), customer_phone=payload.customer_phone.strip(), occasion=payload.occasion.strip(), preferred_date=payload.preferred_date.isoformat(), preferred_time=payload.preferred_time, party_size=payload.party_size, budget_min_vnd=payload.budget_min_vnd, budget_max_vnd=payload.budget_max_vnd, special_needs=payload.special_needs.strip(), status="New", last_message_preview="", created_at=now, updated_at=now)
    db.add(row)
    _activity(db, row, actor, "submitted", payload.special_needs.strip())
    db.commit()
    return _out(db, row)


@router.get("/event-inquiries")
def customer_inquiries(actor: ActorContext = _CUSTOMER, db: Session = _DB) -> list[dict]:
    rows = db.scalars(select(EventInquiryModel).where(EventInquiryModel.customer_id == actor.user_id).order_by(EventInquiryModel.updated_at.desc())).all()
    return [_out(db, row) for row in rows]


@router.get("/partner/event-inquiries")
def partner_inquiries(actor: ActorContext = _PARTNER, db: Session = _DB) -> list[dict]:
    rows = db.scalars(select(EventInquiryModel).where(EventInquiryModel.venue_id.in_(actor.owned_venue_ids)).order_by(EventInquiryModel.updated_at.desc())).all()
    return [_out(db, row) for row in rows]


@router.post("/partner/event-inquiries/{inquiry_id}/proposal")
def propose(inquiry_id: str, payload: ProposalIn, actor: ActorContext = _PARTNER, db: Session = _DB) -> dict:
    row = _get(db, inquiry_id, actor, lock=True)
    if row.status not in {"New", "In discussion", "Clarification requested", "Revision requested", "Proposal sent"} or payload.expires_at <= datetime.now(UTC):
        _error(409, "INVALID_TRANSITION", "Không thể gửi đề xuất trong trạng thái này.")
    previous = db.scalars(select(EventProposalModel).where(EventProposalModel.inquiry_id == row.id).order_by(EventProposalModel.version.desc())).first()
    db.add(EventProposalModel(id=f"evp-{uuid4().hex}", inquiry_id=row.id, version=1 if previous is None else previous.version + 1, menu=payload.menu.strip(), room=payload.room.strip(), price_vnd=payload.price_vnd, terms=payload.terms.strip(), preferred_time=payload.preferred_time, expires_at=payload.expires_at, created_at=datetime.now(UTC)))
    row.status = "Proposal sent"
    _activity(db, row, actor, "proposal_sent")
    db.commit()
    return _out(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/actions/{action}")
def partner_action(inquiry_id: str, action: str, payload: MessageIn, actor: ActorContext = _PARTNER, db: Session = _DB) -> dict:
    row = _get(db, inquiry_id, actor, lock=True)
    if action not in {"clarify", "close"} or row.status not in {"New", "In discussion", "Clarification requested", "Revision requested", "Proposal sent"} or not payload.message.strip():
        _error(409, "INVALID_TRANSITION", "Không thể thực hiện thao tác này.")
    row.status = "Clarification requested" if action == "clarify" else "Closed"
    _activity(db, row, actor, action, payload.message.strip())
    db.commit()
    return _out(db, row)


@router.post("/event-inquiries/{inquiry_id}/actions/{action}")
def customer_action(inquiry_id: str, action: str, payload: MessageIn, actor: ActorContext = _CUSTOMER, db: Session = _DB) -> dict:
    row = _get(db, inquiry_id, actor, lock=True)
    valid = (action == "reply" and row.status == "Clarification requested") or (action == "revise" and row.status == "Proposal sent")
    if not valid or not payload.message.strip():
        _error(409, "INVALID_TRANSITION", "Không thể thực hiện thao tác này.")
    row.status = "In discussion" if action == "reply" else "Revision requested"
    _activity(db, row, actor, action, payload.message.strip())
    db.commit()
    return _out(db, row)


@router.post("/event-inquiries/{inquiry_id}/accept")
def accept(inquiry_id: str, payload: AcceptIn, actor: ActorContext = _CUSTOMER, db: Session = _DB) -> dict:
    row = _get(db, inquiry_id, actor, lock=True)
    proposal = db.scalars(select(EventProposalModel).where(EventProposalModel.inquiry_id == row.id).order_by(EventProposalModel.version.desc())).first()
    expiry = proposal.expires_at.replace(tzinfo=UTC) if proposal and proposal.expires_at.tzinfo is None else proposal.expires_at if proposal else None
    if row.status != "Proposal sent" or not proposal or proposal.id != payload.proposal_id or expiry <= datetime.now(UTC):
        _error(409, "INVALID_PROPOSAL", "Đề xuất đã thay đổi hoặc hết hiệu lực.")
    row.status = "Customer accepted"
    _activity(db, row, actor, "accepted", proposal.id)
    db.commit()
    return _out(db, row)


@router.post("/partner/event-inquiries/{inquiry_id}/confirm")
def confirm(inquiry_id: str, actor: ActorContext = _PARTNER, db: Session = _DB) -> dict:
    row = _get(db, inquiry_id, actor, lock=True)
    if row.status != "Customer accepted":
        _error(409, "INVALID_TRANSITION", "Khách chưa chấp nhận đề xuất.")
    proposal = db.scalars(select(EventProposalModel).where(EventProposalModel.inquiry_id == row.id).order_by(EventProposalModel.version.desc())).first()
    if proposal is None:
        _error(409, "MISSING_PROPOSAL", "Không tìm thấy đề xuất.")
    assert proposal is not None
    venue = _get_approved_venue(db, row.venue_id, lock_row=True)
    when = datetime.fromisoformat(f"{row.preferred_date}T{proposal.preferred_time}").replace(tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
    if when <= datetime.now(UTC):
        _error(409, "EVENT_PAST", "Thời gian tổ chức đã qua.")
    settings = db.get(VenueAvailabilitySettingsModel, row.venue_id)
    if settings is None:
        _error(409, "SCHEDULE_MISSING", "Nhà hàng chưa cấu hình lịch và sức chứa.")
    assert settings is not None
    opening = next((h for h in settings.operating_hours if h.day_of_week == when.weekday() and h.is_active and h.open_time <= when.time() < h.close_time), None)
    blocked = any(b.status == "Active" and b.blocked_date == when.date() and b.start_time <= when.time() < b.end_time for b in settings.blocked_slots)
    _expire_slot_pending(db, row.venue_id, row.preferred_date, proposal.preferred_time, current_vn_time())
    db.flush()
    used = _occupied_seats(db, row.venue_id, row.preferred_date, proposal.preferred_time)
    if opening is None or blocked or used + row.party_size > min(settings.default_slot_capacity, venue.max_capacity):
        _error(409, "EVENT_CAPACITY_CONFLICT", "Khung giờ không còn đủ sức chứa.")
    now = datetime.now(UTC)
    reservation = ReservationModel(id=f"res-{uuid4().hex[:10]}", reservation_code=f"DV-{uuid4().hex[:6].upper()}", venue_id=row.venue_id, customer_id=row.customer_id, customer_name=row.customer_name, customer_phone=row.customer_phone, reserved_date=row.preferred_date, reserved_time=proposal.preferred_time, party_size=row.party_size, special_requests=f"Tiệc {row.inquiry_code}: {row.special_needs}", status="Confirmed", response_deadline=now, cancellation_deadline=when.astimezone(UTC) - timedelta(hours=2), created_at=now, updated_at=now)
    db.add(reservation)
    db.add(ReservationStatusHistoryModel(id=f"hist-{uuid4().hex}", reservation_id=reservation.id, from_state=None, to_state="Confirmed", actor_id=actor.user_id, actor_role=actor.role, reason=f"Xác nhận tiệc {row.inquiry_code}", created_at=now))
    row.status = "Confirmed"
    _activity(db, row, actor, "confirmed", reservation.id)
    db.commit()
    return _out(db, row)
