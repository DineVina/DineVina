"""Expire overdue reservation requests in the background, without waiting for a page view."""

import asyncio
import logging
from datetime import UTC, datetime

from sqlalchemy import select

from .availability_service import expire_reservation_if_due
from .constants import RESERVATION_EXPIRY_SWEEP_SECONDS
from .database import SessionLocal
from .models import ReservationModel

logger = logging.getLogger(__name__)


def sweep_expired_reservations(now: datetime | None = None) -> int:
    """Commit each expiry on its own so locks stay short and one failure is isolated.

    Safe to run in several API processes: the conditional update lets only one of
    them make the transition and queue its notifications.
    """
    ref_now = now or datetime.now(UTC)
    expired = 0
    with SessionLocal() as db:
        due_ids = db.scalars(
            select(ReservationModel.id)
            .where(
                ReservationModel.status == "Pending confirmation",
                ReservationModel.response_deadline <= ref_now.astimezone(UTC),
            )
            .order_by(ReservationModel.id)
        ).all()
        db.rollback()
        for reservation_id in due_ids:
            try:
                reservation = db.get(ReservationModel, reservation_id)
                if reservation is not None and expire_reservation_if_due(
                    db, reservation, ref_now
                ):
                    expired += 1
                db.commit()
            except Exception:
                db.rollback()
                logger.exception("Could not expire reservation %s", reservation_id)
    return expired


async def run_expiry_sweeper() -> None:
    while True:
        await asyncio.sleep(RESERVATION_EXPIRY_SWEEP_SECONDS)
        try:
            await asyncio.to_thread(sweep_expired_reservations)
        except Exception:
            logger.exception("Reservation expiry sweep failed")
