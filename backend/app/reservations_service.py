from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .auth import ActorContext
from .availability_service import (
    RESERVATION_EXPIRED_REASON,
    calculate_public_availability,
    get_or_create_settings,
)
from .constants import (
    DEFAULT_PAGE_SIZE,
    RESERVATION_ARRIVAL_GRACE_MINUTES,
    RESERVATION_CANCELLATION_HOURS,
    RESERVATION_CHECKIN_WINDOW_MINUTES,
    RESERVATION_RESPONSE_MINUTES,
    SLOT_GRANULARITY_MINUTES,
    SLOT_STEP,
)
from .email_verification import verified_customer_email
from .event_capacity import active_event_seats_for_slot
from .models import (
    CancellationEmailModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    VenueAvailabilitySettingsModel,
    VenueModel,
    VenueOperatingHoursModel,
)
from .schemas import (
    ReservationCreateIn,
    ReservationListResponse,
    ReservationOut,
    ReservationStatusHistoryOut,
    VenueAvailabilityOut,
)

VN_TZ = timezone(timedelta(hours=7))

STATE_PENDING = "Pending confirmation"
STATE_CONFIRMED = "Confirmed"
STATE_DECLINED = "Declined"
STATE_EXPIRED = "Expired"
STATE_CANCELLED_CUSTOMER = "Cancelled by customer"
STATE_CANCELLED_RESTAURANT = "Cancelled by restaurant"
STATE_COMPLETED = "Completed"
STATE_NO_SHOW = "No-show"

ACTIVE_HOLD_STATES = (STATE_PENDING, STATE_CONFIRMED)


def current_vn_time() -> datetime:
    return datetime.now(VN_TZ)


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC).astimezone(VN_TZ)
    return dt.astimezone(VN_TZ)


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=VN_TZ).astimezone(UTC)
    return dt.astimezone(UTC)


def _raise_api_error(
    status_code: int,
    code: str,
    message: str,
    **extra: Any,
) -> HTTPException:
    detail: dict[str, Any] = {
        "code": code,
        "message": message,
        "request_id": uuid4().hex[:12],
        **extra,
    }
    return HTTPException(status_code=status_code, detail=detail)


def _parse_hhmm(raw: str) -> time | None:
    parts = raw.strip().split(":")
    if len(parts) != 2:
        return None
    try:
        hour, minute = int(parts[0]), int(parts[1])
        return time(hour=hour, minute=minute)
    except ValueError:
        return None


def _generate_slots_from_settings(
    venue_obj: VenueModel,
    settings: VenueAvailabilitySettingsModel,
    target_date: date,
) -> tuple[list[tuple[str, int]], VenueOperatingHoursModel | None]:
    """Build ordered 30-minute time slots from F7 operating hours and F3 promos."""
    hour_row = next(
        (
            row
            for row in settings.operating_hours
            if row.day_of_week == target_date.weekday() and row.is_active
        ),
        None,
    )
    if hour_row is None:
        return [], None

    venue: Any = venue_obj
    target_iso = target_date.isoformat()
    discount_map: dict[str, int] = {}
    for slot in venue.available_slots or []:
        if slot.get("date") in (None, "", target_iso):
            t_str = str(slot.get("time", "")).strip()
            if t_str:
                discount_map[t_str] = int(slot.get("discount_percent", 0))

    cursor = datetime.combine(target_date, hour_row.open_time)
    end_dt = datetime.combine(target_date, hour_row.close_time)
    slots: list[tuple[str, int]] = []
    while cursor < end_dt:
        hhmm = cursor.strftime("%H:%M")
        slots.append((hhmm, discount_map.get(hhmm, 0)))
        cursor += SLOT_STEP
    return slots, hour_row


def _is_slot_blocked(
    settings: VenueAvailabilitySettingsModel,
    target_date: date,
    slot_time: time,
) -> bool:
    slot_start_m = slot_time.hour * 60 + slot_time.minute
    slot_end_m = slot_start_m + SLOT_GRANULARITY_MINUTES
    for row in settings.blocked_slots:
        if row.status != "Active" or row.blocked_date != target_date:
            continue
        block_start_m = row.start_time.hour * 60 + row.start_time.minute
        block_end_m = row.end_time.hour * 60 + row.end_time.minute
        if slot_start_m < block_end_m and slot_end_m > block_start_m:
            return True
    return False


