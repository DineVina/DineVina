"""Queue and deliver emails when a pending reservation request expires."""

import logging
import os
from datetime import UTC, datetime
from email.message import EmailMessage

from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import SessionLocal
from .email_verification import verified_account_email
from .models import (
    ReservationExpiryEmailModel,
    ReservationModel,
    UserModel,
    UserVenueMembershipModel,
)
from .smtp_delivery import (
    DELIVERY_ERRORS,
    delivery_enabled,
    public_base_url,
    schedule_retry,
    send_message,
)

logger = logging.getLogger(__name__)

AUDIENCE_CUSTOMER = "customer"
AUDIENCE_PARTNER = "partner"


def _partner_recipients(
    db: Session, venue_id: str, user_id: str | None = None
) -> dict[str, str]:
    """Verified addresses of active staff who can currently access the venue."""
    stmt = (
        select(UserModel)
        .join(UserVenueMembershipModel, UserVenueMembershipModel.user_id == UserModel.id)
        .where(
            UserVenueMembershipModel.venue_id == venue_id,
            UserModel.role == "partner_staff",
        )
        .order_by(UserModel.id)
    )
    if user_id is not None:
        stmt = stmt.where(UserModel.id == user_id)
    recipients = {
        str(user.id): verified_account_email(db, user) for user in db.scalars(stmt).all()
    }
    return {key: email for key, email in recipients.items() if email}


def _customer_recipient(db: Session, user_id: str) -> str | None:
    user = db.get(UserModel, user_id)
    if user is None or user.role != "customer":
        return None
    return verified_account_email(db, user)


def queue_expiry_emails(db: Session, reservation: ReservationModel, now: datetime) -> None:
    """Add one row per recipient; the caller commits them with the status change."""

    def add(user_id: str, audience: str, recipient: str) -> None:
        db.add(ReservationExpiryEmailModel(
            reservation_id=reservation.id, user_id=user_id, audience=audience,
            recipient=recipient, status="pending", attempts=0, next_attempt_at=now,
        ))

    customer_id = str(reservation.customer_id)
    customer_email = _customer_recipient(db, customer_id)
    if customer_email:
        add(customer_id, AUDIENCE_CUSTOMER, customer_email)
    for user_id, recipient in _partner_recipients(db, str(reservation.venue_id)).items():
        add(user_id, AUDIENCE_PARTNER, recipient)


def _current_recipient(
    db: Session, item: ReservationExpiryEmailModel, reservation: ReservationModel
) -> str | None:
    if item.audience == AUDIENCE_CUSTOMER:
        return _customer_recipient(db, str(reservation.customer_id))
    user_id = str(item.user_id)
    return _partner_recipients(db, str(reservation.venue_id), user_id).get(user_id)


def build_expiry_message(
    item: ReservationExpiryEmailModel, reservation: ReservationModel
) -> EmailMessage:
    base_url = public_base_url()
    venue_name = reservation.venue.name
    booking = (
        f"{reservation.reservation_code} lúc {reservation.reserved_time} "
        f"ngày {reservation.reserved_date} cho {reservation.party_size} khách"
    )
    if item.audience == AUDIENCE_CUSTOMER:
        body = (
            f"Xin chào {reservation.customer_name},\n\n"
            f"Yêu cầu đặt bàn {booking} tại {venue_name} đã hết hạn vì nhà hàng "
            "không phản hồi trước hạn. "
            "Bàn của bạn chưa được đặt.\n\n"
            f"Mở DineVina để chọn giờ khác hoặc nhà hàng khác: {base_url}/\n\nDineVina"
        )
    else:
        body = (
            f"Xin chào {venue_name},\n\n"
            f"Yêu cầu đặt bàn {booking} đã hết hạn vì nhà hàng không phản hồi trong "
            "hạn phản hồi. Số chỗ đang giữ đã được trả lại và "
            "bạn không thể xác nhận yêu cầu này nữa.\n\n"
            "Mở cổng đối tác DineVina để xem các yêu cầu đang chờ.\n\nDineVina"
        )
    msg = EmailMessage()
    msg["Subject"] = f"DineVina: Yêu cầu đặt bàn {reservation.reservation_code} đã hết hạn"
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = item.recipient
    msg["Message-ID"] = f"<expiry-{reservation.id}-{item.user_id}@dinevina.local>"
    msg.set_content(body)
    return msg


def process_one_expiry_email() -> bool:
    """Lock one due row through send and update; caller schedules repeated polls."""
    if not delivery_enabled():
        return False
    with SessionLocal() as db:
        now = datetime.now(UTC)
        item = db.scalar(
            select(ReservationExpiryEmailModel)
            .where(
                ReservationExpiryEmailModel.status == "pending",
                ReservationExpiryEmailModel.next_attempt_at <= now,
            )
            .order_by(
                ReservationExpiryEmailModel.next_attempt_at,
                ReservationExpiryEmailModel.reservation_id,
                ReservationExpiryEmailModel.user_id,
            )
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if item is None:
            return False
        reservation = db.get(ReservationModel, item.reservation_id)
        if reservation is None or _current_recipient(db, item, reservation) != item.recipient:
            item.status = "failed"
        else:
            item.attempts += 1
            try:
                send_message(build_expiry_message(item, reservation))
            except DELIVERY_ERRORS:
                # Do not log recipient addresses, message contents, or SMTP credentials.
                logger.warning("Expiry email delivery failed; attempt %s", item.attempts)
                schedule_retry(item)
            else:
                item.status = "sent"
                item.sent_at = datetime.now(UTC)
        db.commit()
        return True
