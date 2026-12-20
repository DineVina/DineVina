from datetime import timedelta

from app.auth import SESSION_COOKIE_NAME, issue_session_token
from app.main import app, ensure_db_seeded
from fastapi.testclient import TestClient

client = TestClient(app)


def test_cors_allows_configured_portal_origins_and_rejects_unknown_origin() -> None:
    for origin in (
        "https://dinevina-demo.duckdns.org",
        "https://dinevina-partner.duckdns.org",
        "https://dinevina-admin.duckdns.org",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ):
        res = client.options(
            "/api/venues",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == origin
        assert res.headers.get("access-control-allow-credentials") == "true"

    evil = client.options(
        "/api/venues",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert evil.headers.get("access-control-allow-origin") is None


def test_signed_session_roundtrip_bearer_cookie_and_logout() -> None:
    ensure_db_seeded()
    login = client.post(
        "/api/auth/session",
        json={
            "user_id": "partner-session-01",
            "role": "partner_staff",
            "venue_ids": ["v-hcmc-001"],
        },
        headers={"Origin": "https://dinevina-partner.duckdns.org"},
    )
    assert login.status_code == 200, login.text
    body = login.json()
    assert body["user_id"] == "partner-session-01"
    assert body["role"] == "partner_staff"
    assert body["owned_venue_ids"] == ["v-hcmc-001"]
    assert body["access_token"]
    assert SESSION_COOKIE_NAME in login.cookies

    me_bearer = client.get(
        "/api/auth/session",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me_bearer.status_code == 200
    assert me_bearer.json()["user_id"] == "partner-session-01"

    partner_api = client.get(
        "/api/partner/venues/v-hcmc-001/availability-settings",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert partner_api.status_code == 200

    logout = client.delete("/api/auth/session")
    assert logout.status_code == 200


def test_tampered_or_expired_token_returns_401() -> None:
    token, _ = issue_session_token("cust-1", "customer")
    tampered = token[:-4] + "AAAA"
    res = client.get("/api/auth/session", headers={"Authorization": f"Bearer {tampered}"})
    assert res.status_code == 401
    assert res.json()["detail"]["code"] == "INVALID_SESSION_TOKEN"

    expired_token, _ = issue_session_token(
        "cust-1",
        "customer",
        ttl_seconds=int(timedelta(seconds=-10).total_seconds()),
    )
    res_expired = client.get(
        "/api/auth/session", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert res_expired.status_code == 401
    assert res_expired.json()["detail"]["code"] == "SESSION_EXPIRED"


def test_strict_mode_rejects_raw_demo_headers(monkeypatch) -> None:
    monkeypatch.setenv("AUTH_ALLOW_DEMO_HEADERS", "false")
    monkeypatch.setenv("AUTH_SECRET_KEY", "test-strict-secret-key-at-least-32b")

    res_headers = client.get(
        "/api/reservations",
        headers={"X-User-Id": "spoofed", "X-User-Role": "customer"},
    )
    assert res_headers.status_code == 401
    assert res_headers.json()["detail"]["code"] == "AUTH_REQUIRED"

    token, _ = issue_session_token("real-cust-1", "customer")
    res_bearer = client.get(
        "/api/reservations",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res_bearer.status_code == 200


def test_portal_origin_isolation_enforced() -> None:
    customer_origin = "https://dinevina-demo.duckdns.org"
    partner_origin = "https://dinevina-partner.duckdns.org"
    admin_origin = "https://dinevina-admin.duckdns.org"

    res_web_partner = client.get(
        "/api/partner/reservations",
        headers={
            "Origin": customer_origin,
            "X-User-Id": "partner-001",
            "X-User-Role": "partner_staff",
            "X-Partner-Venues": "v-hcmc-001",
        },
    )
    assert res_web_partner.status_code == 403
    assert res_web_partner.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"
    assert res_web_partner.headers.get("access-control-allow-origin") == customer_origin

    res_web_mint_admin = client.post(
        "/api/auth/session",
        json={"user_id": "attacker", "role": "administrator"},
        headers={"Origin": customer_origin},
    )
    assert res_web_mint_admin.status_code == 403
    assert res_web_mint_admin.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    res_partner_admin = client.get(
        "/api/admin/reservations/support",
        headers={
            "Origin": partner_origin,
            "X-User-Id": "admin-001",
            "X-User-Role": "administrator",
        },
    )
    assert res_partner_admin.status_code == 403
    assert res_partner_admin.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    res_admin_customer = client.get(
        "/api/reservations",
        headers={
            "Origin": admin_origin,
            "X-User-Id": "cust-1",
            "X-User-Role": "customer",
        },
    )
    assert res_admin_customer.status_code == 403
    assert res_admin_customer.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"