def _suggest_adjacent_slots(
    db: Session,
    venue: VenueModel,
    settings: VenueAvailabilitySettingsModel,
    target_date: date,
    slot_index: int,
    valid_slots: list[str],
    party_size: int,
    ref_now: datetime,
    effective_capacity: int,
) -> list[str]:
    adjacent: list[str] = []
    date_iso = target_date.isoformat()
    for offset in (-1, 1):
        adj_idx = slot_index + offset
        if not (0 <= adj_idx < len(valid_slots)):
            continue
        adj_time = valid_slots[adj_idx]
        adj_t = _parse_hhmm(adj_time)
        if adj_t is None:
            continue
        if _reserved_datetime(date_iso, adj_time) <= ref_now:
            continue
        if _is_slot_blocked(settings, target_date, adj_t):
            continue
        _expire_slot_pending(db, venue.id, date_iso, adj_time, ref_now)
        adj_rem = effective_capacity - _occupied_seats(db, venue.id, date_iso, adj_time)
        if adj_rem >= party_size:
            adjacent.append(adj_time)
    return adjacent


def _reserved_datetime(reserved_date: str, reserved_time: str) -> datetime:
    d_obj = date.fromisoformat(reserved_date)
    t_obj = _parse_hhmm(reserved_time)
    if t_obj is None:
        raise ValueError("Invalid time")
    return datetime.combine(d_obj, t_obj, tzinfo=VN_TZ)


def _append_history(
    db: Session,
    reservation_id: str,
    from_state: str | None,
    to_state: str,
    actor_id: str,
    actor_role: str,
    reason: str,
    timestamp: datetime,
) -> ReservationStatusHistoryModel:
    entry = ReservationStatusHistoryModel(
        id=f"rhist-{uuid4().hex[:12]}",
        reservation_id=reservation_id,
        from_state=from_state,
        to_state=to_state,
        actor_id=actor_id,
        actor_role=actor_role,
        reason=reason,
        created_at=_to_utc(timestamp),
    )
    db.add(entry)
    return entry


def _expire_if_stale(
    db: Session,
    reservation_obj: ReservationModel,
    now: datetime,
) -> bool:
    reservation: Any = reservation_obj
    if (
        reservation.status == STATE_PENDING
        and now > _ensure_aware(reservation.response_deadline)
    ):
        prev = reservation.status
        reservation.status = STATE_EXPIRED
        reservation.updated_at = _to_utc(now)
        _append_history(
            db=db,
            reservation_id=reservation.id,
            from_state=prev,
            to_state=STATE_EXPIRED,
            actor_id="system",
            actor_role="system",
            reason=RESERVATION_EXPIRED_REASON,
            timestamp=now,
        )
        return True
    return False


def _expire_slot_pending(
    db: Session,
    venue_id: str,
    reserved_date: str,
    reserved_time: str,
    now: datetime,
) -> None:
    pending_rows = (
        db.query(ReservationModel)
        .filter(
            ReservationModel.venue_id == venue_id,
            ReservationModel.reserved_date == reserved_date,
            ReservationModel.reserved_time == reserved_time,
            ReservationModel.status == STATE_PENDING,
        )
        .all()
    )
    changed = False
    for row in pending_rows:
        if _expire_if_stale(db, row, now):
            changed = True
    if changed:
        db.flush()


def _occupied_seats(
    db: Session,
    venue_id: str,
    reserved_date: str,
    reserved_time: str,
    exclude_reservation_id: str | None = None,
) -> int:
    rows: list[Any] = (
        db.query(ReservationModel)
        .filter(
            ReservationModel.venue_id == venue_id,
            ReservationModel.reserved_date == reserved_date,
            ReservationModel.reserved_time == reserved_time,
            ReservationModel.status.in_(ACTIVE_HOLD_STATES),
        )
        .all()
    )
    f5_seats = sum(
        int(r.party_size) for r in rows if str(r.id) != exclude_reservation_id
    )
    f6_seats = active_event_seats_for_slot(db, venue_id, reserved_date, reserved_time)
    return f5_seats + f6_seats


