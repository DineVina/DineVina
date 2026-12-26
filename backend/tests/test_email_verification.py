from datetime import UTC, datetime, timedelta
from uuid import uuid4

from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import EmailVerificationTokenModel, UserModel, VenueModel
from fastapi.testclient import TestClient

client = TestClient(app)


def payload():
    number = int(uuid4().hex[:8], 16) % 900000000 + 100000000
    return {
        "name": "Nguyen Test",
        "email": f"verify-{uuid4().hex}@example.test",
        "phone": f"0{number}",
        "password": "Password1",
    }


def test_verification_required_before_login_and_single_use(monkeypatch):
    ensure_db_seeded()
    messages = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: messages.append((user.email, token)),
    )
    data = payload()
    res = client.post("/api/auth/register", json=data)
    assert res.status_code == 201
    assert res.json()["status"] == "verification_required"
    assert "access_token" not in res.json()
    assert messages[0][0] == data["email"]
    login = {"identifier": data["email"], "password": data["password"], "portal": "web"}
    assert client.post("/api/auth/login", json=login).status_code == 401
    assert (
        client.post("/api/auth/verify-email", json={"token": "wrong"}).status_code
        == 400
    )
    assert (
        client.post(
            "/api/auth/verify-email", json={"token": messages[0][1]}
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/auth/verify-email", json={"token": messages[0][1]}
        ).status_code
        == 400
    )
    assert client.post("/api/auth/login", json=login).status_code == 200


def test_expired_link_and_resend(monkeypatch):
    ensure_db_seeded()
    messages = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: messages.append(token),
    )
    data = payload()
    assert client.post("/api/auth/register", json=data).status_code == 201
    with SessionLocal() as db:
        user = db.query(UserModel).filter_by(email=data["email"]).one()
        token = db.query(EmailVerificationTokenModel).filter_by(user_id=user.id).one()
        token.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        token.created_at = datetime.now(UTC) - timedelta(minutes=2)
        db.commit()
    assert (
        client.post("/api/auth/verify-email", json={"token": messages[0]}).status_code
        == 400
    )
    assert (
        client.post(
            "/api/auth/resend-verification", json={"email": data["email"]}
        ).status_code
        == 200
    )
    assert len(messages) == 2
    assert (
        client.post("/api/auth/verify-email", json={"token": messages[0]}).status_code
        == 400
    )
    assert (
        client.post("/api/auth/verify-email", json={"token": messages[1]}).status_code
        == 200
    )


def test_smtp_failure_rolls_back_registration(monkeypatch):
    ensure_db_seeded()

    def fail(_user, _token):
        raise OSError("mail offline")

    monkeypatch.setattr("app.email_verification._send_verification_email", fail)
    data = payload()
    assert client.post("/api/auth/register", json=data).status_code == 503
    with SessionLocal() as db:
        assert db.query(UserModel).filter_by(email=data["email"]).first() is None


def test_partner_verification_required(monkeypatch):
    ensure_db_seeded()
    messages = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: messages.append(token),
    )
    data = payload()
    partner = {
        "venue_name": "Quán kiểm thử",
        "contact_name": data["name"],
        "phone": data["phone"],
        "email": data["email"],
        "password": "Password1",
    }
    result = client.post("/api/auth/partner/register", json=partner)
    assert result.status_code == 201, result.text
    assert result.json()["status"] == "verification_required"
    login = {"identifier": data["email"], "password": "Password1", "portal": "partner"}
    assert client.post("/api/auth/login", json=login).status_code == 401
    assert (
        client.post("/api/auth/verify-email", json={"token": messages[0]}).status_code
        == 200
    )
    assert client.post("/api/auth/login", json=login).status_code == 200
    with SessionLocal() as db:
        venue = db.get(VenueModel, result.json()["venue_id"])
        user = db.get(UserModel, result.json()["user_id"])
        if venue is not None:
            db.delete(venue)
        if user is not None:
            db.delete(user)
        db.commit()


def test_resend_is_generic_and_rate_limited(monkeypatch):
    ensure_db_seeded()
    tokens = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: tokens.append(token),
    )
    data = payload()
    assert client.post("/api/auth/register", json=data).status_code == 201
    expected = client.post(
        "/api/auth/resend-verification", json={"email": data["email"]}
    )
    unknown = client.post(
        "/api/auth/resend-verification", json={"email": "unknown@example.test"}
    )
    assert expected.status_code == unknown.status_code == 200
    assert expected.json() == unknown.json()
    assert len(tokens) == 1


def test_concurrent_verification_consumes_token_once(monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.database import engine

    if engine.dialect.name != "postgresql":
        import pytest

        pytest.skip("PostgreSQL row locks required")
    ensure_db_seeded()
    tokens = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: tokens.append(token),
    )
    assert client.post("/api/auth/register", json=payload()).status_code == 201
    barrier = Barrier(2)

    def verify():
        with TestClient(app) as concurrent_client:
            barrier.wait(timeout=10)
            return concurrent_client.post(
                "/api/auth/verify-email", json={"token": tokens[0]}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(lambda _: verify(), range(2))) == [200, 400]


