from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import VenueModel
from app.promotions_service import list_public_promotions
from auth_helpers import bearer_headers
from fastapi.testclient import TestClient

client = TestClient(app)
VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


@pytest.fixture(autouse=True)
def _seed_db() -> None:
    ensure_db_seeded()


def _bearer(user_id: str, role: str, venues: list[str] | None = None) -> dict[str, str]:
    return bearer_headers(user_id, role, venues or [])


def _partner_headers(user_id: str = "partner-f8", venues: list[str] | None = None) -> dict[str, str]:
    return _bearer(user_id, "partner_staff", venues or ["v-hcmc-001"])


def _admin_headers(user_id: str = "admin-f8") -> dict[str, str]:
    return _bearer(user_id, "administrator")


def _customer_headers(user_id: str = "cust-f8") -> dict[str, str]:
    return _bearer(user_id, "customer")


def _window_iso(start_offset_hours: int = -1, end_offset_hours: int = 48) -> tuple[str, str]:
    now_vn = datetime.now(VN_TZ).replace(microsecond=0)
    start_vn = now_vn + timedelta(hours=start_offset_hours)
    end_vn = now_vn + timedelta(hours=end_offset_hours)
    return start_vn.isoformat(), end_vn.isoformat()


def test_seeded_public_promotions_filter_out_pending_rejected_expired_upcoming_and_unapproved() -> None:
    res = client.get("/api/promotions?page_size=50")
    assert res.status_code == 200
    items = res.json()["items"]
    ids = {item["id"] for item in items}

    assert {"promo-f8-001", "promo-f8-002", "promo-f8-003"} <= ids
    assert "promo-f8-004" not in ids  # pending
    assert "promo-f8-005" not in ids  # rejected
    assert "promo-f8-006" not in ids  # expired
    assert "promo-f8-007" not in ids  # upcoming
    assert "promo-f8-008" not in ids  # unapproved venue

    for item in items:
        assert item["is_sample"] is True
        assert item["sample_label"]
        assert "decision_reason" not in item
        assert "reviewed_by" not in item

    venues_res = client.get("/api/venues?page_size=20")
    assert venues_res.status_code == 200
    v1 = next(v for v in venues_res.json()["items"] if v["id"] == "v-hcmc-001")
    assert [p["id"] for p in v1["active_promotions"]] == ["promo-f8-001"]

    detail_res = client.get("/api/venues/v-hcmc-001")
    assert detail_res.status_code == 200
    assert [p["id"] for p in detail_res.json()["active_promotions"]] == ["promo-f8-001"]


