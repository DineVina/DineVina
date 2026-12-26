from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .auth import ActorContext
from .constants import (
    DEFAULT_OPERATING_HOURS,
    DEFAULT_PAGE_SIZE,
    DEFAULT_SLOT_CAPACITY_LIMIT,
    DEFAULT_VENUE_CAPACITY,
    SLOT_GRANULARITY_MINUTES,
    SLOT_STEP,
)
from .event_capacity import (
    active_event_seats_by_date,
    future_active_event_allocations,
)
from .models import (
    EventInquiryModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    VenueAvailabilitySettingsModel,
    VenueBlockedSlotModel,
    VenueModel,
    VenueOperatingHoursModel,
)
from .reservation_expiry_email import queue_expiry_emails
from .schemas import (
    AvailabilitySettingsOut,
    AvailabilitySettingsUpdateIn,
    BlockedSlotCreateIn,
    BlockedSlotOut,
    DashboardEventOut,
    DashboardEventQueue,
    DashboardReservationOut,
    DashboardReservationQueue,
    DashboardSummaryOut,
    OperatingHourItem,
    PartnerDashboardOut,
    SlotAvailabilityItemOut,
    VenueAvailabilityOut,
)

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ACTIVE_HOLD_STATES = {"Pending confirmation", "Confirmed"}
OPEN_EVENT_STATUSES = {
    "New",
    "In discussion",
    "Submitted",
    "Under review",
    "Clarification requested",
    "Proposal sent",
    "Revision requested",
    "Proposal accepted",
}
RESERVATION_EXPIRED_REASON = "Đã hết thời hạn phản hồi của nhà hàng."
VENUE_CLOSED_REASON = "Nhà hàng đóng cửa vào ngày này."


def _api_error(status_code: int, code: str, message: str, **extra):
    detail = {"code": code, "message": message}
    detail.update(extra)
    raise HTTPException(status_code=status_code, detail=detail)


def _is_postgresql(db: Session) -> bool:
    return db.bind is not None and db.bind.dialect.name == "postgresql"


def _parse_date(value: str, field: str = "date") -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        _api_error(422, "VALIDATION_ERROR", f"{field} must be a valid YYYY-MM-DD date.")


def _parse_time(value: str, field: str = "time") -> time:
    try:
        return time.fromisoformat(value)
    except ValueError:
        _api_error(422, "VALIDATION_ERROR", f"{field} must be a valid HH:MM time.")


def _minutes(value: time) -> int:
    return value.hour * 60 + value.minute


def _overlaps_minutes(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return a_start < b_end and a_end > b_start


def _overlaps(a_start: time, a_end: time, b_start: time, b_end: time) -> bool:
    return _overlaps_minutes(
        _minutes(a_start), _minutes(a_end), _minutes(b_start), _minutes(b_end)
    )


def _ensure_aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC).astimezone(VN_TZ)
    return value.astimezone(VN_TZ)


def _to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=VN_TZ).astimezone(UTC)
    return value.astimezone(UTC)


def _now() -> datetime:
    return datetime.now(VN_TZ)


def get_venue_or_404(
    db: Session, venue_id: str, *, lock_row: bool = False
) -> VenueModel:
    stmt = select(VenueModel).where(VenueModel.id == venue_id)
    if lock_row and _is_postgresql(db):
        stmt = stmt.with_for_update()
    venue = db.scalars(stmt).first()
    if venue is None:
        _api_error(404, "VENUE_NOT_FOUND", "Venue not found.", venue_id=venue_id)
    return venue


def ensure_partner_access(actor: ActorContext, venue_id: str) -> None:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "You do not have permission to perform this action.",
            venue_id=venue_id,
        )
    if venue_id not in actor.owned_venue_ids:
        _api_error(
            403,
            "VENUE_ACCESS_DENIED",
            "You do not have access to manage this venue.",
            venue_id=venue_id,
        )


def _ensure_venue_editable(venue: VenueModel) -> None:
    if str(venue.status) != "approved":
        _api_error(
            409,
            "VENUE_NOT_EDITABLE",
            "Only approved venues can modify availability settings or blocked slots.",
            venue_id=venue.id,
            venue_status=venue.status,
        )


