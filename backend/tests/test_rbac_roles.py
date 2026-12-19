import pytest
from app.auth import issue_session_token
from app.main import app, ensure_db_seeded
from fastapi.testclient import TestClient

client = TestClient(app)


@pytest.fixture(autouse=True)
def _seed_db() -> None:
    ensure_db_seeded()


def _bearer(user_id: str, role: str, venues: list[str] | None = None) -> dict[str, str]:
    token, _ = issue_session_token(user_id, role, venues or [])
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("GET", "/api/auth/session", None),
        ("GET", "/api/reservations", None),
        ("POST", "/api/reservations", {"venue_id": "v-hcmc-001"}),
        ("GET", "/api/reservations/res-demo-001", None),
        ("POST", "/api/reservations/res-demo-001/cancel", {"reason": "test"}),
        ("GET", "/api/partner/reservations", None),
        ("POST", "/api/partner/reservations/res-demo-001/confirm", None),
        ("POST", "/api/partner/reservations/res-demo-001/decline", {"reason": "full"}),
        ("POST", "/api/partner/reservations/res-demo-001/cancel", {"reason": "closed"}),
        ("POST", "/api/partner/reservations/res-demo-001/check-in", None),
        ("POST", "/api/partner/reservations/res-demo-001/no-show", {"reason": "late"}),
        ("GET", "/api/partner/venues/v-hcmc-001/availability-settings", None),
        ("PUT", "/api/partner/venues/v-hcmc-001/availability-settings", {}),
        ("GET", "/api/partner/venues/v-hcmc-001/blocked-slots", None),
        ("POST", "/api/partner/venues/v-hcmc-001/blocked-slots", {}),
        ("DELETE", "/api/partner/venues/v-hcmc-001/blocked-slots/f7-block-001", None),
        ("GET", "/api/partner/venues/v-hcmc-001/dashboard", None),
        ("GET", "/api/admin/reservations/support", None),
        ("GET", "/api/admin/reservations/res-demo-001", None),
    ],
)
def test_unauthenticated_requests_rejected_with_401(
    method: str, path: str, payload: dict | None
) -> None:
    res = client.request(method, path, json=payload)
    assert res.status_code == 401
    assert res.json()["detail"]["code"] == "AUTH_REQUIRED"


def test_invalid_role_header_rejected_with_403() -> None:
    res = client.get(
        "/api/reservations",
        headers={"X-User-Id": "user-1", "X-User-Role": "super_hacker"},
    )
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "INVALID_ROLE"


def test_customer_rbac_matrix_and_ownership() -> None:
    cust_headers = _bearer("cust-demo-01", "customer")

    # Public & own customer endpoints allowed
    assert client.get("/api/venues").status_code == 200
    assert (
        client.get(
            "/api/venues/v-hcmc-001/availability?date=2027-06-15&party_size=2"
        ).status_code
        == 200
    )
    assert client.get("/api/reservations", headers=cust_headers).status_code == 200
    assert (
        client.get("/api/reservations/res-demo-001", headers=cust_headers).status_code
        == 200
    )

    # Other customer's reservation is forbidden (IDOR protection)
    other_res = client.get("/api/reservations/res-demo-003", headers=cust_headers)
    assert other_res.status_code == 403

    # Partner & Admin endpoints must all return 403 FORBIDDEN_ROLE
    forbidden_endpoints = [
        ("GET", "/api/partner/reservations", None),
        ("POST", "/api/partner/reservations/res-demo-001/confirm", None),
        ("POST", "/api/partner/reservations/res-demo-001/decline", {"reason": "no"}),
        ("POST", "/api/partner/reservations/res-demo-001/cancel", {"reason": "no"}),
        ("POST", "/api/partner/reservations/res-demo-001/check-in", None),
        ("POST", "/api/partner/reservations/res-demo-001/no-show", {"reason": "no"}),
        ("GET", "/api/partner/venues/v-hcmc-001/availability-settings", None),
        ("GET", "/api/partner/venues/v-hcmc-001/blocked-slots", None),
        ("GET", "/api/partner/venues/v-hcmc-001/dashboard", None),
        ("GET", "/api/admin/reservations/support", None),
        ("GET", "/api/admin/reservations/res-demo-001", None),
    ]
    for method, path, payload in forbidden_endpoints:
        res = client.request(method, path, json=payload, headers=cust_headers)
        assert res.status_code == 403, f"{method} {path} returned {res.status_code}"
        assert res.json()["detail"]["code"] == "FORBIDDEN_ROLE"


