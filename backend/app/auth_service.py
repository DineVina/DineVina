"""Authentication, password hashing, profile management, and password reset."""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import re
import secrets
import smtplib
import ssl
import unicodedata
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
from .email_verification import describe_email_delivery_error, resend_verification
from .models import (
    PasswordResetTokenModel,
    UserModel,
    UserVenueMembershipModel,
    VenueModel,
    VenueModerationAuditModel,
    VenueRevisionModel,
)

logger = logging.getLogger(__name__)

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
PHONE_RE = re.compile(r"^0\d{9}$")
LETTER_RE = re.compile(r"[A-Za-z]")
LOWER_RE = re.compile(r"[a-z]")
UPPER_RE = re.compile(r"[A-Z]")
DIGIT_RE = re.compile(r"\d")

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32
MAX_FAILED_LOGIN_ATTEMPTS = 5
LOCKOUT_MINUTES = 15
RESET_TOKEN_TTL_MINUTES = 30
DEFAULT_SESSION_TTL_SECONDS = 86_400
REMEMBER_SESSION_TTL_SECONDS = 7 * 86_400


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def hash_password(plain_password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(
        plain_password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    digest_b64 = base64.b64encode(digest).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${digest_b64}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    parts = stored_hash.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    try:
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
        salt = base64.b64decode(parts[4].encode("ascii"))
        expected = base64.b64decode(parts[5].encode("ascii"))
    except (ValueError, TypeError):
        return False
    actual = hashlib.scrypt(
        plain_password.encode("utf-8"),
        salt=salt,
        n=n,
        r=r,
        p=p,
        dklen=len(expected),
    )
    return hmac.compare_digest(actual, expected)


def normalize_email(raw: str) -> str:
    return raw.strip().lower()


def validate_email(raw: str) -> str:
    email = normalize_email(raw)
    if not email or len(email) > 254 or not EMAIL_RE.match(email):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_EMAIL",
                "message": "Email chưa đúng định dạng.",
            },
        )
    return email


def normalize_phone(raw: str | None) -> str:
    cleaned = re.sub(r"[\s().-]+", "", (raw or "").strip())
    if cleaned.startswith("+84"):
        cleaned = f"0{cleaned[3:]}"
    elif cleaned.startswith("84") and len(cleaned) == 11:
        cleaned = f"0{cleaned[2:]}"
    return cleaned


def validate_phone(raw: str | None, required: bool = True) -> str | None:
    cleaned = normalize_phone(raw)
    if not cleaned:
        if required:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "INVALID_PHONE",
                    "message": "Vui lòng nhập số điện thoại Việt Nam hợp lệ.",
                },
            )
        return None
    if not PHONE_RE.match(cleaned):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_PHONE",
                "message": "Số điện thoại phải bắt đầu bằng 0 hoặc +84 và gồm 10 chữ số.",
            },
        )
    return cleaned


def validate_name(raw: str) -> str:
    cleaned = raw.strip()
    if len(cleaned) < 2 or len(cleaned) > 120:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_NAME",
                "message": "Họ và tên phải từ 2 đến 120 ký tự.",
            },
        )
    return cleaned


def validate_password_for_role(password: str, role: str) -> str:
    if len(password) < 8 or len(password) > 128:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "WEAK_PASSWORD",
                "message": "Mật khẩu phải từ 8 đến 128 ký tự.",
            },
        )
    if role == "partner_staff":
        if not (
            LOWER_RE.search(password)
            and UPPER_RE.search(password)
            and DIGIT_RE.search(password)
        ):
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "WEAK_PASSWORD",
                    "message": "Mật khẩu đối tác cần ít nhất 8 ký tự gồm chữ hoa, chữ thường và số.",
                },
            )
    elif not (LETTER_RE.search(password) and DIGIT_RE.search(password)):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "WEAK_PASSWORD",
                "message": "Mật khẩu cần ít nhất 8 ký tự gồm cả chữ và số.",
            },
        )
    return password


def _slugify(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    ascii_str = normalized.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_str).strip("-")
    return slug or "nha-hang"


def get_user_venue_ids(db: Session, user_id: str) -> list[str]:
    rows = db.scalars(
        select(UserVenueMembershipModel.venue_id)
        .where(UserVenueMembershipModel.user_id == user_id)
        .order_by(UserVenueMembershipModel.venue_id)
    ).all()
    return list(rows)