def default_hours_from_venue(venue: VenueModel) -> tuple[time, time]:
    try:
        first, last = venue.opening_hours.split("-", 1)
        open_time = _parse_time(first.strip(), "opening_hours")
        close_time = _parse_time(last.strip(), "opening_hours")
        if close_time > open_time:
            return open_time, close_time
    except (AttributeError, TypeError, ValueError):
        return DEFAULT_OPERATING_HOURS
    return DEFAULT_OPERATING_HOURS


def default_slot_capacity(venue: VenueModel) -> int:
    return max(1, min(venue.max_capacity or DEFAULT_VENUE_CAPACITY, DEFAULT_SLOT_CAPACITY_LIMIT))


def get_or_create_settings(
    db: Session,
    venue: VenueModel,
    *,
    commit_if_created: bool = True,
    lock_row: bool = False,
) -> VenueAvailabilitySettingsModel:
    stmt = select(VenueAvailabilitySettingsModel).where(
        VenueAvailabilitySettingsModel.venue_id == venue.id
    )
    if lock_row and _is_postgresql(db):
        stmt = stmt.with_for_update()
    else:
        stmt = stmt.options(
            joinedload(VenueAvailabilitySettingsModel.operating_hours),
            joinedload(VenueAvailabilitySettingsModel.blocked_slots),
        )
    settings = db.execute(stmt).unique().scalars().first()
    if settings is not None:
        return settings

    try:
        # Savepoint: two first-time visitors may create the defaults at the same moment.
        with db.begin_nested():
            settings = _add_default_settings(db, venue)
    except IntegrityError:
        settings = db.execute(stmt).unique().scalars().first()
        if settings is None:
            raise
        return settings
    if commit_if_created:
        db.commit()
        db.refresh(settings)
    return settings


def _add_default_settings(db: Session, venue: VenueModel) -> VenueAvailabilitySettingsModel:
    now_utc = _to_utc(_ensure_aware(_now()))
    settings = VenueAvailabilitySettingsModel(
        venue_id=venue.id,
        default_slot_capacity=default_slot_capacity(venue),
        slot_granularity_minutes=SLOT_GRANULARITY_MINUTES,
        revision=1,
        updated_by="system",
        updated_at=now_utc,
    )
    db.add(settings)
    db.flush()
    open_time, close_time = default_hours_from_venue(venue)
    for day in range(7):
        db.add(
            VenueOperatingHoursModel(
                id=f"hours-{venue.id}-{day}-{uuid4().hex[:8]}",
                venue_id=venue.id,
                day_of_week=day,
                open_time=open_time,
                close_time=close_time,
                is_active=True,
                created_at=now_utc,
                updated_at=now_utc,
            )
        )
    db.flush()
    return settings


def serialize_settings(
    venue: VenueModel, settings: VenueAvailabilitySettingsModel
) -> AvailabilitySettingsOut:
    hours = sorted(settings.operating_hours, key=lambda row: row.day_of_week)
    blocks = sorted(
        settings.blocked_slots,
        key=lambda row: (row.blocked_date, row.start_time),
        reverse=True,
    )
    return AvailabilitySettingsOut(
        venue_id=venue.id,
        venue_name=venue.name,
        max_capacity=venue.max_capacity,
        default_slot_capacity=settings.default_slot_capacity,
        slot_granularity_minutes=settings.slot_granularity_minutes,
        revision=settings.revision,
        updated_by=settings.updated_by,
        updated_at=_ensure_aware(settings.updated_at) if settings.updated_at else None,
        operating_hours=[
            OperatingHourItem(
                day_of_week=row.day_of_week,
                open_time=row.open_time.strftime("%H:%M"),
                close_time=row.close_time.strftime("%H:%M"),
                is_active=row.is_active,
            )
            for row in hours
        ],
        blocked_slots=[serialize_blocked_slot(row) for row in blocks],
    )


def serialize_blocked_slot(
    row: VenueBlockedSlotModel, affected_ids: list[str] | None = None
) -> BlockedSlotOut:
    return BlockedSlotOut(
        id=row.id,
        venue_id=row.venue_id,
        blocked_date=row.blocked_date.isoformat(),
        start_time=row.start_time.strftime("%H:%M"),
        end_time=row.end_time.strftime("%H:%M"),
        reason=row.reason,
        status=row.status,
        created_by=row.created_by,
        created_at=_ensure_aware(row.created_at) if row.created_at else None,
        cancelled_by=row.cancelled_by,
        cancelled_at=_ensure_aware(row.cancelled_at) if row.cancelled_at else None,
        affected_pending_reservation_ids=affected_ids or [],
    )


