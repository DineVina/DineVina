from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from app.auth_service import request_password_reset, verify_password
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import (
    PasswordResetTokenModel,
    UserModel,
    UserVenueMembershipModel,
    VenueModel,
)
from app.seed import seed_f1_accounts
from fastapi.testclient import TestClient

client = TestClient(app)


@pytest.fixture(autouse=True)
def verification_mail(monkeypatch):
    tokens = {}
    monkeypatch.setattr("app.email_verification._send_verification_email", lambda user, token: tokens.update({user.email: token}))
    return tokens


def _verify_login(email, password, tokens, portal="web"):
    assert client.post("/api/auth/verify-email", json={"token": tokens[email]}).status_code == 200
    result = client.post("/api/auth/login", json={"identifier": email, "password": password, "portal": portal})
    assert result.status_code == 200, result.text
    return result.json()


def _unique_email(prefix: str = "cust") -> str:
    return f"{prefix}-{uuid4().hex[:8]}@dinevina.test"


def _unique_phone() -> str:
    digits = str(int(uuid4().hex[:9], 16) % 900000000 + 100000000)
    return f"0{digits}"


def test_seeded_accounts_for_all_three_roles_and_memberships() -> None:
    ensure_db_seeded()
    with SessionLocal() as db:
        customer = db.query(UserModel).filter_by(email="minhanh@dinevina.vn").first()
        partner = db.query(UserModel).filter_by(email="partner@dinevina.vn").first()
        admin = db.query(UserModel).filter_by(email="admin@dinevina.vn").first()
        assert customer is not None and customer.role == "customer"
        assert partner is not None and partner.role == "partner_staff"
        assert admin is not None and admin.role == "administrator"
        assert not customer.password_hash.startswith("Demo")
        assert verify_password("Demo12345", customer.password_hash)

        venues = {
            row.venue_id
            for row in db.query(UserVenueMembershipModel)
            .filter_by(user_id=partner.id)
            .all()
        }
        assert {"v-hcmc-001", "v-hcmc-002"} <= venues


def test_seeded_partners_do_not_share_venues() -> None:
    ensure_db_seeded()
    with SessionLocal() as db:
        partner2 = db.query(UserModel).filter_by(email="partner2@dinevina.vn").first()
        assert partner2 is not None
        # Simulate a database seeded by an older version that shared v-hcmc-002.
        if db.get(UserVenueMembershipModel, "uvm-seed-partner-002-v-hcmc-002") is None:
            db.add(
                UserVenueMembershipModel(
                    id="uvm-seed-partner-002-v-hcmc-002",
                    user_id=partner2.id,
                    venue_id="v-hcmc-002",
                    role="owner",
                )
            )
            db.commit()

        seed_f1_accounts(db)

        partner2_venues = {
            row.venue_id
            for row in db.query(UserVenueMembershipModel).filter_by(user_id=partner2.id).all()
        }
        assert partner2_venues == {"v-hcmc-003"}

        owners_by_venue: dict[str, set[str]] = {}
        seed_ids = {"seed-partner-001", "seed-partner-002"}
        for row in db.query(UserVenueMembershipModel).filter(
            UserVenueMembershipModel.user_id.in_(seed_ids)
        ):
            owners_by_venue.setdefault(row.venue_id, set()).add(row.user_id)
        assert all(len(owners) == 1 for owners in owners_by_venue.values())


def test_register_customer_hashes_password_and_rejects_duplicates_and_invalid(verification_mail) -> None:
    ensure_db_seeded()
    email = _unique_email("reg")
    phone = _unique_phone()

    bad = client.post(
        "/api/auth/register",
        json={
            "name": "A",
            "email": "not-an-email",
            "phone": "12345",
            "password": "short",
        },
    )
    assert bad.status_code == 422

    weak_pw = client.post(
        "/api/auth/register",
        json={
            "name": "Nguyen Van A",
            "email": email,
            "phone": phone,
            "password": "onlyletters",
        },
    )
    assert weak_pw.status_code == 422
    assert weak_pw.json()["detail"]["code"] == "WEAK_PASSWORD"

    ok = client.post(
        "/api/auth/register",
        json={
            "name": "Nguyen Van A",
            "email": email.upper(),
            "phone": f"+84{phone[1:]}",
            "password": "Password1",
        },
    )
    assert ok.status_code == 201, ok.text
    assert ok.json()["status"] == "verification_required"
    data = _verify_login(email, "Password1", verification_mail)
    assert data["role"] == "customer"
    assert data["email"] == email
    assert data["phone"] == phone
    assert data["access_token"]

    with SessionLocal() as db:
        stored = db.query(UserModel).filter_by(email=email).one()
        assert stored.password_hash != "Password1"
        assert stored.password_hash.startswith("scrypt$")
        assert verify_password("Password1", stored.password_hash)

    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Duplicate",
            "email": email,
            "phone": _unique_phone(),
            "password": "Password1",
        },
    )
    assert dup.status_code == 409
    assert dup.json()["detail"]["code"] == "EMAIL_TAKEN"


