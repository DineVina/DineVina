"""Shared test helpers for real DB-backed authentication in backend tests."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import UTC, datetime

from app.auth import issue_session_token
from app.auth_service import hash_password
from app.database import SessionLocal
from app.models import UserModel, UserVenueMembershipModel, VenueModel

TEST_PASSWORD_HASH = hash_password("TestPass123!")


def ensure_test_user(
    user_id: str,
    role: str,
    venue_ids: Iterable[str] = (),
    *,
    email: str | None = None,
    full_name: str | None = None,
) -> tuple[str, list[str]]:
    """Ensure a real user row and venue memberships exist in the test database."""
    target_email = (email or f"{user_id}@test.dinevina.local").strip().lower()
    target_name = full_name or user_id
    desired_venues = sorted({v.strip() for v in venue_ids if v.strip()})
    now = datetime.now(UTC)

    with SessionLocal() as db:
        user = db.get(UserModel, user_id)
        if user is None:
            user = db.query(UserModel).filter(UserModel.email == target_email).first()
        if user is None:
            user = UserModel(
                id=user_id,
                email=target_email,
                phone=None,
                full_name=target_name,
                password_hash=TEST_PASSWORD_HASH,
                role=role,
                status="active",
                preferences={},
                failed_login_attempts=0,
                locked_until=None,
                token_version=1,
                created_at=now,
                updated_at=now,
            )
            db.add(user)
            db.flush()
        else:
            user.role = role
            user.status = "active"
            user_id = user.id

        # Replace memberships so tests match the exact requested venue scope
        db.query(UserVenueMembershipModel).filter(
            UserVenueMembershipModel.user_id == user_id
        ).delete()
        active_venues: list[str] = []
        for venue_id in desired_venues:
            if db.get(VenueModel, venue_id) is None:
                continue
            db.add(
                UserVenueMembershipModel(
                    id=f"uvm-{user_id}-{venue_id}"[:64],
                    user_id=user_id,
                    venue_id=venue_id,
                    role="owner",
                    created_at=now,
                )
            )
            active_venues.append(venue_id)
        db.commit()

    return user_id, active_venues


def bearer_headers(
    user_id: str,
    role: str,
    venue_ids: Iterable[str] = (),
    *,
    email: str | None = None,
    ttl_seconds: int = 86_400,
) -> dict[str, str]:
    """Create a real DB user + memberships and return Authorization Bearer headers."""
    resolved_id, active_venues = ensure_test_user(
        user_id, role, venue_ids, email=email
    )
    with SessionLocal() as db:
        user = db.get(UserModel, resolved_id)
        token_version = (user.token_version or 1) if user else 1
    token, _ = issue_session_token(
        resolved_id,
        role,
        active_venues,
        ttl_seconds=ttl_seconds,
        token_version=token_version,
    )
    return {"Authorization": f"Bearer {token}"}