def register_customer(
    db: Session,
    *,
    name: str,
    email: str,
    phone: str,
    password: str,
) -> UserModel:
    clean_name = validate_name(name)
    clean_email = validate_email(email)
    clean_phone = validate_phone(phone, required=True)
    validate_password_for_role(password, "customer")

    if db.scalar(select(UserModel.id).where(UserModel.email == clean_email)):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "EMAIL_TAKEN",
                "message": "Email này đã được đăng ký tài khoản.",
            },
        )
    if clean_phone and db.scalar(
        select(UserModel.id).where(UserModel.phone == clean_phone)
    ):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PHONE_TAKEN",
                "message": "Số điện thoại này đã được đăng ký tài khoản.",
            },
        )

    now = datetime.now(UTC)
    user = UserModel(
        id=f"user-{uuid4().hex[:12]}",
        email=clean_email,
        phone=clean_phone,
        full_name=clean_name,
        password_hash=hash_password(password),
        role="customer",
        status="pending_verification",
        preferences={},
        failed_login_attempts=0,
        locked_until=None,
        token_version=1,
        created_at=now,
        updated_at=now,
    )
    db.add(user)
    db.flush()
    db.refresh(user)
    return user


def register_partner(
    db: Session,
    *,
    venue_name: str,
    contact_name: str,
    phone: str,
    email: str,
    password: str,
) -> tuple[UserModel, VenueModel]:
    clean_venue_name = venue_name.strip()
    if len(clean_venue_name) < 2 or len(clean_venue_name) > 200:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_VENUE_NAME",
                "message": "Tên nhà hàng phải từ 2 đến 200 ký tự.",
            },
        )
    clean_name = validate_name(contact_name)
    clean_email = validate_email(email)
    clean_phone = validate_phone(phone, required=True)
    validate_password_for_role(password, "partner_staff")

    if db.scalar(select(UserModel.id).where(UserModel.email == clean_email)):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "EMAIL_TAKEN",
                "message": "Email này đã được đăng ký tài khoản.",
            },
        )
    if clean_phone and db.scalar(
        select(UserModel.id).where(UserModel.phone == clean_phone)
    ):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PHONE_TAKEN",
                "message": "Số điện thoại này đã được đăng ký tài khoản.",
            },
        )

    now = datetime.now(UTC)
    user_id = f"partner-{uuid4().hex[:12]}"
    venue_id = f"v-{uuid4().hex[:10]}"
    slug = f"{_slugify(clean_venue_name)}-{uuid4().hex[:6]}"
    rev_id = f"vrev-{uuid4().hex[:10]}"

    user = UserModel(
        id=user_id,
        email=clean_email,
        phone=clean_phone,
        full_name=clean_name,
        password_hash=hash_password(password),
        role="partner_staff",
        status="pending_verification",
        preferences={},
        failed_login_attempts=0,
        locked_until=None,
        token_version=1,
        created_at=now,
        updated_at=now,
    )
    venue = VenueModel(
        id=venue_id,
        name=clean_venue_name,
        slug=slug,
        tagline="",
        description="",
        address="",
        district="",
        city="TP. Hồ Chí Minh",
        cuisine="",
        price_range="",
        min_budget_vnd=0,
        max_budget_vnd=0,
        max_capacity=20,
        rating=4.5,
        review_count=0,
        cover_image="",
        gallery_images=[],
        amenities=[],
        opening_hours="10:00 - 22:00",
        contact_phone=clean_phone or "",
        cancellation_policy="Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.",
        available_slots=[],
        status="draft",
        owner_user_id=user_id,
        published_revision_id=None,
        latest_revision_id=rev_id,
        created_by=user_id,
        updated_by=user_id,
        created_at=now,
        updated_at=now,
        is_sample=False,
        sample_label="",
    )
    rev = VenueRevisionModel(
        id=rev_id,
        venue_id=venue_id,
        revision_number=1,
        name=clean_venue_name,
        tagline="",
        description="",
        address="",
        district="",
        city="TP. Hồ Chí Minh",
        cuisine="",
        price_range="",
        min_budget_vnd=0,
        max_budget_vnd=0,
        max_capacity=20,
        cover_image="",
        gallery_images=[],
        amenities=[],
        opening_hours="10:00 - 22:00",
        contact_phone=clean_phone or "",
        cancellation_policy="Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.",
        status="draft",
        created_by=user_id,
        created_at=now,
        updated_at=now,
    )
    membership = UserVenueMembershipModel(
        id=f"uvm-{uuid4().hex[:12]}",
        user_id=user_id,
        venue_id=venue_id,
        role="owner",
        created_at=now,
    )
    audit = VenueModerationAuditModel(
        id=f"vaudit-{uuid4().hex[:12]}",
        venue_id=venue_id,
        revision_id=rev_id,
        revision_number=1,
        action="created_draft",
        from_status=None,
        to_status="draft",
        actor_id=user_id,
        actor_role="partner_staff",
        reason="Đăng ký tài khoản đối tác",
        created_at=now,
    )
    db.add(user)
    db.flush()
    db.add(venue)
    db.flush()
    db.add(rev)
    db.flush()
    db.add(membership)
    db.add(audit)
    db.flush()
    db.refresh(user)
    db.refresh(venue)
    return user, venue


