import base64
import hashlib
import hmac
import json
import os
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi import Cookie, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import UserModel, UserVenueMembershipModel
from .security import (
    classify_portal_origin,
    is_role_allowed_for_portal,
    portal_boundary_enabled,
)

SESSION_COOKIE_NAME = "dinevina_session"
DEFAULT_DEV_SECRET = "dinevina-dev-only-secret-change-in-production"
VALID_ROLES = frozenset({"customer", "partner_staff", "administrator"})


@dataclass(frozen=True)
class ActorContext:
    user_id: str
    role: str
    owned_venue_ids: frozenset[str]


def _is_production_env() -> bool:
    env = (os.getenv("DINEVINA_ENV") or os.getenv("ENVIRONMENT") or "").strip().lower()
    return env in {"prod", "production"}


def _get_auth_secret() -> bytes:
    configured = os.getenv("AUTH_SECRET_KEY", "").strip()
    if configured:
        return configured.encode("utf-8")
    if _is_production_env():
        raise RuntimeError("AUTH_SECRET_KEY is required in production.")
    return DEFAULT_DEV_SECRET.encode("utf-8")


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def issue_session_token(
    user_id: str,
    role: str,
    owned_venue_ids: Iterable[str] = (),
    ttl_seconds: int = 86_400,
    token_version: int = 1,
) -> tuple[str, datetime]:
    clean_user = user_id.strip()
    if not clean_user:
        raise ValueError("user_id must not be empty")
    if role not in VALID_ROLES:
        raise ValueError(f"Unsupported role: {role}")

    now = datetime.now(UTC)
    expires_at = now + timedelta(seconds=ttl_seconds)
    payload = {
        "sub": clean_user,
        "role": role,
        "ver": int(token_version),
        "venues": sorted({v.strip() for v in owned_venue_ids if v.strip()}),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    payload_b64 = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signature = hmac.new(
        _get_auth_secret(), payload_b64.encode("ascii"), hashlib.sha256
    ).digest()
    token = f"{payload_b64}.{_b64url_encode(signature)}"
    return token, expires_at


def decode_session_token(token: str) -> tuple[str, str, int, frozenset[str]]:
    parts = token.strip().split(".")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Invalid session token format.",
            },
        )
    payload_b64, sig_b64 = parts
    try:
        secret = _get_auth_secret()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=500,
            detail={"code": "AUTH_MISCONFIGURED", "message": str(exc)},
        ) from exc

    expected_sig = hmac.new(
        secret, payload_b64.encode("ascii"), hashlib.sha256
    ).digest()
    try:
        actual_sig = _b64url_decode(sig_b64)
    except Exception as exc:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Malformed session token signature.",
            },
        ) from exc

    if not hmac.compare_digest(actual_sig, expected_sig):
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Invalid session token signature.",
            },
        )

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Corrupted session token payload.",
            },
        ) from exc

    exp = payload.get("exp")
    if not isinstance(exp, int) or exp <= int(datetime.now(UTC).timestamp()):
        raise HTTPException(
            status_code=401,
            detail={
                "code": "SESSION_EXPIRED",
                "message": "Session token has expired.",
            },
        )

    user_id = str(payload.get("sub", "")).strip()
    role = str(payload.get("role", "")).strip()
    token_version = payload.get("ver", 1)
    if not user_id or role not in VALID_ROLES or not isinstance(token_version, int):
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Session token missing valid actor claims.",
            },
        )

    venues = payload.get("venues") or []
    owned = frozenset(str(v).strip() for v in venues if str(v).strip())
    return user_id, role, token_version, owned


def verify_session_token(token: str) -> ActorContext:
    user_id, role, _ver, owned = decode_session_token(token)
    return ActorContext(user_id=user_id, role=role, owned_venue_ids=owned)


def _enforce_actor_portal(request: Request, actor: ActorContext) -> ActorContext:
    if portal_boundary_enabled():
        portal = classify_portal_origin(request.headers.get("origin"))
        if portal and not is_role_allowed_for_portal(portal, actor.role):
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "FORBIDDEN_PORTAL_ORIGIN",
                    "message": f"Role '{actor.role}' is not permitted from portal '{portal}'.",
                },
            )
    return actor


def _resolve_actor_from_db(db: Session, token: str) -> ActorContext:
    user_id, _claimed_role, token_version, _claimed_venues = decode_session_token(token)
    user = db.get(UserModel, user_id)
    if user is None or user.status != "active":
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Account is unavailable or disabled.",
            },
        )
    if (user.token_version or 1) != token_version:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "SESSION_EXPIRED",
                "message": "Session has been revoked. Please sign in again.",
            },
        )
    if user.role not in VALID_ROLES:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "INVALID_ROLE",
                "message": f"Unsupported actor role: {user.role}.",
            },
        )
    venue_ids = frozenset(
        db.scalars(
            select(UserVenueMembershipModel.venue_id).where(
                UserVenueMembershipModel.user_id == user.id
            )
        ).all()
    )
    return ActorContext(
        user_id=user.id,
        role=user.role,
        owned_venue_ids=venue_ids,
    )


_DB_DEPENDENCY = Depends(get_db)


def get_current_actor(
    request: Request,
    authorization: str | None = Header(default=None, alias="Authorization"),
    session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    db: Session = _DB_DEPENDENCY,
) -> ActorContext:
    """Resolve authenticated actor strictly from a verified Bearer token or HttpOnly cookie backed by DB."""
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise HTTPException(
                status_code=401,
                detail={
                    "code": "INVALID_SESSION_TOKEN",
                    "message": "Authorization header must use Bearer token.",
                },
            )
        return _enforce_actor_portal(request, _resolve_actor_from_db(db, token))

    if session_cookie:
        return _enforce_actor_portal(
            request, _resolve_actor_from_db(db, session_cookie)
        )

    raise HTTPException(
        status_code=401,
        detail={
            "code": "AUTH_REQUIRED",
            "message": "Signed session token or cookie is required.",
        },
    )


_ACTOR_DEPENDENCY = Depends(get_current_actor)


def require_roles(*allowed_roles: str):
    """Build a FastAPI dependency enforcing allowed actor roles."""
    allowed = frozenset(allowed_roles)

    def _checker(actor: ActorContext = _ACTOR_DEPENDENCY) -> ActorContext:
        if actor.role not in allowed:
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "FORBIDDEN_ROLE",
                    "message": "You do not have permission to perform this action.",
                },
            )
        return actor

    return _checker
