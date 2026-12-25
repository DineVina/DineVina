from uuid import uuid4

import pytest
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import VenueModel
from auth_helpers import bearer_headers
from fastapi.testclient import TestClient

client = TestClient(app)


@pytest.fixture(autouse=True)
def _seed_db() -> None:
    ensure_db_seeded()


def _bearer(user_id: str, role: str, venues: list[str] | None = None) -> dict[str, str]:
    return bearer_headers(user_id, role, venues or [])


def _full_venue_payload(name: str, **overrides) -> dict:
    payload = {
        "name": name,
        "tagline": "Ẩm thực tinh tế giữa trung tâm Sài Gòn",
        "description": "Không gian ấm cúng phục vụ món ăn truyền thống kết hợp hiện đại, có phòng riêng.",
        "address": "88 Pasteur, Phường Bến Nghé",
        "district": "Quận 1",
        "city": "TP. Hồ Chí Minh",
        "cuisine": "Món Việt",
        "min_budget_vnd": 180000,
        "max_budget_vnd": 420000,
        "max_capacity": 85,
        "opening_hours": "10:00 - 22:30",
        "contact_phone": "028 3822 9988",
        "cover_image": "https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=900&q=85",
        "amenities": ["Phòng riêng", "Bãi đỗ xe"],
    }
    payload.update(overrides)
    return payload


def _cleanup_venue(venue_id: str) -> None:
    with SessionLocal() as db:
        venue = db.get(VenueModel, venue_id)
        if venue is not None:
            db.delete(venue)
            db.commit()