def _find_user_by_identifier(db: Session, identifier: str) -> UserModel | None:
    raw = identifier.strip()
    if not raw:
        return None
    if "@" in raw:
        return db.scalar(select(UserModel).where(UserModel.email == normalize_email(raw)))
    phone = normalize_phone(raw)
    if phone:
        return db.scalar(select(UserModel).where(UserModel.phone == phone))
    return None


def _expected_role_for_portal(portal: str | None) -> str | None:
    if portal == "web":
        return "customer"
    if portal == "partner":
        return "partner_staff"
    if portal == "admin":
        return "administrator"
    return None


def authenticate_user(
    db: Session,
    *,
    identifier: str,
    password: str,
    portal: str | None = None,
) -> tuple[UserModel, list[str]]:
    is_admin_portal = portal == "admin"
    generic_admin_error = HTTPException(
        status_code=401,
        detail={
            "code": "INVALID_CREDENTIALS",
            "message": "Thông tin đăng nhập không hợp lệ.",
        },
    )

    user = _find_user_by_identifier(db, identifier)
    if user is None or user.status != "active":
        if is_admin_portal:
            raise generic_admin_error
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_CREDENTIALS",
                "message": "Email/số điện thoại hoặc mật khẩu chưa đúng.",
            },
        )

    now = datetime.now(UTC)
    if user.locked_until is not None and _ensure_utc(user.locked_until) > now:
        if is_admin_portal:
            raise generic_admin_error
        raise HTTPException(
            status_code=423,
            detail={
                "code": "ACCOUNT_LOCKED",
                "message": "Tài khoản tạm khóa do nhập sai mật khẩu quá số lần cho phép. Vui lòng thử lại sau.",
                "attempts_left": 0,
            },
        )

    if not verify_password(password, user.password_hash):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        attempts_left = max(0, MAX_FAILED_LOGIN_ATTEMPTS - user.failed_login_attempts)
        if attempts_left == 0:
            user.locked_until = now + timedelta(minutes=LOCKOUT_MINUTES)
        user.updated_at = now
        db.commit()
        if is_admin_portal:
            raise generic_admin_error
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_CREDENTIALS",
                "message": "Email/số điện thoại hoặc mật khẩu chưa đúng.",
                "attempts_left": attempts_left,
            },
        )

    expected_role = _expected_role_for_portal(portal)
    if expected_role and user.role != expected_role:
        if is_admin_portal:
            raise generic_admin_error
        raise HTTPException(
            status_code=403,
            detail={
                "code": "WRONG_PORTAL",
                "message": "Tài khoản này không thuộc cổng đăng nhập hiện tại.",
                "email": user.email,
                "role": user.role,
            },
        )

    if user.failed_login_attempts or user.locked_until is not None:
        user.failed_login_attempts = 0
        user.locked_until = None
        user.updated_at = now
        db.commit()
        db.refresh(user)

    venue_ids = get_user_venue_ids(db, user.id)
    return user, venue_ids


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _build_reset_url(raw_token: str) -> str:
    base_url = os.getenv("DINEVINA_PUBLIC_URL", "http://127.0.0.1:5173").rstrip("/")
    parsed = urlparse(base_url)
    if not parsed.scheme or not parsed.netloc:
        base_url = "http://127.0.0.1:5173"
    return f"{base_url}/dat-lai-mat-khau?token={quote(raw_token, safe='')}"


def _send_password_reset_email(recipient: str, full_name: str, reset_url: str) -> None:
    if os.getenv("PASSWORD_RESET_EMAIL_ENABLED", "").strip().lower() != "true":
        # Uvicorn leaves the root logger at WARNING, so INFO would never be seen.
        logger.warning("Password reset email delivery is disabled.")
        return
    try:
        sender = os.environ["SMTP_FROM"]
        msg = EmailMessage()
        msg["Subject"] = "DineVina: Đặt lại mật khẩu tài khoản"
        msg["From"] = sender
        msg["To"] = recipient
        msg.set_content(
            f"Xin chào {full_name},\n\n"
            f"Bạn đã yêu cầu đặt lại mật khẩu tài khoản DineVina.\n"
            f"Nhấn vào liên kết sau (hết hạn sau {RESET_TOKEN_TTL_MINUTES} phút):\n"
            f"{reset_url}\n\n"
            f"Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email.\n\nDineVina"
        )
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS) as smtp:
            smtp.ehlo()
            smtp.starttls(context=ssl.create_default_context())
            smtp.ehlo()
            smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException, KeyError, ValueError) as exc:
        logger.warning(
            "Password reset email delivery failed (%s).",
            describe_email_delivery_error(exc),
        )


def _is_postgresql(db: Session) -> bool:
    return db.bind is not None and db.bind.dialect.name == "postgresql"