def test_login_with_email_or_phone_lockout_and_portal_isolation(verification_mail) -> None:
    ensure_db_seeded()
    email = _unique_email("login")
    phone = _unique_phone()
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Test Diner",
            "email": email,
            "phone": phone,
            "password": "Password1",
        },
    )
    assert reg.status_code == 201
    _verify_login(email, "Password1", verification_mail)

    ok_phone = client.post(
        "/api/auth/login",
        json={"identifier": phone, "password": "Password1", "portal": "web"},
    )
    assert ok_phone.status_code == 200
    assert ok_phone.json()["email"] == email

    wrong_portal = client.post(
        "/api/auth/login",
        json={"identifier": email, "password": "Password1", "portal": "partner"},
    )
    assert wrong_portal.status_code == 403
    assert wrong_portal.json()["detail"]["code"] == "WRONG_PORTAL"
    assert wrong_portal.json()["detail"]["email"] == email

    admin_reject_wrong_role = client.post(
        "/api/auth/login",
        json={"identifier": email, "password": "Password1", "portal": "admin"},
    )
    assert admin_reject_wrong_role.status_code == 401
    assert admin_reject_wrong_role.json()["detail"]["code"] == "INVALID_CREDENTIALS"
    assert "attempts_left" not in admin_reject_wrong_role.json()["detail"]

    for remaining in (4, 3, 2, 1, 0):
        res = client.post(
            "/api/auth/login",
            json={"identifier": email, "password": "WrongPass9", "portal": "web"},
        )
        assert res.status_code == 401
        assert res.json()["detail"]["attempts_left"] == remaining

    locked = client.post(
        "/api/auth/login",
        json={"identifier": email, "password": "Password1", "portal": "web"},
    )
    assert locked.status_code == 423
    assert locked.json()["detail"]["code"] == "ACCOUNT_LOCKED"


def test_partner_registration_creates_draft_venue_and_db_membership(verification_mail) -> None:
    ensure_db_seeded()
    email = _unique_email("preg")
    phone = _unique_phone()

    weak = client.post(
        "/api/auth/partner/register",
        json={
            "venue_name": "Quán Test",
            "contact_name": "Chủ Quán",
            "phone": phone,
            "email": email,
            "password": "password1",
        },
    )
    assert weak.status_code == 422
    assert weak.json()["detail"]["code"] == "WEAK_PASSWORD"

    res = client.post(
        "/api/auth/partner/register",
        json={
            "venue_name": "Quán Mới F1",
            "contact_name": "Chủ Quán F1",
            "phone": phone,
            "email": email,
            "password": "StrongPass1",
        },
    )
    assert res.status_code == 201, res.text
    venue_id = res.json()["venue_id"]
    user_id = res.json()["user_id"]
    _verify_login(email, "StrongPass1", verification_mail, "partner")

    try:
        with SessionLocal() as db:
            venue = db.get(VenueModel, venue_id)
            assert venue is not None and venue.status == "draft"
            membership = (
                db.query(UserVenueMembershipModel)
                .filter_by(user_id=user_id, venue_id=venue_id)
                .first()
            )
            assert membership is not None

        login = client.post(
            "/api/auth/login",
            json={"identifier": email, "password": "StrongPass1", "portal": "partner"},
        )
        assert login.status_code == 200
        assert venue_id in login.json()["owned_venue_ids"]
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get(f"/api/partner/venues/{venue_id}", headers=headers).status_code == 200
        assert client.get("/api/partner/venues/v-hcmc-001/dishes", headers=headers).status_code == 403
        assert client.get(f"/api/venues/{venue_id}").status_code == 404
    finally:
        with SessionLocal() as db:
            venue = db.get(VenueModel, venue_id)
            if venue is not None:
                db.delete(venue)
            user = db.get(UserModel, user_id)
            if user is not None:
                db.delete(user)
            db.commit()