def _get_approved_venue(
    db: Session, venue_id: str, lock_row: bool = False
) -> VenueModel:
    query = db.query(VenueModel).filter(
        VenueModel.id == venue_id,
        VenueModel.status == "approved",
    )
    if (
        lock_row
        and db.bind is not None
        and db.bind.dialect.name == "postgresql"
    ):
        query = query.with_for_update()
    venue = query.first()
    if venue is None:
        raise _raise_api_error(
            404,
            "VENUE_NOT_FOUND",
            "Approved venue not found.",
        )
    return venue


def _to_reservation_out(
    reservation_obj: ReservationModel,
    venue_obj: VenueModel | None = None,
) -> ReservationOut:
    reservation: Any = reservation_obj
    target_venue: Any = venue_obj or reservation.venue
    history_items = [
        ReservationStatusHistoryOut.model_validate(h)
        for h in sorted(
            reservation.status_history,
            key=lambda item: _ensure_aware(item.created_at),
        )
    ]
    return ReservationOut(
        id=reservation.id,
        reservation_code=reservation.reservation_code,
        venue_id=reservation.venue_id,
        venue_name=target_venue.name if target_venue else "",
        venue_hotline=target_venue.contact_phone if target_venue else "",
        customer_id=reservation.customer_id,
        customer_name=reservation.customer_name,
        customer_phone=reservation.customer_phone,
        reserved_date=reservation.reserved_date,
        reserved_time=reservation.reserved_time,
        party_size=reservation.party_size,
        special_requests=reservation.special_requests,
        status=reservation.status,
        response_deadline=_ensure_aware(reservation.response_deadline),
        cancellation_deadline=_ensure_aware(reservation.cancellation_deadline),
        created_at=_ensure_aware(reservation.created_at),
        updated_at=_ensure_aware(reservation.updated_at),
        status_history=history_items,
    )


def get_venue_availability(
    db: Session,
    venue_id: str,
    reserved_date: str,
    party_size: int,
    now: datetime | None = None,
) -> VenueAvailabilityOut:
    return calculate_public_availability(
        db, venue_id, reserved_date, party_size, now=now
    )