def test_partner_draft_submit_reject_revise_and_approve_lifecycle() -> None:
    p_headers = _partner_headers("partner-lifecycle", ["v-hcmc-001"])
    a_headers = _admin_headers("admin-lifecycle")
    starts_at, ends_at = _window_iso(-1, 72)

    create_res = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "kind": "promotion",
            "title": "Ưu đãi sinh nhật F8 giảm 25%",
            "description": "Áp dụng bàn đặt trước dịp sinh nhật.",
            "discount_type": "percent",
            "discount_value": 25,
            "conditions": "Nhóm từ 4 khách và xuất trình CCCD trong tháng sinh nhật.",
            "image_url": "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    promo_id = created["id"]
    assert created["lifecycle_status"] == "draft"
    assert created["latest_revision"]["revision_number"] == 1
    assert created["latest_revision"]["status"] == "draft"
    assert created["has_published_version"] is False

    # Draft is NOT in public or pending admin queue
    public_ids = {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}
    assert promo_id not in public_ids
    pending_ids = {p["id"] for p in client.get("/api/admin/promotions?status=pending", headers=a_headers).json()["items"]}
    assert promo_id not in pending_ids

    # Partner submits draft -> pending
    submit_res = client.post(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit",
        headers=p_headers,
        json={"expected_revision": 1},
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["lifecycle_status"] == "pending"
    assert submit_res.json()["latest_revision"]["status"] == "pending"

    pending_ids = {p["id"] for p in client.get("/api/admin/promotions?status=pending", headers=a_headers).json()["items"]}
    assert promo_id in pending_ids
    public_ids = {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}
    assert promo_id not in public_ids

    # Admin reject requires non-blank reason
    blank_reject = client.post(
        f"/api/admin/promotions/{promo_id}/reject",
        headers=a_headers,
        json={"revision_id": created["latest_revision"]["id"], "reason": "   "},
    )
    assert blank_reject.status_code == 422

    # Admin rejects with reason -> partner sees reason & history preserved
    reject_res = client.post(
        f"/api/admin/promotions/{promo_id}/reject",
        headers=a_headers,
        json={
            "revision_id": created["latest_revision"]["id"],
            "reason": "Cần ghi rõ có áp dụng cuối tuần hay không.",
        },
    )
    assert reject_res.status_code == 200
    rejected = reject_res.json()
    assert rejected["lifecycle_status"] == "rejected"
    assert rejected["latest_revision"]["decision_reason"] == "Cần ghi rõ có áp dụng cuối tuần hay không."

    # Partner revises -> creates draft revision 2 while preserving rejected revision 1
    edit_res = client.put(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}",
        headers=p_headers,
        json={
            "kind": "promotion",
            "title": "Ưu đãi sinh nhật F8 giảm 25% cả tuần",
            "description": "Áp dụng tất cả các ngày trong tuần cho bàn đặt trước.",
            "discount_type": "percent",
            "discount_value": 25,
            "conditions": "Nhóm từ 4 khách, đặt bàn trước ít nhất 3 tiếng.",
            "image_url": "",
            "starts_at": starts_at,
            "ends_at": ends_at,
            "expected_revision": 1,
        },
    )
    assert edit_res.status_code == 200
    edited = edit_res.json()
    assert edited["lifecycle_status"] == "draft"
    assert edited["latest_revision"]["revision_number"] == 2
    assert len(edited["revisions"]) == 2
    assert edited["revisions"][0]["status"] == "rejected"
    assert edited["revisions"][0]["decision_reason"] == "Cần ghi rõ có áp dụng cuối tuần hay không."

    # Submit revision 2 and Admin approves
    client.post(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit",
        headers=p_headers,
        json={"expected_revision": 2},
    )
    approve_res = client.post(
        f"/api/admin/promotions/{promo_id}/approve",
        headers=a_headers,
        json={"revision_id": edited["latest_revision"]["id"], "expected_revision": 2},
    )
    assert approve_res.status_code == 200
    approved = approve_res.json()
    assert approved["lifecycle_status"] == "approved"
    assert approved["is_public_active"] is True
    assert approved["published_revision"]["revision_number"] == 2

    public_items = client.get("/api/promotions?venue_id=v-hcmc-001&page_size=50").json()["items"]
    assert any(p["id"] == promo_id and p["title"] == "Ưu đãi sinh nhật F8 giảm 25% cả tuần" for p in public_items)