def test_profile_get_and_update_me_and_cannot_escalate_role(verification_mail) -> None:
    ensure_db_seeded()
    anon = TestClient(app)
    assert anon.get("/api/me").status_code == 401

    email = _unique_email("me")
    phone = _unique_phone()
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Before Update",
            "email": email,
            "phone": phone,
            "password": "Password1",
        },
    )
    assert reg.status_code == 201
    token = _verify_login(email, "Password1", verification_mail)["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    get_res = client.get("/api/me", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["full_name"] == "Before Update"

    new_phone = _unique_phone()
    put_res = client.put(
        "/api/me",
        headers=headers,
        json={
            "full_name": "After Update",
            "phone": f"+84{new_phone[1:]}",
            "preferences": {"cuisines": ["Món Nhật"], "area": "Quận 3"},
            "role": "administrator",
        },
    )
    assert put_res.status_code == 200
    updated = put_res.json()
    assert updated["full_name"] == "After Update"
    assert updated["phone"] == new_phone
    assert updated["preferences"] == {"cuisines": ["Món Nhật"], "area": "Quận 3"}
    assert updated["role"] == "customer"


def test_password_reset_is_single_use_and_revokes_existing_sessions(verification_mail) -> None:
    ensure_db_seeded()
    email = _unique_email("reset")
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Reset Diner",
            "email": email,
            "phone": _unique_phone(),
            "password": "OldPassword1",
        },
    )
    assert reg.status_code == 201
    token = _verify_login(email, "OldPassword1", verification_mail)["access_token"]
    old_headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/me", headers=old_headers).status_code == 200

    # HTTP endpoint never leaks whether an account exists
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@dinevina.test"})
    assert unknown.status_code == 200
    known = client.post("/api/auth/forgot-password", json={"email": email})
    assert known.status_code == 200
    assert "token" not in known.json()

    with SessionLocal() as db:
        raw_token = request_password_reset(db, email)
    assert raw_token is not None

    bad_reset = client.post(
        "/api/auth/reset-password",
        json={"token": "tampered-token", "password": "NewPassword2"},
    )
    assert bad_reset.status_code == 400
    assert bad_reset.json()["detail"]["code"] == "INVALID_RESET_TOKEN"

    ok_reset = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token, "password": "NewPassword2"},
    )
    assert ok_reset.status_code == 200
    assert ok_reset.json()["email"] == email

    # Single-use token cannot be replayed
    replay = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token, "password": "NewPassword3"},
    )
    assert replay.status_code == 400

    # Existing session token was revoked by token_version bump
    assert TestClient(app).get("/api/me", headers=old_headers).status_code == 401

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/auth/login",
        json={"identifier": email, "password": "OldPassword1", "portal": "web"},
    )
    assert old_login.status_code == 401
    new_login = client.post(
        "/api/auth/login",
        json={"identifier": email, "password": "NewPassword2", "portal": "web"},
    )
    assert new_login.status_code == 200

    # Expired token is rejected
    with SessionLocal() as db:
        expired_raw = request_password_reset(db, email)
        row = db.query(PasswordResetTokenModel).join(
            UserModel, UserModel.id == PasswordResetTokenModel.user_id
        ).filter(
            UserModel.email == email, PasswordResetTokenModel.used_at.is_(None)
        ).one()
        row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        db.commit()
    assert expired_raw is not None
    expired_res = client.post(
        "/api/auth/reset-password",
        json={"token": expired_raw, "password": "AnotherPassword4"},
    )
    assert expired_res.status_code == 400
    assert expired_res.json()["detail"]["code"] == "INVALID_RESET_TOKEN"