def expire_reservation_if_due(db: Session, reservation: ReservationModel, now: datetime) -> bool:
    """Atomically expire a pending reservation so concurrent decisions cannot overwrite it.

    The history entry and notification rows join the caller's transaction.
    """
    ref_utc = _to_utc(_ensure_aware(now))
    result = db.execute(
        update(ReservationModel)
        .where(
            ReservationModel.id == reservation.id,
            ReservationModel.status == "Pending confirmation",
            ReservationModel.response_deadline <= ref_utc,
        )
        .values(status="Expired", updated_at=ref_utc)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount:
        db.add(ReservationStatusHistoryModel(
            id=f"hist-{uuid4().hex}", reservation_id=reservation.id,
            from_state="Pending confirmation", to_state="Expired",
            actor_id="system", actor_role="system", reason=RESERVATION_EXPIRED_REASON,
            created_at=ref_utc,
        ))
        queue_expiry_emails(db, reservation, ref_utc)
    db.refresh(reservation)
    return bool(result.rowcount)


def expire_due_reservations(
    db: Session,
    venue_id: str | None = None,
    *,
    commit: bool = True,
    now: datetime | None = None,
) -> int:
    ref_now = _ensure_aware(now or _now())
    stmt = select(ReservationModel).where(
        ReservationModel.status == "Pending confirmation",
        ReservationModel.response_deadline <= _to_utc(ref_now),
    ).order_by(ReservationModel.id)
    if venue_id:
        stmt = stmt.where(ReservationModel.venue_id == venue_id)
    expired = sum(expire_reservation_if_due(db, row, ref_now) for row in db.scalars(stmt).all())
    if expired:
        if commit:
            db.commit()
        else:
            db.flush()
    return expired


def _future_active_reservations(
    db: Session, venue_id: str, now_vn: datetime | None = None
) -> list[ReservationModel]:
    today = _ensure_aware(now_vn or _now()).date().isoformat()
    return list(
        db.scalars(
            select(ReservationModel).where(
                ReservationModel.venue_id == venue_id,
                ReservationModel.status.in_(ACTIVE_HOLD_STATES),
                ReservationModel.reserved_date >= today,
            )
        ).all()
    )


def save_availability_settings(
    db: Session, venue_id: str, payload: AvailabilitySettingsUpdateIn, actor: ActorContext
) -> AvailabilitySettingsOut:
    venue = get_venue_or_404(db, venue_id, lock_row=True)
    ensure_partner_access(actor, venue_id)
    _ensure_venue_editable(venue)
    now_vn = _ensure_aware(_now())
    expire_due_reservations(db, venue_id, commit=False, now=now_vn)
    settings = get_or_create_settings(
        db, venue, commit_if_created=False, lock_row=True
    )

    if (
        payload.expected_revision is not None
        and payload.expected_revision != settings.revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Availability settings changed since you loaded them. Refresh and retry.",
            current_revision=settings.revision,
        )
    if payload.default_slot_capacity > venue.max_capacity:
        _api_error(
            422,
            "CAPACITY_EXCEEDS_MAXIMUM",
            "Default slot capacity cannot exceed venue maximum capacity.",
            max_capacity=venue.max_capacity,
        )

    seen_days: set[int] = set()
    parsed_hours: list[tuple[OperatingHourItem, time, time]] = []
    for row in payload.operating_hours:
        if row.day_of_week in seen_days:
            _api_error(
                422,
                "DUPLICATE_OPERATING_DAY",
                "Each day of week may only have one operating-hours row.",
                day_of_week=row.day_of_week,
            )
        seen_days.add(row.day_of_week)
        open_time = _parse_time(row.open_time, "open_time")
        close_time = _parse_time(row.close_time, "close_time")
        if row.is_active and close_time <= open_time:
            _api_error(
                422,
                "INVALID_TIME_RANGE",
                "Closing time must be later than opening time.",
                day_of_week=row.day_of_week,
            )
        parsed_hours.append((row, open_time, close_time))

    if seen_days != set(range(7)):
        _api_error(
            422,
            "MISSING_OPERATING_DAYS",
            "All 7 days of the week (0-6) must be provided.",
            missing_days=sorted(set(range(7)) - seen_days),
        )

    active_future = _future_active_reservations(db, venue_id, now_vn=now_vn)
    per_slot: dict[tuple[str, str], int] = defaultdict(int)
    for reservation in active_future:
        per_slot[(reservation.reserved_date, reservation.reserved_time)] += (
            reservation.party_size
        )
    for alloc in future_active_event_allocations(db, venue_id, now_vn.date().isoformat()):
        per_slot[(alloc.slot_date, alloc.slot_time)] += alloc.seats_reserved
    for (reserved_date, reserved_time), seats in sorted(per_slot.items()):
        if seats > payload.default_slot_capacity:
            _api_error(
                409,
                "CAPACITY_REDUCTION_CONFLICT",
                "Capacity reduction conflicts with existing active reservations or confirmed events.",
                conflict={
                    "date": reserved_date,
                    "time": reserved_time,
                    "reserved_seats": seats,
                    "proposed_capacity": payload.default_slot_capacity,
                },
            )

    now_utc = _to_utc(now_vn)
    existing_by_day = {row.day_of_week: row for row in settings.operating_hours}
    for row, open_time, close_time in parsed_hours:
        existing_row = existing_by_day.get(row.day_of_week)
        if existing_row is not None:
            existing_row.open_time = open_time
            existing_row.close_time = close_time
            existing_row.is_active = row.is_active
            existing_row.updated_at = now_utc
        else:
            db.add(
                VenueOperatingHoursModel(
                    id=f"hours-{venue_id}-{row.day_of_week}-{uuid4().hex[:8]}",
                    venue_id=venue_id,
                    day_of_week=row.day_of_week,
                    open_time=open_time,
                    close_time=close_time,
                    is_active=row.is_active,
                    created_at=now_utc,
                    updated_at=now_utc,
                )
            )
    settings.default_slot_capacity = payload.default_slot_capacity
    settings.slot_granularity_minutes = SLOT_GRANULARITY_MINUTES
    settings.revision += 1
    settings.updated_by = actor.user_id
    settings.updated_at = now_utc
    db.commit()
    db.refresh(settings)
    return serialize_settings(venue, settings)


def list_blocked_slots(
    db: Session, venue_id: str, actor: ActorContext, status: str = "Active"
) -> list[BlockedSlotOut]:
    venue = get_venue_or_404(db, venue_id)
    ensure_partner_access(actor, venue_id)
    settings = get_or_create_settings(db, venue)
    rows = [
        row
        for row in settings.blocked_slots
        if status == "all" or row.status.lower() == status.lower()
    ]
    rows.sort(key=lambda row: (row.blocked_date, row.start_time))
    return [serialize_blocked_slot(row) for row in rows]


def create_blocked_slot(
    db: Session, venue_id: str, payload: BlockedSlotCreateIn, actor: ActorContext
) -> BlockedSlotOut:
    venue = get_venue_or_404(db, venue_id, lock_row=True)
    ensure_partner_access(actor, venue_id)
    _ensure_venue_editable(venue)
    now_vn = _ensure_aware(_now())
    expire_due_reservations(db, venue_id, commit=False, now=now_vn)
    settings = get_or_create_settings(
        db, venue, commit_if_created=False, lock_row=True
    )
    blocked_date = _parse_date(payload.blocked_date, "blocked_date")
    start_time = _parse_time(payload.start_time, "start_time")
    end_time = _parse_time(payload.end_time, "end_time")
    if end_time <= start_time:
        _api_error(
            422,
            "INVALID_TIME_RANGE",
            "Blocked slot end time must be later than start time.",
        )
    if _minutes(start_time) % SLOT_GRANULARITY_MINUTES or _minutes(end_time) % SLOT_GRANULARITY_MINUTES:
        _api_error(
            422,
            "INVALID_SLOT_BOUNDARY",
            f"Blocked slot boundaries must align to {SLOT_GRANULARITY_MINUTES}-minute increments.",
        )
    if blocked_date < now_vn.date():
        _api_error(422, "PAST_DATE", "Blocked date cannot be in the past.")
    if datetime.combine(blocked_date, start_time, tzinfo=VN_TZ) <= now_vn:
        _api_error(
            422,
            "PAST_DATETIME",
            "Blocked slot start time must be in the future.",
        )

    for existing in settings.blocked_slots:
        if (
            existing.status == "Active"
            and existing.blocked_date == blocked_date
            and _overlaps(
                start_time, end_time, existing.start_time, existing.end_time
            )
        ):
            _api_error(
                409,
                "BLOCKED_SLOT_OVERLAP",
                "Blocked slot overlaps an existing active blocked slot.",
                existing_blocked_slot_id=existing.id,
            )

    active_rows = _future_active_reservations(db, venue_id, now_vn=now_vn)
    affected_pending: list[str] = []
    confirmed_conflicts: list[str] = []
    confirmed_codes: list[str] = []
    for reservation in active_rows:
        if reservation.reserved_date != payload.blocked_date:
            continue
        res_start = _parse_time(reservation.reserved_time, "reserved_time")
        res_start_m = _minutes(res_start)
        if not _overlaps_minutes(
            _minutes(start_time), _minutes(end_time), res_start_m, res_start_m + SLOT_GRANULARITY_MINUTES
        ):
            continue
        if reservation.status == "Confirmed":
            confirmed_conflicts.append(reservation.id)
            confirmed_codes.append(reservation.reservation_code)
        elif reservation.status == "Pending confirmation":
            affected_pending.append(reservation.id)

    if confirmed_conflicts:
        _api_error(
            409,
            "CONFIRMED_RESERVATION_CONFLICT",
            "Cannot block a slot that overlaps confirmed reservations.",
            conflicting_reservation_ids=confirmed_conflicts,
            conflicting_reservation_codes=confirmed_codes,
        )

    event_conflicts = []
    for alloc in future_active_event_allocations(db, venue_id, payload.blocked_date):
        if alloc.slot_date != payload.blocked_date:
            continue
        alloc_start = _parse_time(alloc.slot_time, "slot_time")
        alloc_start_m = _minutes(alloc_start)
        if _overlaps_minutes(
            _minutes(start_time), _minutes(end_time), alloc_start_m, alloc_start_m + SLOT_GRANULARITY_MINUTES
        ):
            event_conflicts.append(alloc.inquiry_id)
    if event_conflicts:
        _api_error(
            409,
            "CONFIRMED_EVENT_CONFLICT",
            "Cannot block a slot that overlaps confirmed event allocations.",
            conflicting_inquiry_ids=sorted(set(event_conflicts)),
        )

    now_utc = _to_utc(now_vn)
    row = VenueBlockedSlotModel(
        id=f"block-{uuid4().hex[:12]}",
        venue_id=venue_id,
        blocked_date=blocked_date,
        start_time=start_time,
        end_time=end_time,
        reason=payload.reason.strip(),
        status="Active",
        created_by=actor.user_id,
        created_at=now_utc,
    )
    db.add(row)
    settings.revision += 1
    settings.updated_by = actor.user_id
    settings.updated_at = now_utc
    db.commit()
    db.refresh(row)
    return serialize_blocked_slot(row, sorted(affected_pending))


def cancel_blocked_slot(
    db: Session, venue_id: str, blocked_slot_id: str, actor: ActorContext
) -> BlockedSlotOut:
    venue = get_venue_or_404(db, venue_id, lock_row=True)
    ensure_partner_access(actor, venue_id)
    _ensure_venue_editable(venue)
    settings = get_or_create_settings(
        db, venue, commit_if_created=False, lock_row=True
    )
    row = next(
        (item for item in settings.blocked_slots if item.id == blocked_slot_id), None
    )
    if row is None:
        _api_error(404, "BLOCKED_SLOT_NOT_FOUND", "Blocked slot not found.")
    if row.status == "Cancelled":
        return serialize_blocked_slot(row)
    now_utc = _to_utc(_ensure_aware(_now()))
    row.status = "Cancelled"
    row.cancelled_by = actor.user_id
    row.cancelled_at = now_utc
    settings.revision += 1
    settings.updated_by = actor.user_id
    settings.updated_at = now_utc
    db.commit()
    db.refresh(row)
    return serialize_blocked_slot(row)


def calculate_public_availability(
    db: Session,
    venue_id: str,
    date_value: str,
    party_size: int,
    *,
    now: datetime | None = None,
) -> VenueAvailabilityOut:
    venue = get_venue_or_404(db, venue_id)
    if str(venue.status) != "approved":
        _api_error(
            404,
            "VENUE_NOT_FOUND",
            "Approved venue not found.",
            venue_id=venue_id,
        )
    now_vn = _ensure_aware(now or _now())
    target_date = _parse_date(date_value)
    if target_date < now_vn.date():
        _api_error(422, "PAST_DATE", "Reservation date cannot be in the past.")
    expire_due_reservations(db, venue_id, now=now_vn)
    settings = get_or_create_settings(db, venue)
    weekday = target_date.weekday()
    hour_row = next(
        (
            row
            for row in settings.operating_hours
            if row.day_of_week == weekday and row.is_active
        ),
        None,
    )
    if hour_row is None:
        return VenueAvailabilityOut(
            venue_id=venue_id,
            date=date_value,
            party_size=party_size,
            slot_granularity_minutes=SLOT_GRANULARITY_MINUTES,
            closed_reason=VENUE_CLOSED_REASON,
            slots=[],
        )

    active_blocks = [
        row
        for row in settings.blocked_slots
        if row.status == "Active" and row.blocked_date == target_date
    ]
    reservations = [
        row
        for row in _future_active_reservations(db, venue_id, now_vn=now_vn)
        if row.reserved_date == date_value
    ]
    occupied_by_time: dict[str, int] = defaultdict(int)
    for reservation in reservations:
        occupied_by_time[reservation.reserved_time] += reservation.party_size
    for slot_key, event_seats in active_event_seats_by_date(db, venue_id, date_value).items():
        occupied_by_time[slot_key] += event_seats

    discount_map: dict[str, int] = {}
    for row in venue.available_slots or []:
        if row.get("date") == date_value:
            discount_map[row.get("time", "")] = int(row.get("discount_percent") or 0)

    effective_capacity = min(
        int(venue.max_capacity), int(settings.default_slot_capacity)
    )
    slots: list[SlotAvailabilityItemOut] = []
    cursor = datetime.combine(target_date, hour_row.open_time)
    close = datetime.combine(target_date, hour_row.close_time)
    while cursor < close:
        slot_time = cursor.time()
        slot_key = slot_time.strftime("%H:%M")
        slot_start_m = _minutes(slot_time)
        is_past = (
            target_date == now_vn.date()
            and datetime.combine(target_date, slot_time, tzinfo=VN_TZ) <= now_vn
        )
        is_blocked = any(
            _overlaps_minutes(
                slot_start_m,
                slot_start_m + SLOT_GRANULARITY_MINUTES,
                _minutes(row.start_time),
                _minutes(row.end_time),
            )
            for row in active_blocks
        )
        occupied = occupied_by_time.get(slot_key, 0)
        remaining = max(0, effective_capacity - occupied)
        fits_party = remaining >= party_size
        if is_past:
            status = "Past"
        elif is_blocked:
            status = "Blocked"
        elif fits_party and remaining > 0:
            status = "Available"
        else:
            status = "Sold out"
        slots.append(
            SlotAvailabilityItemOut(
                time=slot_key,
                status=status,
                remaining_capacity=remaining,
                total_capacity=effective_capacity,
                is_blocked=is_blocked,
                discount_percent=discount_map.get(slot_key, 0),
            )
        )
        cursor += SLOT_STEP

    return VenueAvailabilityOut(
        venue_id=venue_id,
        date=date_value,
        party_size=party_size,
        slot_granularity_minutes=SLOT_GRANULARITY_MINUTES,
        closed_reason=None,
        slots=slots,
    )


def get_partner_dashboard(
    db: Session,
    venue_id: str,
    actor: ActorContext,
    status_filter: str | None = None,
    date_filter: str | None = None,
    query: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    event_page: int = 1,
    event_page_size: int | None = None,
) -> PartnerDashboardOut:
    venue = get_venue_or_404(db, venue_id)
    ensure_partner_access(actor, venue_id)
    now_vn = _ensure_aware(_now())
    expire_due_reservations(db, venue_id, now=now_vn)
    settings = get_or_create_settings(db, venue)
    if date_filter:
        _parse_date(date_filter, "date")

    all_reservations = list(
        db.scalars(
            select(ReservationModel).where(ReservationModel.venue_id == venue_id)
        ).all()
    )
    all_reservations.sort(
        key=lambda row: (
            row.reserved_date,
            row.reserved_time,
            row.reservation_code,
        )
    )
    today_date = now_vn.date()
    today = date_filter or today_date.isoformat()
    pending = [row for row in all_reservations if row.status == "Pending confirmation"]
    confirmed_today_rows = [
        row
        for row in all_reservations
        if row.status == "Confirmed" and row.reserved_date == today
    ]

    filtered = []
    q = (query or "").strip().lower()
    for row in all_reservations:
        if row.status not in ACTIVE_HOLD_STATES:
            continue
        if status_filter and row.status != status_filter:
            continue
        if date_filter and row.reserved_date != date_filter:
            continue
        haystack = (
            f"{row.customer_name} {row.customer_phone} {row.reservation_code}".lower()
        )
        if q and q not in haystack:
            continue
        filtered.append(row)

    filtered.sort(
        key=lambda row: (
            0 if row.status == "Pending confirmation" else 1,
            _ensure_aware(row.response_deadline),
            row.reserved_date,
            row.reserved_time,
        )
    )
    total = len(filtered)
    start = (page - 1) * page_size
    page_rows = filtered[start : start + page_size]

    inquiry_rows = list(
        db.scalars(
            select(EventInquiryModel).where(
                EventInquiryModel.venue_id == venue_id,
                EventInquiryModel.status.in_(OPEN_EVENT_STATUSES),
            )
        ).all()
    )
    if date_filter:
        inquiry_rows = [
            row for row in inquiry_rows if row.preferred_date == date_filter
        ]
    inquiry_rows.sort(key=lambda row: (_ensure_aware(row.updated_at), row.id), reverse=True)
    event_total = len(inquiry_rows)
    resolved_event_page_size = (
        event_page_size if event_page_size is not None else page_size
    )
    event_start = (event_page - 1) * resolved_event_page_size
    event_page_rows = inquiry_rows[
        event_start : event_start + resolved_event_page_size
    ]

    week_end = today_date + timedelta(days=7)
    blocked_next_7 = sum(
        1
        for row in settings.blocked_slots
        if row.status == "Active" and today_date <= row.blocked_date <= week_end
    )
    deadlines = [
        _ensure_aware(row.response_deadline)
        for row in pending
        if row.response_deadline is not None
    ]

    event_seats_today = sum(
        active_event_seats_by_date(db, venue_id, today).values()
    )

    return PartnerDashboardOut(
        venue_id=venue_id,
        venue_name=venue.name,
        generated_at=now_vn,
        summary=DashboardSummaryOut(
            pending_reservations=len(pending),
            confirmed_today=len(confirmed_today_rows),
            open_event_inquiries=len(inquiry_rows),
            seats_reserved_today=(
                sum(row.party_size for row in confirmed_today_rows) + event_seats_today
            ),
            active_blocked_slots_next_7_days=blocked_next_7,
            nearest_response_deadline=min(deadlines) if deadlines else None,
        ),
        reservation_queue=DashboardReservationQueue(
            total=total,
            page=page,
            page_size=page_size,
            items=[
                DashboardReservationOut(
                    id=row.id,
                    reservation_code=row.reservation_code,
                    customer_name=row.customer_name,
                    customer_phone=row.customer_phone,
                    reserved_date=row.reserved_date,
                    reserved_time=row.reserved_time,
                    party_size=row.party_size,
                    status=row.status,
                    special_requests=row.special_requests,
                    response_deadline=(
                        _ensure_aware(row.response_deadline)
                        if row.response_deadline is not None
                        else None
                    ),
                    created_at=(
                        _ensure_aware(row.created_at)
                        if row.created_at is not None
                        else None
                    ),
                )
                for row in page_rows
            ],
        ),
        event_queue=DashboardEventQueue(
            total=event_total,
            page=event_page,
            page_size=resolved_event_page_size,
            items=[
                DashboardEventOut(
                    id=row.id,
                    inquiry_code=row.inquiry_code,
                    customer_name=row.customer_name,
                    occasion=row.occasion,
                    preferred_date=row.preferred_date,
                    party_size=row.party_size,
                    budget_min_vnd=row.budget_min_vnd,
                    budget_max_vnd=row.budget_max_vnd,
                    status=row.status,
                    special_needs=row.special_needs,
                    last_message_preview=row.last_message_preview,
                    updated_at=(
                        _ensure_aware(row.updated_at)
                        if row.updated_at is not None
                        else None
                    ),
                )
                for row in event_page_rows
            ],
        ),
    )