def create_reservation(
    db: Session,
    actor: ActorContext,
    payload: ReservationCreateIn,
    now: datetime | None = None,
) -> tuple[ReservationOut, bool]:
    ref_now = _ensure_aware(now) if now else _ensure_aware(current_vn_time())

    if payload.idempotency_key:
        existing = (
            db.query(ReservationModel)
            .options(
                selectinload(ReservationModel.status_history),
                selectinload(ReservationModel.venue),
            )
            .filter(
                ReservationModel.customer_id == actor.user_id,
                ReservationModel.idempotency_key == payload.idempotency_key,
            )
            .first()
        )
        if existing is not None:
            return _to_reservation_out(existing), False

    venue: Any = _get_approved_venue(db, payload.venue_id, lock_row=True)

    try:
        reserved_dt = _reserved_datetime(
            payload.reserved_date, payload.reserved_time
        )
    except ValueError as exc:
        raise _raise_api_error(
            422,
            "INVALID_DATETIME",
            "Invalid reservation date or time slot.",
        ) from exc

    if reserved_dt <= ref_now:
        raise _raise_api_error(
            422,
            "PAST_DATETIME",
            "Reservation date and time must be in the future.",
        )

    settings = get_or_create_settings(
        db, venue, commit_if_created=False, lock_row=True
    )
    slots_cfg, hour_row = _generate_slots_from_settings(
        venue, settings, reserved_dt.date()
    )
    if hour_row is None:
        raise _raise_api_error(
            409,
            "VENUE_CLOSED",
            "Venue is closed on the requested date.",
        )

    if payload.party_size > venue.max_capacity:
        raise _raise_api_error(
            422,
            "PARTY_SIZE_EXCEEDS_CAPACITY",
            f"Party size exceeds venue maximum capacity ({venue.max_capacity}).",
        )

    valid_slots = [t for t, _disc in slots_cfg]
    if payload.reserved_time not in valid_slots:
        raise _raise_api_error(
            422,
            "INVALID_SLOT",
            f"Requested time must align with venue operating hours and {SLOT_GRANULARITY_MINUTES}-minute service slots.",
        )

    effective_capacity = min(
        int(venue.max_capacity), int(settings.default_slot_capacity)
    )
    slot_idx = valid_slots.index(payload.reserved_time)

    if _is_slot_blocked(settings, reserved_dt.date(), reserved_dt.time()):
        adjacent = _suggest_adjacent_slots(
            db,
            venue,
            settings,
            reserved_dt.date(),
            slot_idx,
            valid_slots,
            payload.party_size,
            ref_now,
            effective_capacity,
        )
        raise _raise_api_error(
            409,
            "SLOT_BLOCKED",
            "Selected time slot is blocked by the restaurant.",
            suggested_slots=adjacent,
        )

    _expire_slot_pending(
        db, venue.id, payload.reserved_date, payload.reserved_time, ref_now
    )
    used = _occupied_seats(
        db, venue.id, payload.reserved_date, payload.reserved_time
    )
    remaining = effective_capacity - used
    if remaining < payload.party_size:
        adjacent = _suggest_adjacent_slots(
            db,
            venue,
            settings,
            reserved_dt.date(),
            slot_idx,
            valid_slots,
            payload.party_size,
            ref_now,
            effective_capacity,
        )
        raise _raise_api_error(
            409,
            "SLOT_FULL",
            "Selected time slot does not have enough remaining capacity.",
            suggested_slots=adjacent,
        )

    res_id = f"res-{uuid4().hex[:10]}"
    res_code = f"DV-{uuid4().hex[:6].upper()}"
    response_deadline = ref_now + timedelta(minutes=RESERVATION_RESPONSE_MINUTES)
    cancellation_deadline = reserved_dt - timedelta(hours=RESERVATION_CANCELLATION_HOURS)

    reservation = ReservationModel(
        id=res_id,
        reservation_code=res_code,
        venue_id=venue.id,
        customer_id=actor.user_id,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        customer_email=payload.customer_email,
        reserved_date=payload.reserved_date,
        reserved_time=payload.reserved_time,
        party_size=payload.party_size,
        special_requests=payload.special_requests.strip(),
        status=STATE_PENDING,
        idempotency_key=payload.idempotency_key,
        response_deadline=_to_utc(response_deadline),
        cancellation_deadline=_to_utc(cancellation_deadline),
        created_at=_to_utc(ref_now),
        updated_at=_to_utc(ref_now),
    )
    db.add(reservation)
    try:
        db.flush()
        _append_history(
            db=db,
            reservation_id=res_id,
            from_state=None,
            to_state=STATE_PENDING,
            actor_id=actor.user_id,
            actor_role=actor.role,
            reason="Khách đã gửi yêu cầu đặt bàn.",
            timestamp=ref_now,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        if payload.idempotency_key:
            existing = (
                db.query(ReservationModel)
                .options(
                    selectinload(ReservationModel.status_history),
                    selectinload(ReservationModel.venue),
                )
                .filter(
                    ReservationModel.customer_id == actor.user_id,
                    ReservationModel.idempotency_key == payload.idempotency_key,
                )
                .first()
            )
            if existing is not None:
                return _to_reservation_out(existing), False
        raise
    db.refresh(reservation)
    return _to_reservation_out(reservation, venue), True


def _load_reservation_or_404(
    db: Session, reservation_id: str, *, lock_row: bool = False
) -> ReservationModel:
    query = (
        db.query(ReservationModel)
        .options(
            selectinload(ReservationModel.status_history),
            selectinload(ReservationModel.venue),
        )
        .filter(ReservationModel.id == reservation_id)
    )
    if (
        lock_row
        and db.bind is not None
        and db.bind.dialect.name == "postgresql"
    ):
        query = query.with_for_update()
    row = query.first()
    if row is None:
        raise _raise_api_error(
            404,
            "RESERVATION_NOT_FOUND",
            "Reservation not found.",
        )
    return row


def list_customer_reservations(
    db: Session,
    actor: ActorContext,
    status_filter: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    now: datetime | None = None,
) -> ReservationListResponse:
    ref_now = now or current_vn_time()
    all_rows: list[Any] = (
        db.query(ReservationModel)
        .options(
            selectinload(ReservationModel.status_history),
            selectinload(ReservationModel.venue),
        )
        .filter(ReservationModel.customer_id == actor.user_id)
        .order_by(ReservationModel.created_at.desc())
        .all()
    )

    changed = False
    for row in all_rows:
        if _expire_if_stale(db, row, ref_now):
            changed = True
    if changed:
        db.commit()

    if status_filter:
        all_rows = [r for r in all_rows if r.status == status_filter]

    total = len(all_rows)
    start = (page - 1) * page_size
    paged = all_rows[start : start + page_size]
    return ReservationListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[_to_reservation_out(r) for r in paged],
    )