def test_revoking_db_membership_immediately_blocks_partner_access(verification_mail) -> None:
    ensure_db_seeded()
    email = _unique_email("revoke")
    reg = client.post(
        "/api/auth/partner/register",
        json={
            "venue_name": "Quán Thu Hồi",
            "contact_name": "Partner Revoke",
            "phone": _unique_phone(),
            "email": email,
            "password": "StrongPass1",
        },
    )
    assert reg.status_code == 201
    user_id = reg.json()["user_id"]
    venue_id = reg.json()["venue_id"]
    _verify_login(email, "StrongPass1", verification_mail, "partner")

    try:
        login = client.post(
            "/api/auth/login",
            json={"identifier": email, "password": "StrongPass1", "portal": "partner"},
        )
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        assert client.get(f"/api/partner/venues/{venue_id}", headers=headers).status_code == 200

        with SessionLocal() as db:
            db.query(UserVenueMembershipModel).filter_by(
                user_id=user_id, venue_id=venue_id
            ).delete()
            db.commit()

        # Even with a valid signed token that still mentions venue_id, DB check blocks access
        assert client.get(f"/api/partner/venues/{venue_id}", headers=headers).status_code == 403
        assert all(item["id"] != venue_id for item in client.get("/api/partner/venues", headers=headers).json()["items"])
        assert (
            client.get(
                f"/api/partner/venues/{venue_id}/dishes", headers=headers
            ).status_code
            == 403
        )
    finally:
        with SessionLocal() as db:
            venue = db.get(VenueModel, venue_id)
            if venue is not None:
                db.delete(venue)
            user = db.get(UserModel, user_id)
            if user is not None:
                db.delete(user)
            db.commit()


def test_disabled_password_reset_delivery_does_not_log_reset_link(monkeypatch, caplog) -> None:
    from app.auth_service import _send_password_reset_email

    monkeypatch.setenv("PASSWORD_RESET_EMAIL_ENABLED", "false")
    marker = "example-sensitive-reset-marker"
    with caplog.at_level("INFO"):
        _send_password_reset_email("example@example.test", "Example", f"https://example.test/reset?token={marker}")
    assert marker not in caplog.text


def test_reset_password_with_token_enforces_single_use_and_bumps_token_version(
    verification_mail,
) -> None:
    from app.auth_service import reset_password_with_token
    from fastapi import HTTPException

    ensure_db_seeded()
    email = _unique_email("reset-single-use")
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Single Use Diner",
            "email": email,
            "phone": _unique_phone(),
            "password": "InitPassword1",
        },
    )
    assert reg.status_code == 201
    access_token = _verify_login(email, "InitPassword1", verification_mail)["access_token"]
    old_headers = {"Authorization": f"Bearer {access_token}"}
    assert client.get("/api/me", headers=old_headers).status_code == 200

    with SessionLocal() as db:
        user_before = db.query(UserModel).filter_by(email=email).first()
        assert user_before is not None
        initial_version = user_before.token_version or 1
        raw_token = request_password_reset(db, email)
    assert raw_token is not None

    with SessionLocal() as db:
        updated = reset_password_with_token(
            db, raw_token=raw_token, new_password="NextPassword2"
        )
        assert updated.token_version == initial_version + 1
        assert verify_password("NextPassword2", updated.password_hash)

    # Prior session must be rejected after token_version increment
    assert TestClient(app).get("/api/me", headers=old_headers).status_code == 401

    # Replaying the same reset token must fail with 400 INVALID_RESET_TOKEN
    with SessionLocal() as db:
        with pytest.raises(HTTPException) as exc_info:
            reset_password_with_token(
                db, raw_token=raw_token, new_password="ThirdPassword3"
            )
        assert exc_info.value.status_code == 400
        assert exc_info.value.detail["code"] == "INVALID_RESET_TOKEN"

        user_after = db.query(UserModel).filter_by(email=email).first()
        assert user_after is not None
        assert user_after.token_version == initial_version + 1
        assert verify_password("NextPassword2", user_after.password_hash)