def test_seeded_f2_onboarding_history_preserves_f3_counts() -> None:
    admin_headers = _bearer("admin-f2-seed", "administrator")
    res = client.get("/api/admin/venues", params={"page_size": 50}, headers=admin_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["pending_count"] >= 2
    assert data["returned_count"] >= 2
    assert data["approved_count"] >= 20

    returned_detail = client.get("/api/admin/venues/v-unapproved-002", headers=admin_headers)
    assert returned_detail.status_code == 200
    body = returned_detail.json()
    assert body["lifecycle_status"] == "returned"
    assert body["latest_revision"]["decision_reason"]
    assert len(body["audits"]) >= 3


def test_incomplete_draft_cannot_be_submitted_and_stays_hidden_from_f3() -> None:
    partner_headers = _bearer(f"partner-inc-{uuid4().hex[:6]}", "partner_staff")
    draft_name = f"Quán Nháp Thiếu Trường {uuid4().hex[:6]}"

    create_res = client.post(
        "/api/partner/venues",
        json={"name": draft_name, "district": "Quận 3"},
        headers=partner_headers,
    )
    assert create_res.status_code == 201
    created = create_res.json()
    venue_id = created["id"]

    try:
        assert created["lifecycle_status"] == "draft"
        assert created["is_public"] is False
        assert set(created["latest_revision"]["missing_required_fields"]) >= {
            "description",
            "address",
            "cuisine",
            "price_range",
            "max_capacity",
            "opening_hours",
            "contact_phone",
            "cover_image",
        }

        # Submitting incomplete profile must fail with 422 and keep status draft
        submit_res = client.post(
            f"/api/partner/venues/{venue_id}/submit",
            json={"expected_revision": 1},
            headers=partner_headers,
        )
        assert submit_res.status_code == 422
        assert submit_res.json()["detail"]["code"] == "INCOMPLETE_VENUE_PROFILE"
        assert "cover_image" in submit_res.json()["detail"]["missing_fields"]

        # Must not leak to F3 search or detail
        f3_search = client.get("/api/venues", params={"q": draft_name})
        assert f3_search.status_code == 200
        assert f3_search.json()["total"] == 0
        assert client.get(f"/api/venues/{venue_id}").status_code == 404
    finally:
        _cleanup_venue(venue_id)


def test_validation_rejects_unsafe_urls_and_invalid_price_bounds() -> None:
    partner_headers = _bearer(f"partner-val-{uuid4().hex[:6]}", "partner_staff")

    bad_url = client.post(
        "/api/partner/venues",
        json=_full_venue_payload("Quán URL Xấu", cover_image="javascript:alert(1)"),
        headers=partner_headers,
    )
    assert bad_url.status_code == 422

    bad_price = client.post(
        "/api/partner/venues",
        json=_full_venue_payload("Quán Giá Ngược", min_budget_vnd=500000, max_budget_vnd=200000),
        headers=partner_headers,
    )
    assert bad_price.status_code == 422

    bad_cap = client.post(
        "/api/partner/venues",
        json=_full_venue_payload("Quán Sức Chứa Âm", max_capacity=-10),
        headers=partner_headers,
    )
    assert bad_cap.status_code == 422


def test_budget_bounds_are_derived_from_price_range_when_unset() -> None:
    from app.schemas import parse_price_range

    assert parse_price_range("350.000đ - 480.000đ") == (350000, 480000)
    assert parse_price_range("299.000đ - 520.000đ/người") == (299000, 520000)
    assert parse_price_range("150,000 - 350,000 VND") == (150000, 350000)
    assert parse_price_range("200K – 400K") == (200000, 400000)
    assert parse_price_range("1,5tr - 2tr") == (1500000, 2000000)
    assert parse_price_range("Thực đơn theo yêu cầu") == (0, 0)
    assert parse_price_range("") == (0, 0)

    partner_headers = _bearer(f"partner-budget-{uuid4().hex[:6]}", "partner_staff")
    create_res = client.post(
        "/api/partner/venues",
        json=_full_venue_payload(
            "Quán Suy Giá Tạo Mới",
            price_range="350.000đ - 480.000đ",
            min_budget_vnd=0,
            max_budget_vnd=0,
        ),
        headers=partner_headers,
    )
    assert create_res.status_code == 201
    created = create_res.json()
    venue_id = created["id"]
    try:
        assert created["latest_revision"]["min_budget_vnd"] == 350000
        assert created["latest_revision"]["max_budget_vnd"] == 480000

        update_res = client.put(
            f"/api/partner/venues/{venue_id}",
            json=_full_venue_payload(
                "Quán Suy Giá Cập Nhật",
                price_range="200K – 400K",
                min_budget_vnd=0,
                max_budget_vnd=0,
                expected_revision=1,
            ),
            headers=partner_headers,
        )
        assert update_res.status_code == 200
        updated = update_res.json()
        assert updated["latest_revision"]["min_budget_vnd"] == 200000
        assert updated["latest_revision"]["max_budget_vnd"] == 400000
    finally:
        _cleanup_venue(venue_id)


def test_full_onboarding_return_resubmit_approve_and_f3_publication_lifecycle() -> None:
    suffix = uuid4().hex[:6]
    partner_id = f"partner-flow-{suffix}"
    partner_headers = _bearer(partner_id, "partner_staff")
    admin_headers = _bearer(f"admin-flow-{suffix}", "administrator")
    name_v1 = f"Bếp Phố F2 V1 {suffix}"
    name_v2 = f"Bếp Phố F2 V2 {suffix}"
    return_reason = f"Vui lòng bổ sung mô tả phòng VIP và cập nhật số hotline {suffix}."

    custom_price_label = "Thực đơn nhóm theo yêu cầu"

    # 1. Partner creates draft with all 10 fields
    create_res = client.post(
        "/api/partner/venues",
        json=_full_venue_payload(name_v1, price_range=custom_price_label),
        headers=partner_headers,
    )
    assert create_res.status_code == 201
    venue_id = create_res.json()["id"]

    try:
        assert create_res.json()["latest_revision"]["missing_required_fields"] == []

        # 2. Partner submits -> pending
        submit_res = client.post(
            f"/api/partner/venues/{venue_id}/submit",
            json={"expected_revision": 1},
            headers=partner_headers,
        )
        assert submit_res.status_code == 200
        assert submit_res.json()["lifecycle_status"] == "pending"

        # Pending venue stays hidden from F3
        assert client.get(f"/api/venues/{venue_id}").status_code == 404
        assert client.get("/api/venues", params={"q": name_v1}).json()["total"] == 0

        # 3. Admin sees it in queue; blank return reason rejected with 422
        queue_res = client.get(
            "/api/admin/venues",
            params={"status": "pending", "q": name_v1},
            headers=admin_headers,
        )
        assert queue_res.status_code == 200
        assert any(v["id"] == venue_id for v in queue_res.json()["items"])

        blank_return = client.post(
            f"/api/admin/venues/{venue_id}/return",
            json={"reason": "   "},
            headers=admin_headers,
        )
        assert blank_return.status_code == 422

        # 4. Admin returns with mandatory reason -> returned
        return_res = client.post(
            f"/api/admin/venues/{venue_id}/return",
            json={"expected_revision": 1, "reason": return_reason},
            headers=admin_headers,
        )
        assert return_res.status_code == 200
        returned_body = return_res.json()
        assert returned_body["lifecycle_status"] == "returned"
        assert returned_body["latest_revision"]["decision_reason"] == return_reason

        # Returned venue stays hidden from F3
        assert client.get(f"/api/venues/{venue_id}").status_code == 404

        # 5. Partner sees return reason, edits -> rev #2 draft, resubmits -> pending
        partner_detail = client.get(f"/api/partner/venues/{venue_id}", headers=partner_headers)
        assert partner_detail.status_code == 200
        assert partner_detail.json()["latest_revision"]["decision_reason"] == return_reason

        edit_res = client.put(
            f"/api/partner/venues/{venue_id}",
            json=_full_venue_payload(
                name_v2,
                description="Đã bổ sung phòng VIP 20 khách và cập nhật hotline chính thức.",
                min_budget_vnd=200000,
                max_budget_vnd=450000,
                price_range=custom_price_label,
                expected_revision=1,
            ),
            headers=partner_headers,
        )
        assert edit_res.status_code == 200
        assert edit_res.json()["lifecycle_status"] == "draft"
        assert edit_res.json()["latest_revision"]["revision_number"] == 2
        assert edit_res.json()["latest_revision"]["price_range"] == custom_price_label

        resubmit_res = client.post(
            f"/api/partner/venues/{venue_id}/submit",
            json={"expected_revision": 2},
            headers=partner_headers,
        )
        assert resubmit_res.status_code == 200
        assert resubmit_res.json()["lifecycle_status"] == "pending"

        # 6. Stale revision conflict check (try moderating rev 1 when rev 2 is pending)
        stale_approve = client.post(
            f"/api/admin/venues/{venue_id}/approve",
            json={"expected_revision": 1},
            headers=admin_headers,
        )
        assert stale_approve.status_code == 409
        assert stale_approve.json()["detail"]["code"] == "REVISION_CONFLICT"

        # 7. Admin approves rev #2 -> public in F3!
        approve_res = client.post(
            f"/api/admin/venues/{venue_id}/approve",
            json={
                "revision_id": resubmit_res.json()["latest_revision"]["id"],
                "expected_revision": 2,
                "note": "Hồ sơ hợp lệ.",
            },
            headers=admin_headers,
        )
        assert approve_res.status_code == 200
        approved_body = approve_res.json()
        assert approved_body["lifecycle_status"] == "approved"
        assert approved_body["is_public"] is True
        actions = [a["action"] for a in approved_body["audits"]]
        assert actions == [
            "created_draft",
            "submitted",
            "returned",
            "created_draft",
            "submitted",
            "approved",
        ]

        # 8. Customer finds approved venue in F3 search and detail
        f3_search = client.get("/api/venues", params={"q": name_v2})
        assert f3_search.status_code == 200
        assert any(v["id"] == venue_id for v in f3_search.json()["items"])

        f3_detail = client.get(f"/api/venues/{venue_id}")
        assert f3_detail.status_code == 200
        assert f3_detail.json()["name"] == name_v2
        assert f3_detail.json()["status"] == "approved"
        assert f3_detail.json()["contact_phone"] == "028 3822 9988"

        # 9. Editing an already-approved venue preserves live F3 snapshot until replacement is approved
        name_v3 = f"Bếp Phố F2 V3 {suffix}"
        edit_live = client.put(
            f"/api/partner/venues/{venue_id}",
            json=_full_venue_payload(name_v3, expected_revision=2),
            headers=partner_headers,
        )
        assert edit_live.status_code == 200
        assert edit_live.json()["has_published_version"] is True
        assert edit_live.json()["published_revision"]["name"] == name_v2
        assert edit_live.json()["latest_revision"]["name"] == name_v3
        assert client.post(
            f"/api/partner/venues/{venue_id}/submit",
            json={"expected_revision": 3},
            headers=partner_headers,
        ).status_code == 200

        # F3 still shows V2, not V3
        assert client.get(f"/api/venues/{venue_id}").json()["name"] == name_v2
        assert client.get("/api/venues", params={"q": name_v3}).json()["total"] == 0

        # Admin approves V3 -> F3 switches atomically to V3
        assert (
            client.post(
                f"/api/admin/venues/{venue_id}/approve",
                json={"expected_revision": 3},
                headers=admin_headers,
            ).status_code
            == 200
        )
        assert client.get(f"/api/venues/{venue_id}").json()["name"] == name_v3

        # 10. Admin suspends venue -> immediately hidden from F3
        suspend_res = client.post(
            f"/api/admin/venues/{venue_id}/suspend",
            json={"reason": "Tạm ngưng kiểm tra định kỳ."},
            headers=admin_headers,
        )
        assert suspend_res.status_code == 200
        assert suspend_res.json()["is_public"] is False
        assert client.get(f"/api/venues/{venue_id}").status_code == 404
        assert client.get("/api/venues", params={"q": name_v3}).json()["total"] == 0
    finally:
        _cleanup_venue(venue_id)


def test_f2_rbac_ownership_and_portal_origin_isolation() -> None:
    suffix = uuid4().hex[:6]
    partner_a = _bearer(f"partner-a-{suffix}", "partner_staff")
    partner_b = _bearer(f"partner-b-{suffix}", "partner_staff", ["v-hcmc-002"])
    customer = _bearer(f"cust-{suffix}", "customer")
    admin = _bearer(f"admin-{suffix}", "administrator")

    create_res = client.post(
        "/api/partner/venues",
        json=_full_venue_payload(f"Quán Partner A {suffix}"),
        headers=partner_a,
    )
    assert create_res.status_code == 201
    venue_id = create_res.json()["id"]

    try:
        # Unauthenticated -> 401
        assert client.get("/api/partner/venues").status_code == 401
        assert client.get("/api/admin/venues").status_code == 401
        assert client.post(f"/api/admin/venues/{venue_id}/approve").status_code == 401

        # Customer -> 403 FORBIDDEN_ROLE on partner & admin F2 endpoints
        for method, path, body in (
            ("GET", "/api/partner/venues", None),
            ("POST", "/api/partner/venues", _full_venue_payload("X")),
            ("GET", f"/api/partner/venues/{venue_id}", None),
            ("PUT", f"/api/partner/venues/{venue_id}", _full_venue_payload("X")),
            ("POST", f"/api/partner/venues/{venue_id}/submit", {}),
            ("GET", "/api/admin/venues", None),
            ("POST", f"/api/admin/venues/{venue_id}/approve", {}),
            ("POST", f"/api/admin/venues/{venue_id}/return", {"reason": "no"}),
        ):
            r = client.request(method, path, json=body, headers=customer)
            assert r.status_code == 403
            assert r.json()["detail"]["code"] == "FORBIDDEN_ROLE"

        # Foreign Partner B -> 403 VENUE_ACCESS_DENIED on Partner A's venue
        for method, path, body in (
            ("GET", f"/api/partner/venues/{venue_id}", None),
            ("PUT", f"/api/partner/venues/{venue_id}", _full_venue_payload("Hijack")),
            ("POST", f"/api/partner/venues/{venue_id}/submit", {}),
        ):
            r = client.request(method, path, json=body, headers=partner_b)
            assert r.status_code == 403
            assert r.json()["detail"]["code"] == "VENUE_ACCESS_DENIED"

        # Partner calling Admin endpoints -> 403 FORBIDDEN_ROLE
        for method, path, body in (
            ("GET", "/api/admin/venues", None),
            ("GET", f"/api/admin/venues/{venue_id}", None),
            ("POST", f"/api/admin/venues/{venue_id}/approve", {}),
            ("POST", f"/api/admin/venues/{venue_id}/return", {"reason": "no"}),
            ("POST", f"/api/admin/venues/{venue_id}/suspend", {"reason": "no"}),
        ):
            r = client.request(method, path, json=body, headers=partner_a)
            assert r.status_code == 403
            assert r.json()["detail"]["code"] == "FORBIDDEN_ROLE"

        # Admin calling Partner create/edit/submit endpoints -> 403 FORBIDDEN_ROLE
        for method, path, body in (
            ("GET", "/api/partner/venues", None),
            ("POST", "/api/partner/venues", _full_venue_payload("Admin")),
            ("PUT", f"/api/partner/venues/{venue_id}", _full_venue_payload("Admin")),
            ("POST", f"/api/partner/venues/{venue_id}/submit", {}),
        ):
            r = client.request(method, path, json=body, headers=admin)
            assert r.status_code == 403
            assert r.json()["detail"]["code"] == "FORBIDDEN_ROLE"

        # Cross-portal origin isolation -> 403 FORBIDDEN_PORTAL_ORIGIN
        cross_partner = client.get(
            "/api/partner/venues",
            headers={**partner_a, "Origin": "http://localhost:5173"},
        )
        assert cross_partner.status_code == 403
        assert cross_partner.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

        cross_admin = client.get(
            "/api/admin/venues",
            headers={**admin, "Origin": "http://localhost:5174"},
        )
        assert cross_admin.status_code == 403
        assert cross_admin.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"
    finally:
        _cleanup_venue(venue_id)


def test_new_owner_scope_is_refreshed_without_reissuing_session() -> None:
    owner = f"owner-f2-{uuid4().hex[:8]}"
    owner_headers = _bearer(owner, "partner_staff")
    stranger_headers = _bearer(f"other-{uuid4().hex[:8]}", "partner_staff")
    created = client.post("/api/partner/venues", json=_full_venue_payload(f"Owner {uuid4().hex[:6]}"), headers=owner_headers)
    assert created.status_code == 201, created.text
    venue_id = created.json()["id"]
    try:
        session = client.get("/api/auth/session", headers=owner_headers)
        assert venue_id in session.json()["owned_venue_ids"]
        for path in (f"/api/partner/venues/{venue_id}/dishes", f"/api/partner/venues/{venue_id}/dashboard", f"/api/partner/venues/{venue_id}/availability-settings", f"/api/partner/venues/{venue_id}/promotions"):
            assert client.get(path, headers=owner_headers).status_code == 200, path
            assert client.get(path, headers=stranger_headers).status_code == 403, path
        response = client.get("/api/partner/reservations", headers=owner_headers, params={"venue_id": venue_id})
        assert response.status_code == 200, response.text
    finally:
        _cleanup_venue(venue_id)


def test_suspended_venue_blocks_approve_and_return_on_pending_revision() -> None:
    suffix = uuid4().hex[:8]
    partner = _bearer(f"partner-susp-{suffix}", "partner_staff")
    admin = _bearer(f"admin-susp-{suffix}", "administrator")

    create_res = client.post(
        "/api/partner/venues",
        json=_full_venue_payload(f"Quán Suspended Guard {suffix}"),
        headers=partner,
    )
    assert create_res.status_code == 201, create_res.text
    venue_id = create_res.json()["id"]

    try:
        submit_res = client.post(f"/api/partner/venues/{venue_id}/submit", headers=partner)
        assert submit_res.status_code == 200, submit_res.text
        pending_rev = submit_res.json()["latest_revision"]
        assert pending_rev["status"] == "pending"

        suspend_res = client.post(
            f"/api/admin/venues/{venue_id}/suspend",
            json={"reason": "Tạm ngưng do vi phạm chính sách."},
            headers=admin,
        )
        assert suspend_res.status_code == 200, suspend_res.text
        suspended = suspend_res.json()
        assert suspended["published_status"] == "suspended"
        assert suspended["lifecycle_status"] == "suspended"
        assert suspended["is_public"] is False
        assert suspended["latest_revision"]["status"] == "superseded"

        approve_res = client.post(
            f"/api/admin/venues/{venue_id}/approve",
            json={
                "revision_id": pending_rev["id"],
                "expected_revision": pending_rev["revision_number"],
            },
            headers=admin,
        )
        assert approve_res.status_code == 409, approve_res.text
        assert approve_res.json()["detail"]["code"] == "REVISION_CONFLICT"

        return_res = client.post(
            f"/api/admin/venues/{venue_id}/return",
            json={
                "reason": "Không được phép trả lại sau khi đã tạm ngưng.",
                "revision_id": pending_rev["id"],
                "expected_revision": pending_rev["revision_number"],
            },
            headers=admin,
        )
        assert return_res.status_code == 409, return_res.text
        assert return_res.json()["detail"]["code"] == "REVISION_CONFLICT"

        detail_res = client.get(f"/api/admin/venues/{venue_id}", headers=admin)
        assert detail_res.status_code == 200, detail_res.text
        detail = detail_res.json()
        assert detail["published_status"] == "suspended"
        assert detail["lifecycle_status"] == "suspended"
        assert detail["is_public"] is False
    finally:
        _cleanup_venue(venue_id)
