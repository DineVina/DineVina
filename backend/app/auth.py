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
from .models import VenueModel
from .security import (
    classify_portal_origin,
    is_role_allowed_for_portal,
    portal_boundary_enabled,
)

_DB_DEPENDENCY = Depends(get_db)

SESSION_COOKIE_NAME = "dinevina_session"
DEFAULT_DEV_SECRET = "dinevina-dev-only-secret-change-in-production"
VALID_ROLES = frozenset({"customer", "partner_staff", "administrator"})


@dataclass(frozen=True)
class ActorContext:
    user_id: str
    role: str
    owned_venue_ids: frozenset[str]


def allow_demo_headers() -> bool:
    return os.getenv("AUTH_ALLOW_DEMO_HEADERS", "true").strip().lower() == "true"


def allow_demo_login() -> bool:
    return os.getenv("AUTH_ALLOW_DEMO_LOGIN", "true").strip().lower() == "true"


def _get_auth_secret() -> bytes:
    configured = os.getenv("AUTH_SECRET_KEY", "").strip()
    if configured:
        return configured.encode("utf-8")
    if allow_demo_headers() or allow_demo_login():
        return DEFAULT_DEV_SECRET.encode("utf-8")
    raise RuntimeError("AUTH_SECRET_KEY is required when demo auth is disabled.")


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


def verify_session_token(token: str) -> ActorContext:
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
    if not user_id or role not in VALID_ROLES:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "INVALID_SESSION_TOKEN",
                "message": "Session token missing valid actor claims.",
            },
        )

    venues = payload.get("venues") or []
    owned = frozenset(str(v).strip() for v in venues if str(v).strip())
    return ActorContext(user_id=user_id, role=role, owned_venue_ids=owned)


def _parse_owned_venues(raw_venues: str | None) -> frozenset[str]:
    if not raw_venues:
        return frozenset()
    return frozenset(v.strip() for v in raw_venues.split(",") if v.strip())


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


def _resolve_owned_venues(actor: ActorContext, db: Session) -> ActorContext:
    if actor.role != "partner_staff":
        return actor
    owned = db.scalars(select(VenueModel.id).where(VenueModel.owner_user_id == actor.user_id)).all()
    return ActorContext(actor.user_id, actor.role, actor.owned_venue_ids.union(owned))


def get_current_actor(
    request: Request,
    authorization: str | None = Header(default=None, alias="Authorization"),
    session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    x_user_role: str | None = Header(default=None, alias="X-User-Role"),
    x_partner_venues: str | None = Header(default=None, alias="X-Partner-Venues"),
    db: Session = _DB_DEPENDENCY,
) -> ActorContext:
    """Resolve authenticated actor from Bearer token, HttpOnly cookie, or demo headers."""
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
        return _resolve_owned_venues(_enforce_actor_portal(request, verify_session_token(token)), db)

    if session_cookie:
        return _resolve_owned_venues(_enforce_actor_portal(request, verify_session_token(session_cookie)), db)

    if not allow_demo_headers():
        raise HTTPException(
            status_code=401,
            detail={
                "code": "AUTH_REQUIRED",
                "message": "Signed session token or cookie is required.",
            },
        )

    if not x_user_id or not x_user_id.strip() or not x_user_role:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "AUTH_REQUIRED",
                "message": "Authentication required (Bearer token, session cookie, or actor headers).",
            },
        )

    role = x_user_role.strip()
    if role not in VALID_ROLES:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "INVALID_ROLE",
                "message": f"Unsupported actor role: {role}.",
            },
        )

    actor = ActorContext(
        user_id=x_user_id.strip(),
        role=role,
        owned_venue_ids=_parse_owned_venues(x_partner_venues),
    )
    return _resolve_owned_venues(_enforce_actor_portal(request, actor), db)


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