def test_password_reset_queries_apply_for_update_in_canonical_order_on_postgresql(
    monkeypatch,
) -> None:
    from types import SimpleNamespace

    from app.auth_service import (
        _hash_reset_token,
        _is_postgresql,
        reset_password_with_token,
    )
    from sqlalchemy.dialects import postgresql, sqlite

    monkeypatch.setattr("app.auth_service._send_password_reset_email", lambda *_a: None)
    pg_dialect = postgresql.dialect()
    sqlite_dialect = sqlite.dialect()

    assert _is_postgresql(SimpleNamespace(bind=SimpleNamespace(dialect=sqlite_dialect))) is False
    assert _is_postgresql(SimpleNamespace(bind=SimpleNamespace(dialect=pg_dialect))) is True

    # 1) Verify request_password_reset locks users -> password_reset_tokens
    now = datetime.now(UTC)
    fake_user = SimpleNamespace(
        id="u-pg-1",
        email="pg-lock@dinevina.test",
        full_name="PG Lock User",
        role="customer",
        status="active",
        password_hash="old-hash",
        token_version=1,
        failed_login_attempts=0,
        locked_until=None,
        updated_at=now,
    )
    existing_token = SimpleNamespace(used_at=None)
    request_sql: list[str] = []

    class _FakeRequestSession:
        bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

        def scalar(self, stmt):
            request_sql.append(str(stmt.compile(dialect=pg_dialect)))
            return fake_user

        def scalars(self, stmt):
            request_sql.append(str(stmt.compile(dialect=pg_dialect)))
            return SimpleNamespace(all=lambda: [existing_token])

        def add(self, _obj):
            return None

        def commit(self):
            return None

    issued = request_password_reset(_FakeRequestSession(), fake_user.email)
    assert issued is not None
    assert existing_token.used_at is not None
    assert len(request_sql) == 2
    assert "FROM users" in request_sql[0] and "FOR UPDATE" in request_sql[0]
    assert (
        "FROM password_reset_tokens" in request_sql[1]
        and "FOR UPDATE" in request_sql[1]
    )

    # 2) Verify reset_password_with_token looks up user_id unlocked, then locks
    #    users -> password_reset_tokens in canonical order
    fake_record = SimpleNamespace(
        user_id=fake_user.id,
        token_hash=_hash_reset_token(issued),
        expires_at=now + timedelta(minutes=30),
        used_at=None,
    )
    reset_sql: list[str] = []
    reset_returns = [fake_user.id, fake_user, fake_record]

    class _FakeResetSession:
        bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

        def scalar(self, stmt):
            reset_sql.append(str(stmt.compile(dialect=pg_dialect)))
            return reset_returns.pop(0)

        def commit(self):
            return None

        def refresh(self, _obj):
            return None

    updated = reset_password_with_token(
        _FakeResetSession(), raw_token=issued, new_password="PgPassword2"
    )
    assert updated is fake_user
    assert fake_user.token_version == 2
    assert fake_record.used_at is not None
    assert len(reset_sql) == 3
    assert "FROM password_reset_tokens" in reset_sql[0]
    assert "FOR UPDATE" not in reset_sql[0]
    assert "FROM users" in reset_sql[1] and "FOR UPDATE" in reset_sql[1]
    assert (
        "FROM password_reset_tokens" in reset_sql[2]
        and "FOR UPDATE" in reset_sql[2]
    )


def test_password_reset_email_missing_smtp_from_logs_safe_warning(
    monkeypatch, caplog
) -> None:
    import logging

    from app.auth_service import _send_password_reset_email

    monkeypatch.setenv("PASSWORD_RESET_EMAIL_ENABLED", "true")
    monkeypatch.delenv("SMTP_FROM", raising=False)
    recipient = "missing-from@example.test"
    token_marker = "secret-reset-token-marker-1"
    with caplog.at_level(logging.WARNING):
        _send_password_reset_email(
            recipient,
            "Reset User",
            f"https://example.test/dat-lai-mat-khau?token={token_marker}",
        )
    assert "KeyError" in caplog.text
    assert "missing_env=SMTP_FROM" in caplog.text
    assert recipient not in caplog.text
    assert token_marker not in caplog.text


def test_password_reset_email_smtp_error_logs_safe_code_without_leaking_recipient(
    monkeypatch, caplog
) -> None:
    import logging
    import smtplib

    from app.auth_service import _send_password_reset_email

    monkeypatch.setenv("PASSWORD_RESET_EMAIL_ENABLED", "true")
    monkeypatch.setenv("SMTP_FROM", "DineVina <sender@example.test>")
    monkeypatch.setenv("SMTP_USERNAME", "sender@example.test")
    monkeypatch.setenv("SMTP_PASSWORD", "test-only")
    recipient = "reset-leak@example.test"
    token_marker = "secret-reset-token-marker-2"

    class FailingSMTP:
        def __init__(self, _host, _port, timeout=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args: object):
            pass

        def ehlo(self):
            pass

        def starttls(self, *, context):
            pass

        def login(self, _username, _password):
            pass

        def send_message(self, _message):
            raise smtplib.SMTPDataError(550, f"rejected {recipient}".encode())

    monkeypatch.setattr("app.auth_service.smtplib.SMTP", FailingSMTP)
    with caplog.at_level(logging.WARNING):
        _send_password_reset_email(
            recipient,
            "Reset User",
            f"https://example.test/dat-lai-mat-khau?token={token_marker}",
        )
    assert "SMTPDataError" in caplog.text
    assert "smtp_code=550" in caplog.text
    assert recipient not in caplog.text
    assert token_marker not in caplog.text

