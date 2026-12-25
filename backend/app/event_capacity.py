"""Shared 30-minute slot interval helpers and F6 event allocation ledger queries."""
from collections import defaultdict
from datetime import date, datetime, time

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .constants import (
    SLOT_GRANULARITY_MINUTES,
    SLOT_STEP,
)
from .models import EventAllocationModel

ALLOCATION_ACTIVE = "Active"
ALLOCATION_RELEASED = "Released"


def parse_hhmm(raw: str) -> time:
    parts = raw.strip().split(":")
    if len(parts) != 2:
        raise ValueError("Time must use HH:MM format.")
    hour, minute = int(parts[0]), int(parts[1])
    if not (0 <= hour <= 23 and minute in (0, SLOT_GRANULARITY_MINUTES)):
        raise ValueError(f"Time must align to {SLOT_GRANULARITY_MINUTES}-minute boundaries (HH:00 or HH:{SLOT_GRANULARITY_MINUTES:02d}).")
    return time(hour=hour, minute=minute)


def expand_30m_slots(start_time: str, end_time: str) -> list[str]:
    start = parse_hhmm(start_time)
    if end_time.strip() == "24:00":
        end_dt = datetime.combine(date(2000, 1, 2), time(0, 0))
    else:
        end = parse_hhmm(end_time)
        end_dt = datetime.combine(date(2000, 1, 1), end)
    start_dt = datetime.combine(date(2000, 1, 1), start)
    if end_dt <= start_dt:
        raise ValueError("end_time must be later than start_time.")
    slots: list[str] = []
    cursor = start_dt
    while cursor < end_dt:
        slots.append(cursor.strftime("%H:%M"))
        cursor += SLOT_STEP
    return slots


def active_event_seats_for_slot(
    db: Session,
    venue_id: str,
    slot_date: str,
    slot_time: str,
) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(EventAllocationModel.seats_reserved), 0)).where(
            EventAllocationModel.venue_id == venue_id,
            EventAllocationModel.slot_date == slot_date,
            EventAllocationModel.slot_time == slot_time,
            EventAllocationModel.status == ALLOCATION_ACTIVE,
        )
    )
    return int(total or 0)


def active_event_seats_by_date(
    db: Session,
    venue_id: str,
    slot_date: str,
) -> dict[str, int]:
    rows = db.execute(
        select(
            EventAllocationModel.slot_time,
            func.coalesce(func.sum(EventAllocationModel.seats_reserved), 0),
        )
        .where(
            EventAllocationModel.venue_id == venue_id,
            EventAllocationModel.slot_date == slot_date,
            EventAllocationModel.status == ALLOCATION_ACTIVE,
        )
        .group_by(EventAllocationModel.slot_time)
    ).all()
    return {str(slot_time): int(seats or 0) for slot_time, seats in rows}


def active_event_seats_by_venue_date(
    db: Session,
    venue_ids: list[str],
    slot_date: str,
) -> dict[tuple[str, str], int]:
    if not venue_ids:
        return {}
    rows = db.execute(
        select(
            EventAllocationModel.venue_id,
            EventAllocationModel.slot_time,
            func.coalesce(func.sum(EventAllocationModel.seats_reserved), 0),
        )
        .where(
            EventAllocationModel.venue_id.in_(venue_ids),
            EventAllocationModel.slot_date == slot_date,
            EventAllocationModel.status == ALLOCATION_ACTIVE,
        )
        .group_by(EventAllocationModel.venue_id, EventAllocationModel.slot_time)
    ).all()
    out: dict[tuple[str, str], int] = defaultdict(int)
    for venue_id, slot_time, seats in rows:
        out[(str(venue_id), str(slot_time))] += int(seats or 0)
    return out


def future_active_event_allocations(
    db: Session,
    venue_id: str,
    from_date: str,
) -> list[EventAllocationModel]:
    return list(
        db.scalars(
            select(EventAllocationModel).where(
                EventAllocationModel.venue_id == venue_id,
                EventAllocationModel.status == ALLOCATION_ACTIVE,
                EventAllocationModel.slot_date >= from_date,
            )
        ).all()
    )
