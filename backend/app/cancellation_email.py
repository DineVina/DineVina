"""Durable Google SMTP delivery for partner cancellation messages."""

import logging
import os
import time
from datetime import UTC, datetime
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from .database import SessionLocal
from .email_verification import verified_customer_email
from .models import CancellationEmailModel, ReservationModel
from .reservation_expiry_email import process_one_expiry_email
from .smtp_delivery import (
    DELIVERY_ERRORS,
    delivery_enabled,
    public_base_url,
    schedule_retry,
    send_message,
)

logger = logging.getLogger(__name__)


def build_message(
    item: CancellationEmailModel, reservation: ReservationModel
) -> EmailMessage:
    base_url = public_base_url()
    sender = os.environ["SMTP_FROM"]
    msg = EmailMessage()
    msg["Subject"] = f"DineVina: Đặt bàn {reservation.reservation_code} đã bị hủy"
    msg["From"] = sender
    msg["To"] = item.recipient
    msg["Message-ID"] = f"<cancellation-{reservation.id}@dinevina.local>"
    cancellation = next(
        (entry for entry in reversed(reservation.status_history)
         if entry.to_state == "Cancelled by restaurant"),
        None,
    )
    cancelled_at = ""
    if cancellation:
        timestamp = cancellation.created_at
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=UTC)
        local_time = timestamp.astimezone(ZoneInfo("Asia/Ho_Chi_Minh"))
        cancelled_at = f"Thời gian hủy: {local_time:%H:%M ngày %d/%m/%Y} (giờ Việt Nam).\n"
    msg.set_content(
        f"Xin chào {reservation.customer_name},\n\n"
        f"Nhà hàng {reservation.venue.name} đã hủy đặt bàn {reservation.reservation_code}.\n"
        f"Giờ đặt bàn: {reservation.reserved_time} ngày {reservation.reserved_date}.\n"
        f"{cancelled_at}\n"
        f"Lời nhắn từ {item.partner_name}:\n{item.message}\n\n"
        f"Mở DineVina để xem đặt bàn của bạn: {base_url}/\n\nDineVina"
    )
    return msg


def process_one() -> bool:
    """Lock one queued email through send and update; caller schedules repeated polls."""
    if not delivery_enabled():
        return False
    with SessionLocal() as db:
        item = (
            db.query(CancellationEmailModel)
            .filter(
                CancellationEmailModel.status == "pending",
                CancellationEmailModel.next_attempt_at <= datetime.now(UTC),
            )
            .order_by(CancellationEmailModel.next_attempt_at)
            .with_for_update(skip_locked=True)
            .first()
        )
        if item is None:
            return False
        reservation = db.get(ReservationModel, item.reservation_id)
        if (
            not item.recipient_verified
            or reservation is None
            or verified_customer_email(db, reservation.customer_id, reservation.customer_email)
            != item.recipient
        ):
            item.status = "failed"
            db.commit()
            return True
        item.attempts += 1
        try:
            send_message(build_message(item, reservation))
        except DELIVERY_ERRORS:
            # Do not log recipient addresses, message contents, or SMTP credentials.
            logger.warning(
                "Cancellation email delivery failed; attempt %s", item.attempts
            )
            schedule_retry(item)
        else:
            item.status = "sent"
            item.sent_at = datetime.now(UTC)
        db.commit()
        return True


def process_queues() -> bool:
    """Take one email from each queue so neither waits for the other to drain."""
    cancellation = process_one()
    expiry = process_one_expiry_email()
    return cancellation or expiry


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    if not delivery_enabled():
        raise SystemExit(
            "Email delivery disabled; set CANCELLATION_EMAIL_ENABLED=true to run"
        )
    while True:
        if not process_queues():
            time.sleep(10)


if __name__ == "__main__":
    main()