def test_partner_rbac_matrix_and_venue_scope() -> None:
    partner_v1 = _bearer("partner-v1", "partner_staff", ["v-hcmc-001"])

    # Allowed on owned venue v-hcmc-001
    assert (
        client.get(
            "/api/partner/reservations?venue_id=v-hcmc-001", headers=partner_v1
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/api/partner/venues/v-hcmc-001/availability-settings", headers=partner_v1
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/api/partner/venues/v-hcmc-001/dashboard", headers=partner_v1
        ).status_code
        == 200
    )

    # Foreign venue v-hcmc-002 blocked on F5 & F7
    foreign_f5_list = client.get(
        "/api/partner/reservations?venue_id=v-hcmc-002", headers=partner_v1
    )
    assert foreign_f5_list.status_code == 403
    assert foreign_f5_list.json()["detail"]["code"] == "FORBIDDEN_VENUE"

    foreign_f5_mutate = client.post(
        "/api/partner/reservations/res-demo-002/confirm", headers=partner_v1
    )
    assert foreign_f5_mutate.status_code == 403
    assert foreign_f5_mutate.json()["detail"]["code"] == "FORBIDDEN_VENUE"

    for path in (
        "/api/partner/venues/v-hcmc-002/availability-settings",
        "/api/partner/venues/v-hcmc-002/blocked-slots",
        "/api/partner/venues/v-hcmc-002/dashboard",
    ):
        res = client.get(path, headers=partner_v1)
        assert res.status_code == 403
        assert res.json()["detail"]["code"] == "VENUE_ACCESS_DENIED"

    # Customer & Admin endpoints denied for partner_staff
    for method, path, payload in (
        ("GET", "/api/reservations", None),
        ("POST", "/api/reservations", {"venue_id": "v-hcmc-001"}),
        ("GET", "/api/reservations/res-demo-001", None),
        ("POST", "/api/reservations/res-demo-001/cancel", {"reason": "test"}),
        ("GET", "/api/admin/reservations/support", None),
        ("GET", "/api/admin/reservations/res-demo-001", None),
    ):
        res = client.request(method, path, json=payload, headers=partner_v1)
        assert res.status_code == 403
        assert res.json()["detail"]["code"] == "FORBIDDEN_ROLE"


def test_administrator_rbac_matrix() -> None:
    admin_headers = _bearer("admin-001", "administrator")

    # Allowed: admin audit + cross-venue F7 inspection
    assert (
        client.get("/api/admin/reservations/support", headers=admin_headers).status_code
        == 200
    )
    assert (
        client.get(
            "/api/admin/reservations/res-demo-001", headers=admin_headers
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/api/partner/venues/v-hcmc-002/dashboard", headers=admin_headers
        ).status_code
        == 200
    )

    # Denied: partner-only F5 mutations and customer-only booking endpoints
    for method, path, payload in (
        ("GET", "/api/reservations", None),
        ("POST", "/api/reservations", {"venue_id": "v-hcmc-001"}),
        ("POST", "/api/partner/reservations/res-demo-001/confirm", None),
        ("POST", "/api/partner/reservations/res-demo-001/decline", {"reason": "no"}),
        ("POST", "/api/partner/reservations/res-demo-001/cancel", {"reason": "no"}),
        ("POST", "/api/partner/reservations/res-demo-001/check-in", None),
        ("POST", "/api/partner/reservations/res-demo-001/no-show", {"reason": "no"}),
        (
            "PUT",
            "/api/partner/venues/v-hcmc-001/availability-settings",
            {"default_slot_capacity": 20, "operating_hours": []},
        ),
        (
            "POST",
            "/api/partner/venues/v-hcmc-001/blocked-slots",
            {
                "blocked_date": "2027-01-05",
                "start_time": "18:00",
                "end_time": "19:00",
                "reason": "test",
            },
        ),
        ("DELETE", "/api/partner/venues/v-hcmc-001/blocked-slots/f7-block-001", None),
    ):
        res = client.request(method, path, json=payload, headers=admin_headers)
        assert res.status_code == 403
        assert res.json()["detail"]["code"] == "FORBIDDEN_ROLE"


def test_bearer_role_mismatch_with_portal_origin_rejected_and_demo_login_toggle(
    monkeypatch,
) -> None:
    partner_token = _bearer("partner-001", "partner_staff", ["v-hcmc-001"])
    res = client.get(
        "/api/auth/session",
        headers={
            **partner_token,
            "Origin": "https://dinevina-demo.duckdns.org",
        },
    )
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    monkeypatch.setenv("AUTH_ALLOW_DEMO_LOGIN", "false")
    disabled = client.post(
        "/api/auth/session",
        json={"user_id": "cust-1", "role": "customer"},
    )
    assert disabled.status_code == 403
    assert disabled.json()["detail"]["code"] == "DEMO_LOGIN_DISABLED"