def get_customer_reservation(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id)
    if row.customer_id != actor.user_id:
        raise _raise_api_error(
            403,
            "FORBIDDEN_RESERVATION",
            "You can only inspect your own reservations.",
        )
    if _expire_if_stale(db, row, ref_now):
        db.commit()
    return _to_reservation_out(row)


def cancel_by_customer(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    reason: str,
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id, lock_row=True)
    if row.customer_id != actor.user_id:
        raise _raise_api_error(
            403,
            "FORBIDDEN_RESERVATION",
            "You can only cancel your own reservations.",
        )

    if _expire_if_stale(db, row, ref_now):
        db.commit()
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            "Reservation has expired and cannot be cancelled.",
        )

    if row.status != STATE_CONFIRMED:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot cancel reservation in state '{row.status}'.",
        )

    if ref_now > _ensure_aware(row.cancellation_deadline):
        hotline = row.venue.contact_phone if row.venue else ""
        raise _raise_api_error(
            409,
            "CANCELLATION_CUTOFF_PASSED",
            f"Less than {RESERVATION_CANCELLATION_HOURS} hours remain before reserved time. Contact restaurant.",
            venue_hotline=hotline,
        )

    prev = row.status
    row.status = STATE_CANCELLED_CUSTOMER
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_CANCELLED_CUSTOMER,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason=reason.strip(),
        timestamp=ref_now,
    )
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row)


def _enforce_partner_ownership(actor: ActorContext, venue_id: str) -> None:
    if venue_id not in actor.owned_venue_ids:
        raise _raise_api_error(
            403,
            "FORBIDDEN_VENUE",
            "Partner staff is not authorized for this venue.",
        )


def list_partner_reservations(
    db: Session,
    actor: ActorContext,
    venue_id: str | None = None,
    status_filter: str | None = None,
    reserved_date: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    now: datetime | None = None,
) -> ReservationListResponse:
    ref_now = now or current_vn_time()
    if venue_id is not None:
        _enforce_partner_ownership(actor, venue_id)
        target_venues = frozenset({venue_id})
    else:
        target_venues = actor.owned_venue_ids

    if not target_venues:
        return ReservationListResponse(
            total=0, page=page, page_size=page_size, items=[]
        )

    all_rows: list[Any] = (
        db.query(ReservationModel)
        .options(
            selectinload(ReservationModel.status_history),
            selectinload(ReservationModel.venue),
        )
        .filter(ReservationModel.venue_id.in_(list(target_venues)))
        .order_by(ReservationModel.created_at.desc())
        .all()
    )

    changed = False
    for row in all_rows:
        if _expire_if_stale(db, row, ref_now):
            changed = True
    if changed:
        db.commit()

    if status_filter:
        all_rows = [r for r in all_rows if r.status == status_filter]
    if reserved_date:
        all_rows = [r for r in all_rows if r.reserved_date == reserved_date]

    total = len(all_rows)
    start = (page - 1) * page_size
    paged = all_rows[start : start + page_size]
    return ReservationListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[_to_reservation_out(r) for r in paged],
    )


