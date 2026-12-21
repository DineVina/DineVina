from datetime import timedelta

from app.auth import SESSION_COOKIE_NAME, issue_session_token
from app.main import app, ensure_db_seeded
from auth_helpers import bearer_headers, ensure_test_user
from fastapi.testclient import TestClient

client = TestClient(app)


def test_cors_allows_configured_portal_origins_and_rejects_unknown_origin() -> None:
    for origin in (
        "https://dinevina.duckdns.org",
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
        "/api/auth/login",
        json={
            "identifier": "partner@dinevina.vn",
            "password": "Demo12345",
        },
        headers={"Origin": "https://dinevina-partner.duckdns.org"},
    )
    assert login.status_code == 200, login.text
    body = login.json()
    assert body["user_id"] == "seed-partner-001"
    assert body["role"] == "partner_staff"
    assert "v-hcmc-001" in body["owned_venue_ids"]
    assert body["access_token"]
    assert SESSION_COOKIE_NAME in login.cookies

    me_bearer = client.get(
        "/api/auth/session",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me_bearer.status_code == 200
    assert me_bearer.json()["user_id"] == "seed-partner-001"

    partner_api = client.get(
        "/api/partner/venues/v-hcmc-001/availability-settings",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert partner_api.status_code == 200

    logout = client.delete("/api/auth/session")
    assert logout.status_code == 200


def test_tampered_or_expired_token_returns_401() -> None:
    ensure_db_seeded()
    ensure_test_user("cust-1", "customer")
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


def test_raw_demo_headers_always_rejected_and_demo_session_post_removed() -> None:
    ensure_db_seeded()
    res_headers = client.get(
        "/api/reservations",
        headers={"X-User-Id": "spoofed", "X-User-Role": "customer"},
    )
    assert res_headers.status_code == 401
    assert res_headers.json()["detail"]["code"] == "AUTH_REQUIRED"

    res_post_demo = client.post(
        "/api/auth/session",
        json={"user_id": "attacker", "role": "administrator"},
    )
    assert res_post_demo.status_code == 405

    cust_headers = bearer_headers("real-cust-1", "customer")
    res_bearer = client.get("/api/reservations", headers=cust_headers)
    assert res_bearer.status_code == 200


def test_portal_origin_isolation_enforced() -> None:
    ensure_db_seeded()
    customer_origin = "https://dinevina.duckdns.org"
    partner_origin = "https://dinevina-partner.duckdns.org"
    admin_origin = "https://dinevina-admin.duckdns.org"

    partner_hdr = bearer_headers("partner-origin-01", "partner_staff", ["v-hcmc-001"])
    admin_hdr = bearer_headers("admin-origin-01", "administrator")
    cust_hdr = bearer_headers("cust-origin-01", "customer")

    res_web_partner = client.get(
        "/api/partner/reservations",
        headers={"Origin": customer_origin, **partner_hdr},
    )
    assert res_web_partner.status_code == 403
    assert res_web_partner.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"
    assert res_web_partner.headers.get("access-control-allow-origin") == customer_origin

    res_web_login_admin = client.post(
        "/api/auth/login",
        json={"identifier": "admin@dinevina.vn", "password": "Demo12345"},
        headers={"Origin": customer_origin},
    )
    assert res_web_login_admin.status_code == 403
    assert res_web_login_admin.json()["detail"]["code"] == "WRONG_PORTAL"

    res_partner_admin = client.get(
        "/api/admin/reservations/support",
        headers={"Origin": partner_origin, **admin_hdr},
    )
    assert res_partner_admin.status_code == 403
    assert res_partner_admin.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    res_admin_customer = client.get(
        "/api/reservations",
        headers={"Origin": admin_origin, **cust_hdr},
    )
    assert res_admin_customer.status_code == 403
    assert res_admin_customer.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    for path in (
        "/api/partner/reservations",
        "/api/partner/venues",
        "/api/partner/venues/v-hcmc-001/dashboard",
        "/api/partner/venues/v-hcmc-001/availability-settings",
        "/api/partner/venues/v-hcmc-001/blocked-slots",
    ):
        for hdr in (admin_hdr, partner_hdr):
            res_admin_partner = client.get(
                path,
                headers={"Origin": admin_origin, **hdr},
            )
            assert res_admin_partner.status_code == 403, f"{path}: {res_admin_partner.status_code}"
            assert res_admin_partner.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"
            assert res_admin_partner.headers.get("access-control-allow-origin") == admin_origin

    res_partner_login_admin = client.post(
        "/api/auth/login",
        json={"identifier": "admin@dinevina.vn", "password": "Demo12345"},
        headers={"Origin": partner_origin},
    )
    assert res_partner_login_admin.status_code == 403
    assert res_partner_login_admin.json()["detail"]["code"] == "WRONG_PORTAL"

    res_admin_login_partner = client.post(
        "/api/auth/login",
        json={"identifier": "partner@dinevina.vn", "password": "Demo12345"},
        headers={"Origin": admin_origin},
    )
    assert res_admin_login_partner.status_code == 401
    assert res_admin_login_partner.json()["detail"]["code"] == "INVALID_CREDENTIALS"