def test_verification_email_uses_smtp_and_fragment(monkeypatch):
    from app.email_verification import _send_verification_email

    messages = []
    monkeypatch.setenv("DINEVINA_PUBLIC_URL", "https://dinevina.duckdns.org")
    monkeypatch.setenv("SMTP_FROM", "DineVina <sender@example.test>")
    monkeypatch.setenv("SMTP_USERNAME", "sender@example.test")
    monkeypatch.setenv("SMTP_PASSWORD", "test-only")

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert (host, port, timeout) == ("smtp.gmail.com", 587, 20)

        def __enter__(self):
            return self

        def __exit__(self, *args: object):
            pass

        def ehlo(self):
            pass

        def starttls(self, *, context):
            assert context is not None

        def login(self, username, password):
            assert username == "sender@example.test"
            assert password == "test-only"

        def send_message(self, message):
            messages.append(message)

    monkeypatch.setattr("app.email_verification.smtplib.SMTP", FakeSMTP)
    _send_verification_email(
        UserModel(email="recipient@example.test", full_name="Tên Test"),
        "one-time-token",
    )
    assert messages[0]["To"] == "recipient@example.test"
    assert (
        "https://dinevina.duckdns.org/xac-minh-email#token=one-time-token"
        in messages[0].get_content()
    )


def test_smtp_failure_logs_safe_error_code_without_leaking_recipient(
    monkeypatch, caplog
):
    import logging
    import smtplib

    ensure_db_seeded()
    data = payload()
    leak_marker = "leak-check@example.test"

    def fail(_user, _token):
        raise smtplib.SMTPAuthenticationError(
            535, f"5.7.8 auth failed for {leak_marker}".encode()
        )

    monkeypatch.setattr("app.email_verification._send_verification_email", fail)
    with caplog.at_level(logging.WARNING):
        res = client.post("/api/auth/register", json=data)
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "VERIFICATION_DELIVERY_FAILED"
    with SessionLocal() as db:
        assert db.query(UserModel).filter_by(email=data["email"]).first() is None
    assert "SMTPAuthenticationError" in caplog.text
    assert "smtp_code=535" in caplog.text
    assert data["email"] not in caplog.text
    assert leak_marker not in caplog.text


def test_resend_failure_logs_warning_and_rolls_back(monkeypatch, caplog):
    import errno
    import logging

    ensure_db_seeded()
    tokens = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda _user, token: tokens.append(token),
    )
    data = payload()
    assert client.post("/api/auth/register", json=data).status_code == 201
    with SessionLocal() as db:
        user = db.query(UserModel).filter_by(email=data["email"]).one()
        token = db.query(EmailVerificationTokenModel).filter_by(user_id=user.id).one()
        token.created_at = datetime.now(UTC) - timedelta(minutes=2)
        db.commit()

    def fail(_user, _token):
        raise ConnectionRefusedError(errno.ECONNREFUSED, "Connection refused")

    monkeypatch.setattr("app.email_verification._send_verification_email", fail)
    with caplog.at_level(logging.WARNING):
        res = client.post("/api/auth/resend-verification", json={"email": data["email"]})
    assert res.status_code == 200
    assert "ConnectionRefusedError" in caplog.text
    assert f"errno={errno.ECONNREFUSED}" in caplog.text
    assert "status=503" in caplog.text
    assert data["email"] not in caplog.text



def test_forgot_password_resends_verification_to_pending_account(monkeypatch, caplog):
    ensure_db_seeded()
    sent = []
    reset_mails = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: sent.append((user.email, token)),
    )
    monkeypatch.setattr(
        "app.auth_service._send_password_reset_email",
        lambda *args: reset_mails.append(args),
    )
    data = payload()
    assert client.post("/api/auth/register", json=data).status_code == 201
    unknown = client.post(
        "/api/auth/forgot-password", json={"email": "nobody@example.test"}
    )

    # Within the resend cooldown nothing is sent, and the response stays generic.
    res = client.post("/api/auth/forgot-password", json={"email": data["email"]})
    assert (res.status_code, res.json()) == (unknown.status_code, unknown.json())
    assert len(sent) == 1

    with SessionLocal() as db:
        user = db.query(UserModel).filter_by(email=data["email"]).one()
        token = db.query(EmailVerificationTokenModel).filter_by(user_id=user.id).one()
        token.created_at = datetime.now(UTC) - timedelta(minutes=2)
        db.commit()

    with caplog.at_level("WARNING"):
        res = client.post("/api/auth/forgot-password", json={"email": data["email"]})
    assert (res.status_code, res.json()) == (unknown.status_code, unknown.json())
    assert [email for email, _ in sent] == [data["email"]] * 2
    assert reset_mails == []
    assert "Password reset skipped (reason=pending_verification)" in caplog.text
    assert data["email"] not in caplog.text

    # The new link activates the account, after which a reset link is sent.
    assert (
        client.post("/api/auth/verify-email", json={"token": sent[1][1]}).status_code
        == 200
    )
    client.post("/api/auth/forgot-password", json={"email": data["email"]})
    assert [args[0] for args in reset_mails] == [data["email"]]


def test_forgot_password_logs_skip_reason_without_email(monkeypatch, caplog):
    ensure_db_seeded()
    sent = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda user, token: sent.append(user.email),
    )
    email = f"missing-{uuid4().hex}@example.test"
    with caplog.at_level("WARNING"):
        res = client.post("/api/auth/forgot-password", json={"email": email})
    assert res.status_code == 200
    assert sent == []
    assert "Password reset skipped (reason=no_active_account)" in caplog.text
    assert email not in caplog.text