def partner_confirm(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id)
    _enforce_partner_ownership(actor, str(row.venue_id))

    if _expire_if_stale(db, row, ref_now):
        db.commit()
        raise _raise_api_error(
            409,
            "RESERVATION_EXPIRED",
            f"{RESERVATION_RESPONSE_MINUTES}-minute partner response window has expired.",
        )

    if row.status != STATE_PENDING:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot confirm reservation in state '{row.status}'.",
        )

    venue: Any = _get_approved_venue(db, str(row.venue_id), lock_row=True)
    db.refresh(row)
    if _expire_if_stale(db, row, ref_now):
        db.commit()
        raise _raise_api_error(
            409,
            "RESERVATION_EXPIRED",
            f"{RESERVATION_RESPONSE_MINUTES}-minute partner response window has expired.",
        )
    if row.status != STATE_PENDING:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot confirm reservation in state '{row.status}'.",
        )

    settings = get_or_create_settings(
        db, venue, commit_if_created=False, lock_row=True
    )
    reserved_dt = _reserved_datetime(row.reserved_date, row.reserved_time)
    slots_cfg, hour_row = _generate_slots_from_settings(
        venue, settings, reserved_dt.date()
    )
    if hour_row is None:
        raise _raise_api_error(
            409,
            "VENUE_CLOSED",
            "Venue is closed on the reservation date.",
        )
    valid_slots = [t for t, _disc in slots_cfg]
    if row.reserved_time not in valid_slots:
        raise _raise_api_error(
            409,
            "INVALID_SLOT",
            "Reservation time is outside current venue operating hours.",
        )
    if _is_slot_blocked(settings, reserved_dt.date(), reserved_dt.time()):
        raise _raise_api_error(
            409,
            "SLOT_BLOCKED",
            "Cannot confirm reservation while the time slot is blocked.",
        )

    _expire_slot_pending(
        db, venue.id, row.reserved_date, row.reserved_time, ref_now
    )
    used_other = _occupied_seats(
        db,
        venue.id,
        row.reserved_date,
        row.reserved_time,
        exclude_reservation_id=row.id,
    )
    effective_capacity = min(
        int(venue.max_capacity), int(settings.default_slot_capacity)
    )
    if effective_capacity - used_other < row.party_size:
        raise _raise_api_error(
            409,
            "INSUFFICIENT_CAPACITY",
            "Remaining slot capacity is insufficient to confirm this booking.",
        )

    prev = row.status
    row.status = STATE_CONFIRMED
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_CONFIRMED,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason="Nhà hàng đã kiểm tra lại chỗ trống và xác nhận đặt bàn.",
        timestamp=ref_now,
    )
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row, venue)


def partner_decline(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    reason: str,
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id, lock_row=True)
    _enforce_partner_ownership(actor, row.venue_id)

    if _expire_if_stale(db, row, ref_now):
        db.commit()
        raise _raise_api_error(
            409,
            "RESERVATION_EXPIRED",
            f"{RESERVATION_RESPONSE_MINUTES}-minute partner response window has expired.",
        )

    if row.status != STATE_PENDING:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot decline reservation in state '{row.status}'.",
        )

    prev = row.status
    row.status = STATE_DECLINED
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_DECLINED,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason=reason.strip(),
        timestamp=ref_now,
    )
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row)


def partner_cancel(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    reason: str,
    now: datetime | None = None,
    partner_name: str = "",
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id, lock_row=True)
    _enforce_partner_ownership(actor, row.venue_id)

    if row.status != STATE_CONFIRMED:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot operationally cancel reservation in state '{row.status}'.",
        )

    reserved_dt = _reserved_datetime(row.reserved_date, row.reserved_time)
    grace_end = reserved_dt + timedelta(minutes=RESERVATION_ARRIVAL_GRACE_MINUTES)
    if _ensure_aware(ref_now) > grace_end:
        raise _raise_api_error(
            409,
            "PARTNER_CANCEL_WINDOW_PASSED",
            f"Cannot operationally cancel reservation after the {RESERVATION_ARRIVAL_GRACE_MINUTES}-minute arrival grace period. Mark as no-show instead.",
        )

    prev = row.status
    row.status = STATE_CANCELLED_RESTAURANT
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_CANCELLED_RESTAURANT,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason=reason.strip(),
        timestamp=ref_now,
    )
    recipient = verified_customer_email(db, row.customer_id, row.customer_email)
    if recipient:
        db.add(CancellationEmailModel(
            reservation_id=row.id, recipient=recipient, recipient_verified=True,
            partner_name=partner_name.strip() or actor.user_id, message=reason.strip(),
            status="pending", attempts=0, next_attempt_at=_to_utc(ref_now),
        ))
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row)


