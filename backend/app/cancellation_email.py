"""Durable Google SMTP delivery for partner cancellation messages."""

import logging
import os
import smtplib
import ssl
import time
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from urllib.parse import urlparse

from .constants import (
    SMTP_HOST,
    SMTP_PORT,
    SMTP_TIMEOUT_SECONDS,
)
from .database import SessionLocal
from .email_verification import verified_customer_email
from .models import CancellationEmailModel, ReservationModel

logger = logging.getLogger(__name__)


def build_message(
    item: CancellationEmailModel, reservation: ReservationModel
) -> EmailMessage:
    base_url = os.environ["DINEVINA_PUBLIC_URL"].rstrip("/")
    parsed = urlparse(base_url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("DINEVINA_PUBLIC_URL must be an HTTPS URL")
    sender = os.environ["SMTP_FROM"]
    msg = EmailMessage()
    msg["Subject"] = f"DineVina: Đặt bàn {reservation.reservation_code} đã bị hủy"
    msg["From"] = sender
    msg["To"] = item.recipient
    msg["Message-ID"] = f"<cancellation-{reservation.id}@dinevina.local>"
    msg.set_content(
        f"Xin chào {reservation.customer_name},\n\n"
        f"Nhà hàng {reservation.venue.name} đã hủy đặt bàn {reservation.reservation_code} "
        f"lúc {reservation.reserved_time} ngày {reservation.reserved_date}.\n\n"
        f"Lời nhắn từ {item.partner_name}:\n{item.message}\n\n"
        f"Mở DineVina để xem đặt bàn của bạn: {base_url}/\n\nDineVina"
    )
    return msg


def send_message(message: EmailMessage) -> None:
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)


def process_one() -> bool:
    """Lock one queued email through send and update; caller schedules repeated polls."""
    if os.getenv("CANCELLATION_EMAIL_ENABLED", "").lower() != "true":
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
        except (OSError, smtplib.SMTPException, ValueError, KeyError):
            # Do not log recipient addresses, message contents, or SMTP credentials.
            logger.warning(
                "Cancellation email delivery failed; attempt %s", item.attempts
            )
            if item.attempts >= 5:
                item.status = "failed"
            else:
                item.next_attempt_at = datetime.now(UTC) + timedelta(
                    minutes=2**item.attempts
                )
        else:
            item.status = "sent"
            item.sent_at = datetime.now(UTC)
        db.commit()
        return True


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    if os.getenv("CANCELLATION_EMAIL_ENABLED", "").lower() != "true":
        raise SystemExit(
            "Email delivery disabled; set CANCELLATION_EMAIL_ENABLED=true to run"
        )
    while True:
        if not process_one():
            time.sleep(10)


if __name__ == "__main__":
    main()