def _handle_reset_without_active_account(db: Session, email: str) -> None:
    """Help unverified accounts recover without revealing account state.

    A reset link cannot be used until the mailbox is verified, so send a new
    verification link instead (resend_verification applies its own cooldown).
    """
    status = db.scalar(select(UserModel.status).where(UserModel.email == email))
    pending = status == "pending_verification"
    logger.warning(
        "Password reset skipped (reason=%s).",
        "pending_verification" if pending else "no_active_account",
    )
    if pending:
        resend_verification(db, email)


def request_password_reset(db: Session, email_raw: str) -> str | None:
    """Create a single-use password reset token if the account exists.

    Returns the raw reset token only for internal/test callers; HTTP handlers
    must never expose it to clients unless an explicit dev flag is enabled.
    """
    email = normalize_email(email_raw)
    if not email or not EMAIL_RE.match(email):
        return None
    use_for_update = _is_postgresql(db)
    user_stmt = select(UserModel).where(
        UserModel.email == email, UserModel.status == "active"
    )
    if use_for_update:
        user_stmt = user_stmt.with_for_update()
    user = db.scalar(user_stmt)
    if user is None:
        _handle_reset_without_active_account(db, email)
        return None

    now = datetime.now(UTC)
    existing_stmt = select(PasswordResetTokenModel).where(
        PasswordResetTokenModel.user_id == user.id,
        PasswordResetTokenModel.used_at.is_(None),
    )
    if use_for_update:
        existing_stmt = existing_stmt.with_for_update()
    existing = db.scalars(existing_stmt).all()
    for row in existing:
        row.used_at = now

    raw_token = secrets.token_urlsafe(32)
    record = PasswordResetTokenModel(
        id=f"prt-{uuid4().hex[:12]}",
        user_id=user.id,
        token_hash=_hash_reset_token(raw_token),
        expires_at=now + timedelta(minutes=RESET_TOKEN_TTL_MINUTES),
        used_at=None,
        created_at=now,
    )
    db.add(record)
    db.commit()

    reset_url = _build_reset_url(raw_token)
    _send_password_reset_email(user.email, user.full_name, reset_url)
    return raw_token


def reset_password_with_token(
    db: Session, *, raw_token: str, new_password: str
) -> UserModel:
    cleaned = raw_token.strip()
    if not cleaned:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_RESET_TOKEN",
                "message": "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
            },
        )
    token_hash = _hash_reset_token(cleaned)
    user_id = db.scalar(
        select(PasswordResetTokenModel.user_id).where(
            PasswordResetTokenModel.token_hash == token_hash
        )
    )
    use_for_update = _is_postgresql(db)
    # Lock the user row first, matching request_password_reset's lock order.
    user: UserModel | None = None
    record: PasswordResetTokenModel | None = None
    if user_id:
        user_stmt = select(UserModel).where(UserModel.id == user_id)
        if use_for_update:
            user_stmt = user_stmt.with_for_update()
        user = db.scalar(user_stmt)
        if user is not None:
            record_stmt = select(PasswordResetTokenModel).where(
                PasswordResetTokenModel.token_hash == token_hash
            )
            if use_for_update:
                record_stmt = record_stmt.with_for_update()
            record = db.scalar(record_stmt)

    now = datetime.now(UTC)
    if (
        record is None
        or record.used_at is not None
        or _ensure_utc(record.expires_at) <= now
        or user is None
        or user.status != "active"
    ):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_RESET_TOKEN",
                "message": "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
            },
        )

    validate_password_for_role(new_password, user.role)
    user.password_hash = hash_password(new_password)
    user.token_version = (user.token_version or 1) + 1
    user.failed_login_attempts = 0
    user.locked_until = None
    user.updated_at = now
    record.used_at = now
    db.commit()
    db.refresh(user)
    return user


def update_user_profile(
    db: Session,
    *,
    user_id: str,
    full_name: str,
    phone: str | None,
    preferences: dict | None,
) -> UserModel:
    user = db.get(UserModel, user_id)
    if user is None or user.status != "active":
        raise HTTPException(
            status_code=401,
            detail={
                "code": "AUTH_REQUIRED",
                "message": "Tài khoản không tồn tại hoặc đã bị khóa.",
            },
        )

    clean_name = validate_name(full_name)
    clean_phone = validate_phone(phone, required=False)
    if clean_phone and clean_phone != user.phone:
        conflict = db.scalar(
            select(UserModel.id).where(
                UserModel.phone == clean_phone,
                UserModel.id != user.id,
            )
        )
        if conflict:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "PHONE_TAKEN",
                    "message": "Số điện thoại này đã được sử dụng bởi tài khoản khác.",
                },
            )

    user.full_name = clean_name
    user.phone = clean_phone
    if preferences is not None:
        user.preferences = dict(preferences)
    user.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(user)
    return user