def partner_check_in(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id, lock_row=True)
    _enforce_partner_ownership(actor, row.venue_id)

    if row.status != STATE_CONFIRMED:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot check in reservation in state '{row.status}'.",
        )

    reserved_dt = _reserved_datetime(row.reserved_date, row.reserved_time)
    window_start = reserved_dt - timedelta(minutes=RESERVATION_CHECKIN_WINDOW_MINUTES)
    window_end = reserved_dt + timedelta(minutes=RESERVATION_CHECKIN_WINDOW_MINUTES)
    if ref_now < window_start or ref_now > window_end:
        raise _raise_api_error(
            409,
            "OUTSIDE_CHECKIN_WINDOW",
            f"Check-in allowed only within +-{RESERVATION_CHECKIN_WINDOW_MINUTES} minutes of reserved time.",
        )

    prev = row.status
    row.status = STATE_COMPLETED
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_COMPLETED,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason="Nhà hàng đã xác nhận khách đến nhận bàn.",
        timestamp=ref_now,
    )
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row)


def partner_no_show(
    db: Session,
    actor: ActorContext,
    reservation_id: str,
    reason: str = "",
    now: datetime | None = None,
) -> ReservationOut:
    ref_now = now or current_vn_time()
    row: Any = _load_reservation_or_404(db, reservation_id, lock_row=True)
    _enforce_partner_ownership(actor, row.venue_id)

    if row.status != STATE_CONFIRMED:
        raise _raise_api_error(
            409,
            "INVALID_STATE_TRANSITION",
            f"Cannot mark no-show for reservation in state '{row.status}'.",
        )

    reserved_dt = _reserved_datetime(row.reserved_date, row.reserved_time)
    grace_end = reserved_dt + timedelta(minutes=RESERVATION_ARRIVAL_GRACE_MINUTES)
    if ref_now <= grace_end:
        raise _raise_api_error(
            409,
            "GRACE_PERIOD_ACTIVE",
            f"{RESERVATION_ARRIVAL_GRACE_MINUTES}-minute arrival grace period has not elapsed yet.",
        )

    prev = row.status
    row.status = STATE_NO_SHOW
    row.updated_at = _to_utc(ref_now)
    _append_history(
        db=db,
        reservation_id=row.id,
        from_state=prev,
        to_state=STATE_NO_SHOW,
        actor_id=actor.user_id,
        actor_role=actor.role,
        reason=reason.strip()
        or f"Khách không đến trong thời gian chờ {RESERVATION_ARRIVAL_GRACE_MINUTES} phút.",
        timestamp=ref_now,
    )
    db.commit()
    db.refresh(row)
    return _to_reservation_out(row)


def admin_search_reservations(
    db: Session,
    q: str | None = None,
    venue_id: str | None = None,
    status_filter: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> ReservationListResponse:
    query = db.query(ReservationModel).options(
        selectinload(ReservationModel.status_history),
        selectinload(ReservationModel.venue),
    )
    if venue_id:
        query = query.filter(ReservationModel.venue_id == venue_id)
    if status_filter:
        query = query.filter(ReservationModel.status == status_filter)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                ReservationModel.id.ilike(like),
                ReservationModel.reservation_code.ilike(like),
                ReservationModel.customer_id.ilike(like),
                ReservationModel.customer_name.ilike(like),
            )
        )

    rows = query.order_by(ReservationModel.created_at.desc()).all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return ReservationListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[_to_reservation_out(r) for r in paged],
    )


def admin_get_reservation(
    db: Session, reservation_id: str
) -> ReservationOut:
    row = _load_reservation_or_404(db, reservation_id)
    return _to_reservation_out(row)
