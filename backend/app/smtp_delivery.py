"""SMTP transport and retry policy shared by the queued email types."""

import os
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from urllib.parse import urlparse

from .constants import (
    EMAIL_MAX_ATTEMPTS,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_TIMEOUT_SECONDS,
)
from .models import CancellationEmailModel, ReservationExpiryEmailModel

DELIVERY_ERRORS = (OSError, smtplib.SMTPException, ValueError, KeyError)


def delivery_enabled() -> bool:
    return os.getenv("CANCELLATION_EMAIL_ENABLED", "").lower() == "true"


def public_base_url() -> str:
    base_url = os.environ["DINEVINA_PUBLIC_URL"].rstrip("/")
    parsed = urlparse(base_url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("DINEVINA_PUBLIC_URL must be an HTTPS URL")
    return base_url


def send_message(message: EmailMessage) -> None:
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)


def schedule_retry(item: CancellationEmailModel | ReservationExpiryEmailModel) -> None:
    """Back off exponentially, then leave the row for operator investigation."""
    if item.attempts >= EMAIL_MAX_ATTEMPTS:
        item.status = "failed"
    else:
        item.next_attempt_at = datetime.now(UTC) + timedelta(minutes=2**item.attempts)
