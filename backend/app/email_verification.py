"""Email ownership verification for newly registered accounts."""

import hashlib
import logging
import os
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from urllib.parse import quote, urlparse
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .constants import (
    SMTP_HOST,
    SMTP_PORT,
    SMTP_TIMEOUT_SECONDS,
)
from .models import EmailVerificationTokenModel, UserModel

EXPIRY = timedelta(hours=24)
RESEND_COOLDOWN = timedelta(minutes=1)

logger = logging.getLogger(__name__)


def describe_email_delivery_error(exc: Exception) -> str:
    """Return safe diagnostic metadata without recipient, token, or secret data."""
    parts = [type(exc).__name__]
    if isinstance(exc, smtplib.SMTPResponseException):
        parts.append(f"smtp_code={exc.smtp_code}")
    elif isinstance(exc, KeyError):
        missing = exc.args[0] if exc.args else "unknown"
        parts.append(f"missing_env={missing}")
    elif isinstance(exc, OSError) and exc.errno is not None:
        parts.append(f"errno={exc.errno}")
    return ", ".join(parts)


def _send_verification_email(user: UserModel, token: str) -> None:
    base = os.getenv("DINEVINA_PUBLIC_URL", "").rstrip("/")
    parsed = urlparse(base)
    if parsed.scheme != "https" or not parsed.netloc:
        raise RuntimeError("Verification URL is not configured")
    msg = EmailMessage()
    msg["Subject"] = "DineVina: Xác minh địa chỉ email"
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = user.email
    url = f"{base}/xac-minh-email#token={quote(token, safe='')}"
    msg.set_content(
        f"Xin chào {user.full_name},\n\nVui lòng xác minh email để sử dụng DineVina:\n"
        f"{url}\n\nLiên kết có hiệu lực 24 giờ. Nếu bạn không đăng ký, hãy bỏ qua email này.\n\nDineVina"
    )
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


def verified_account_email(db: Session, user: UserModel) -> str | None:
    """Return the account email only if its owner proved access to the mailbox."""
    if user.status != "active":
        return None
    # Resends consume older tokens and create a new unused token atomically.
    # Only the latest token can prove verification. Manual activation alone cannot.
    latest = db.scalar(
        select(EmailVerificationTokenModel)
        .where(EmailVerificationTokenModel.user_id == user.id)
        .order_by(EmailVerificationTokenModel.created_at.desc(), EmailVerificationTokenModel.id.desc())
        .limit(1)
    )
    if latest and latest.used_at and latest.created_at <= latest.used_at < latest.expires_at:
        return user.email
    return None


def verified_customer_email(db: Session, user_id: str, contact_email: str | None) -> str | None:
    if not contact_email:
        return None
    user = db.get(UserModel, user_id)
    if (
        user is None
        or user.role != "customer"
        or user.email != contact_email.strip().lower()
    ):
        return None
    return verified_account_email(db, user)


def issue_verification(db: Session, user: UserModel) -> None:
    now = datetime.now(UTC)
    existing = db.scalars(
        select(EmailVerificationTokenModel)
        .where(
            EmailVerificationTokenModel.user_id == user.id,
            EmailVerificationTokenModel.used_at.is_(None),
        )
        .with_for_update()
    ).all()
    for record in existing:
        record.used_at = now
    token = secrets.token_urlsafe(32)
    db.add(
        EmailVerificationTokenModel(
            id=f"evt-{uuid4().hex}",
            user_id=user.id,
            token_hash=hashlib.sha256(token.encode()).hexdigest(),
            expires_at=now + EXPIRY,
            created_at=now,
            used_at=None,
        )
    )
    db.flush()
    try:
        _send_verification_email(user, token)
    except (OSError, smtplib.SMTPException, KeyError, RuntimeError, ValueError) as exc:
        logger.warning(
            "Verification email delivery failed (%s).",
            describe_email_delivery_error(exc),
        )
        raise HTTPException(
            status_code=503,
            detail={
                "code": "VERIFICATION_DELIVERY_FAILED",
                "message": "Không gửi được email xác minh. Vui lòng thử lại sau.",
            },
        ) from exc


def verify_email(db: Session, raw_token: str) -> None:
    digest = hashlib.sha256(raw_token.strip().encode()).hexdigest()
    user_id = db.scalar(
        select(EmailVerificationTokenModel.user_id).where(
            EmailVerificationTokenModel.token_hash == digest
        )
    )
    # Lock the user first, matching resend's lock order.
    user = (
        db.scalar(select(UserModel).where(UserModel.id == user_id).with_for_update())
        if user_id
        else None
    )
    record = (
        db.scalar(
            select(EmailVerificationTokenModel)
            .where(EmailVerificationTokenModel.token_hash == digest)
            .with_for_update()
        )
        if user
        else None
    )
    now = datetime.now(UTC)
    expires = record.expires_at if record else None
    if expires is not None and expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if (
        not raw_token.strip()
        or not record
        or record.used_at
        or not expires
        or expires <= now
        or not user
        or user.status != "pending_verification"
    ):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_VERIFICATION_TOKEN",
                "message": "Liên kết xác minh không hợp lệ hoặc đã hết hạn.",
            },
        )
    record.used_at = now
    user.status = "active"
    user.updated_at = now
    db.commit()


def resend_verification(db: Session, email: str) -> None:
    user = db.scalar(
        select(UserModel)
        .where(
            UserModel.email == email.strip().lower(),
            UserModel.status == "pending_verification",
        )
        .with_for_update()
    )
    if user is None:
        return
    latest = db.scalar(
        select(EmailVerificationTokenModel)
        .where(EmailVerificationTokenModel.user_id == user.id)
        .order_by(EmailVerificationTokenModel.created_at.desc())
        .limit(1)
    )
    now = datetime.now(UTC)
    if latest:
        created = latest.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=UTC)
        if created + RESEND_COOLDOWN > now:
            return
    try:
        issue_verification(db, user)
        db.commit()
    except HTTPException as exc:
        db.rollback()
        logger.warning("Resend verification aborted (status=%s).", exc.status_code)