def test_editing_approved_promotion_keeps_prior_approved_revision_live_until_replacement_approved() -> None:
    p_headers = _partner_headers("partner-rev", ["v-hcmc-001"])
    a_headers = _admin_headers("admin-rev")
    starts_at, ends_at = _window_iso(-2, 96)

    created = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "kind": "promotion",
            "title": "Bản V1 Đang Hiển Thị",
            "description": "Mô tả V1",
            "discount_type": "amount_vnd",
            "discount_value": 100000,
            "conditions": "Hóa đơn từ 600.000đ",
            "image_url": "",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    ).json()
    promo_id = created["id"]
    client.post(f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit", headers=p_headers)
    client.post(f"/api/admin/promotions/{promo_id}/approve", headers=a_headers)

    # Edit approved promotion -> creates draft rev 2, V1 MUST remain public!
    rev2 = client.put(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}",
        headers=p_headers,
        json={
            "kind": "promotion",
            "title": "Bản V2 Chờ Duyệt",
            "description": "Mô tả V2",
            "discount_type": "amount_vnd",
            "discount_value": 200000,
            "conditions": "Hóa đơn từ 1.200.000đ",
            "image_url": "",
            "starts_at": starts_at,
            "ends_at": ends_at,
            "expected_revision": 1,
        },
    ).json()
    assert rev2["lifecycle_status"] == "draft"
    assert rev2["has_published_version"] is True
    assert rev2["is_public_active"] is True

    # Submit rev 2 -> pending; V1 MUST STILL remain public!
    client.post(f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit", headers=p_headers)
    public_match = next(
        p for p in client.get("/api/promotions?venue_id=v-hcmc-001&page_size=50").json()["items"]
        if p["id"] == promo_id
    )
    assert public_match["title"] == "Bản V1 Đang Hiển Thị"
    assert public_match["revision_number"] == 1

    # Stale approval targeting rev 1 -> 409 REVISION_CONFLICT
    stale_approve = client.post(
        f"/api/admin/promotions/{promo_id}/approve",
        headers=a_headers,
        json={"revision_id": created["latest_revision"]["id"]},
    )
    assert stale_approve.status_code == 409
    assert stale_approve.json()["detail"]["code"] == "REVISION_CONFLICT"

    # Approve rev 2 -> V2 replaces V1 publicly, V1 marked superseded
    approved_v2 = client.post(
        f"/api/admin/promotions/{promo_id}/approve",
        headers=a_headers,
        json={"revision_id": rev2["latest_revision"]["id"], "expected_revision": 2},
    )
    assert approved_v2.status_code == 200
    assert approved_v2.json()["revisions"][0]["status"] == "superseded"

    public_match_after = next(
        p for p in client.get("/api/promotions?venue_id=v-hcmc-001&page_size=50").json()["items"]
        if p["id"] == promo_id
    )
    assert public_match_after["title"] == "Bản V2 Chờ Duyệt"
    assert public_match_after["revision_number"] == 2

    # Second concurrent approve fails with 409 REVISION_CONFLICT
    second_approve = client.post(
        f"/api/admin/promotions/{promo_id}/approve",
        headers=a_headers,
        json={"revision_id": rev2["latest_revision"]["id"]},
    )
    assert second_approve.status_code == 409
    assert second_approve.json()["detail"]["code"] == "REVISION_CONFLICT"


def test_validity_window_start_inclusive_end_exclusive_in_vietnam_timezone() -> None:
    p_headers = _partner_headers("partner-tz", ["v-hcmc-001"])
    a_headers = _admin_headers("admin-tz")

    start_vn = datetime(2027, 3, 10, 9, 0, tzinfo=VN_TZ)
    end_vn = datetime(2027, 3, 12, 18, 0, tzinfo=VN_TZ)

    created = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "kind": "promotion",
            "title": "Flash Window VN",
            "description": "Kiểm tra biên hiệu lực",
            "discount_type": "percent",
            "discount_value": 15,
            "conditions": "Khung giờ chuẩn Asia/Ho_Chi_Minh",
            "image_url": "",
            "starts_at": start_vn.isoformat(),
            "ends_at": end_vn.isoformat(),
        },
    ).json()
    promo_id = created["id"]
    client.post(f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit", headers=p_headers)
    client.post(f"/api/admin/promotions/{promo_id}/approve", headers=a_headers)

    with SessionLocal() as db:
        before_start = (start_vn - timedelta(seconds=1)).astimezone(UTC)
        at_start = start_vn.astimezone(UTC)
        before_end = (end_vn - timedelta(seconds=1)).astimezone(UTC)
        at_end = end_vn.astimezone(UTC)

        assert promo_id not in {p.id for p in list_public_promotions(db, now_utc=before_start, page_size=50).items}
        assert promo_id in {p.id for p in list_public_promotions(db, now_utc=at_start, page_size=50).items}
        assert promo_id in {p.id for p in list_public_promotions(db, now_utc=before_end, page_size=50).items}
        assert promo_id not in {p.id for p in list_public_promotions(db, now_utc=at_end, page_size=50).items}


def test_validation_rejects_invalid_dates_discounts_blank_conditions_and_unsafe_urls() -> None:
    p_headers = _partner_headers("partner-val", ["v-hcmc-001"])
    starts_at, ends_at = _window_iso(1, 24)

    bad_payloads = [
        {
            "title": "   ",
            "discount_type": "percent",
            "discount_value": 10,
            "conditions": "OK",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
        {
            "title": "Same day",
            "discount_type": "percent",
            "discount_value": 10,
            "conditions": "OK",
            "starts_at": "2027-05-01",
            "ends_at": "2027-05-01",
        },
        {
            "title": "End before start",
            "discount_type": "percent",
            "discount_value": 10,
            "conditions": "OK",
            "starts_at": ends_at,
            "ends_at": starts_at,
        },
        {
            "title": "Invalid percent",
            "discount_type": "percent",
            "discount_value": 101,
            "conditions": "OK",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
        {
            "title": "Missing conditions",
            "discount_type": "amount_vnd",
            "discount_value": 50000,
            "conditions": "   ",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
        {
            "title": "Unsafe JS URL",
            "discount_type": "percent",
            "discount_value": 10,
            "conditions": "OK",
            "image_url": "javascript:alert(1)",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    ]
    for payload in bad_payloads:
        res = client.post("/api/partner/venues/v-hcmc-001/promotions", headers=p_headers, json=payload)
        assert res.status_code == 422, f"Expected 422 for {payload}, got {res.status_code}"


def test_suspend_withdraw_and_unapproved_venue_hide_promotions_from_public() -> None:
    p_headers = _partner_headers("partner-susp", ["v-hcmc-001", "v-unapproved-001"])
    a_headers = _admin_headers("admin-susp")
    starts_at, ends_at = _window_iso(-1, 24)

    # 1. Approved promotion on approved venue -> suspend hides it immediately
    created = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "title": "Sắp bị tạm ngưng",
            "discount_type": "percent",
            "discount_value": 15,
            "conditions": "Đặt bàn trước.",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    ).json()
    promo_id = created["id"]
    client.post(f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit", headers=p_headers)
    client.post(f"/api/admin/promotions/{promo_id}/approve", headers=a_headers)
    assert promo_id in {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}

    suspend_res = client.post(
        f"/api/admin/promotions/{promo_id}/suspend",
        headers=a_headers,
        json={"reason": "Vi phạm nội dung quảng cáo."},
    )
    assert suspend_res.status_code == 200
    assert suspend_res.json()["lifecycle_status"] == "suspended"
    assert suspend_res.json()["is_public_active"] is False
    assert promo_id not in {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}

    # 2. Partner withdraw also hides immediately
    created_w = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "title": "Sắp tự rút",
            "discount_type": "percent",
            "discount_value": 10,
            "conditions": "Đặt bàn trước.",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    ).json()
    w_id = created_w["id"]
    client.post(f"/api/partner/venues/v-hcmc-001/promotions/{w_id}/submit", headers=p_headers)
    client.post(f"/api/admin/promotions/{w_id}/approve", headers=a_headers)
    withdraw_res = client.post(
        f"/api/partner/venues/v-hcmc-001/promotions/{w_id}/withdraw",
        headers=p_headers,
        json={"reason": "Hết suất ưu đãi."},
    )
    assert withdraw_res.status_code == 200
    assert withdraw_res.json()["lifecycle_status"] == "withdrawn"
    assert w_id not in {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}

    # 3. Unapproved venue cannot expose even approved promotion
    unapproved_created = client.post(
        "/api/partner/venues/v-unapproved-001/promotions",
        headers=p_headers,
        json={
            "title": "Ưu đãi nhà hàng chưa duyệt",
            "discount_type": "percent",
            "discount_value": 30,
            "conditions": "Chờ duyệt quán.",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    ).json()
    u_id = unapproved_created["id"]
    client.post(f"/api/partner/venues/v-unapproved-001/promotions/{u_id}/submit", headers=p_headers)
    client.post(f"/api/admin/promotions/{u_id}/approve", headers=a_headers)
    assert u_id not in {p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]}

    # 4. If venue is suspended later, its promotions disappear publicly
    with SessionLocal() as db:
        v2 = db.get(VenueModel, "v-hcmc-002")
        assert v2 is not None
        original_status = v2.status
        v2.status = "suspended"
        db.commit()
    try:
        assert "promo-f8-002" not in {
            p["id"] for p in client.get("/api/promotions?page_size=50").json()["items"]
        }
    finally:
        with SessionLocal() as db:
            v2 = db.get(VenueModel, "v-hcmc-002")
            assert v2 is not None
            v2.status = original_status
            db.commit()


def test_f8_rbac_and_portal_origin_isolation() -> None:
    # Unauthenticated -> 401
    assert client.get("/api/partner/venues/v-hcmc-001/promotions").status_code == 401
    assert client.get("/api/admin/promotions").status_code == 401

    cust_headers = _customer_headers()
    partner_v1 = _partner_headers("partner-only-v1", ["v-hcmc-001"])
    admin_headers = _admin_headers()

    # Customer cannot call partner or admin endpoints -> 403 FORBIDDEN_ROLE
    assert client.get("/api/partner/venues/v-hcmc-001/promotions", headers=cust_headers).status_code == 403
    assert client.post("/api/partner/venues/v-hcmc-001/promotions", headers=cust_headers, json={}).status_code == 403
    assert client.get("/api/admin/promotions", headers=cust_headers).status_code == 403

    # Partner cannot access foreign venue -> 403 VENUE_ACCESS_DENIED
    foreign_res = client.get("/api/partner/venues/v-hcmc-002/promotions", headers=partner_v1)
    assert foreign_res.status_code == 403
    assert foreign_res.json()["detail"]["code"] == "VENUE_ACCESS_DENIED"

    # Partner cannot call admin moderation -> 403 FORBIDDEN_ROLE
    assert client.get("/api/admin/promotions", headers=partner_v1).status_code == 403
    assert client.post("/api/admin/promotions/promo-f8-004/approve", headers=partner_v1).status_code == 403

    # Admin cannot call partner promotion write endpoints -> 403 FORBIDDEN_ROLE
    assert client.get("/api/partner/venues/v-hcmc-001/promotions", headers=admin_headers).status_code == 403

    # Portal origin isolation
    web_to_partner = client.get(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers={**partner_v1, "Origin": "http://localhost:5173"},
    )
    assert web_to_partner.status_code == 403
    assert web_to_partner.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"

    partner_to_admin = client.get(
        "/api/admin/promotions",
        headers={**admin_headers, "Origin": "http://localhost:5174"},
    )
    assert partner_to_admin.status_code == 403
    assert partner_to_admin.json()["detail"]["code"] == "FORBIDDEN_PORTAL_ORIGIN"


def test_partner_cannot_withdraw_admin_suspended_promotion() -> None:
    p_headers = _partner_headers("partner-f8-susp", ["v-hcmc-001"])
    a_headers = _admin_headers("admin-f8-susp")
    starts_at, ends_at = _window_iso(-1, 72)

    create_res = client.post(
        "/api/partner/venues/v-hcmc-001/promotions",
        headers=p_headers,
        json={
            "title": "Ưu đãi bị tạm ngưng không được rút",
            "discount_type": "percent",
            "discount_value": 15,
            "conditions": "Áp dụng cho đặt bàn trực tuyến.",
            "starts_at": starts_at,
            "ends_at": ends_at,
        },
    )
    assert create_res.status_code == 201, create_res.text
    promo_id = create_res.json()["id"]

    submit_res = client.post(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/submit",
        headers=p_headers,
    )
    assert submit_res.status_code == 200, submit_res.text

    approve_res = client.post(
        f"/api/admin/promotions/{promo_id}/approve",
        headers=a_headers,
    )
    assert approve_res.status_code == 200, approve_res.text

    suspend_res = client.post(
        f"/api/admin/promotions/{promo_id}/suspend",
        headers=a_headers,
        json={"reason": "Quản trị viên tạm ngưng để kiểm tra."},
    )
    assert suspend_res.status_code == 200, suspend_res.text
    assert suspend_res.json()["lifecycle_status"] == "suspended"

    withdraw_res = client.post(
        f"/api/partner/venues/v-hcmc-001/promotions/{promo_id}/withdraw",
        headers=p_headers,
        json={"reason": "Đối tác cố gắng tự rút."},
    )
    assert withdraw_res.status_code == 409, withdraw_res.text
    assert withdraw_res.json()["detail"]["code"] == "INVALID_STATE_TRANSITION"

    detail_res = client.get(f"/api/admin/promotions/{promo_id}", headers=a_headers)
    assert detail_res.status_code == 200, detail_res.text
    assert detail_res.json()["lifecycle_status"] == "suspended"
