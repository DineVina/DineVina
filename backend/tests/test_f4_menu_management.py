from __future__ import annotations

from uuid import uuid4

from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import DishModel
from fastapi.testclient import TestClient

client = TestClient(app)

VENUE_ID = "v-hcmc-001"
OTHER_VENUE_ID = "v-hcmc-002"
UNAPPROVED_VENUE_ID = "v-unapproved-001"

PARTNER_HEADERS = {
    "X-User-Id": "partner-f4-test",
    "X-User-Role": "partner_staff",
    "X-Partner-Venues": VENUE_ID,
}
OTHER_PARTNER_HEADERS = {
    "X-User-Id": "partner-f4-other",
    "X-User-Role": "partner_staff",
    "X-Partner-Venues": OTHER_VENUE_ID,
}
UNAPPROVED_PARTNER_HEADERS = {
    "X-User-Id": "partner-f4-unapproved",
    "X-User-Role": "partner_staff",
    "X-Partner-Venues": UNAPPROVED_VENUE_ID,
}
CUSTOMER_HEADERS = {
    "X-User-Id": "customer-f4-test",
    "X-User-Role": "customer",
}
ADMIN_HEADERS = {
    "X-User-Id": "admin-f4-test",
    "X-User-Role": "administrator",
}


def _hard_delete_dish(dish_id: str) -> None:
    with SessionLocal() as db:
        row = db.get(DishModel, dish_id)
        if row is not None:
            db.delete(row)
            db.commit()


def test_partner_menu_requires_auth_and_strict_owner_rbac() -> None:
    ensure_db_seeded()
    base_url = f"/api/partner/venues/{VENUE_ID}/dishes"
    payload = {
        "category_name": "Khai vị",
        "name": "Món test quyền",
        "description": "Mô tả",
        "price_vnd": 50000,
    }

    assert client.get(base_url).status_code == 401
    assert client.post(base_url, json=payload).status_code == 401

    for bad_headers in (CUSTOMER_HEADERS, ADMIN_HEADERS):
        assert client.get(base_url, headers=bad_headers).status_code == 403
        assert client.post(base_url, headers=bad_headers, json=payload).status_code == 403

    res_foreign = client.get(base_url, headers=OTHER_PARTNER_HEADERS)
    assert res_foreign.status_code == 403
    assert res_foreign.json()["detail"]["code"] == "VENUE_ACCESS_DENIED"

    res_foreign_post = client.post(base_url, headers=OTHER_PARTNER_HEADERS, json=payload)
    assert res_foreign_post.status_code == 403

    res_missing_owned = client.get(
        "/api/partner/venues/v-hcmc-missing/dishes",
        headers={
            "X-User-Id": "partner-missing",
            "X-User-Role": "partner_staff",
            "X-Partner-Venues": "v-hcmc-missing",
        },
    )
    assert res_missing_owned.status_code == 404
    assert res_missing_owned.json()["detail"]["code"] == "VENUE_NOT_FOUND"


def test_partner_menu_validation_bounds_and_zero_price_allowed() -> None:
    ensure_db_seeded()
    base_url = f"/api/partner/venues/{VENUE_ID}/dishes"

    invalid_cases = [
        {"category_name": "Khai vị", "name": "   ", "price_vnd": 10000},
        {"category_name": "Khai vị", "name": "Món giá âm", "price_vnd": -1},
        {"category_name": "Khai vị", "name": "Món lẻ", "price_vnd": 12.5},
        {"category_name": "Khai vị", "name": "Món boolean", "price_vnd": True},
        {"category_name": "Danh mục không tồn tại", "name": "Món sai mục", "price_vnd": 50000},
        {"category_name": "   ", "name": "Món trống mục", "price_vnd": 50000},
        {
            "category_name": "Khai vị",
            "name": "Món XSS ảnh",
            "price_vnd": 50000,
            "image_url": "javascript:alert(1)",
        },
    ]
    for bad_payload in invalid_cases:
        res = client.post(base_url, headers=PARTNER_HEADERS, json=bad_payload)
        assert res.status_code == 422, f"Expected 422 for {bad_payload}, got {res.status_code}"

    res_zero = client.post(
        base_url,
        headers=PARTNER_HEADERS,
        json={
            "category_name": "tráng miệng",
            "name": "Trà đá miễn phí F4",
            "description": "Phục vụ kèm bữa ăn",
            "price_vnd": 0,
            "dietary_tags": ["Chay", "chay", "Thanh mát"],
            "is_signature": False,
            "is_available": True,
        },
    )
    assert res_zero.status_code == 201, res_zero.text
    created = res_zero.json()
    try:
        assert created["price_vnd"] == 0
        assert created["category_name"] == "Tráng miệng"
        assert created["dietary_tags"] == ["Chay", "Thanh mát"]
        assert created["revision"] == 1
    finally:
        _hard_delete_dish(created["id"])


def test_partner_menu_crud_direct_publish_revision_conflict_and_soft_delete() -> None:
    ensure_db_seeded()
    base_url = f"/api/partner/venues/{VENUE_ID}/dishes"
    unique_name = f"Gỏi Sen F4 {uuid4().hex[:6]}"

    create_res = client.post(
        base_url,
        headers=PARTNER_HEADERS,
        json={
            "category_name": "Khai vị",
            "name": unique_name,
            "description": "Ngó sen giòn thanh mát",
            "price_vnd": 145000,
            "dietary_tags": ["Ít dầu mỡ"],
            "is_signature": True,
            "is_available": True,
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    dish_id = created["id"]

    try:
        # Visible immediately in partner list and F3 public detail + search
        partner_list = client.get(base_url, headers=PARTNER_HEADERS)
        assert partner_list.status_code == 200
        assert any(d["id"] == dish_id for d in partner_list.json()["dishes"])

        detail_res = client.get(f"/api/venues/{VENUE_ID}")
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert any(d["id"] == dish_id and d["price_vnd"] == 145000 for d in detail["dishes"])
        assert unique_name in detail["signature_dishes_preview"]

        search_res = client.get("/api/venues", params={"q": unique_name})
        assert search_res.status_code == 200
        assert any(v["id"] == VENUE_ID for v in search_res.json()["items"])

        # Update price + category + mark unavailable
        update_res = client.put(
            f"{base_url}/{dish_id}",
            headers=PARTNER_HEADERS,
            json={
                "category_name": "Main Course",
                "name": unique_name,
                "description": "Đã cập nhật công thức",
                "price_vnd": 165000,
                "dietary_tags": ["Ít dầu mỡ", "Đặc sản"],
                "is_signature": True,
                "is_available": False,
                "expected_revision": 1,
            },
        )
        assert update_res.status_code == 200, update_res.text
        updated = update_res.json()
        assert updated["revision"] == 2
        assert updated["price_vnd"] == 165000
        assert updated["category_name"] == "Main Course"
        assert updated["is_available"] is False

        # Public detail reflects unavailable and drops from signature_dishes_preview
        detail_after_update = client.get(f"/api/venues/{VENUE_ID}").json()
        matched = [d for d in detail_after_update["dishes"] if d["id"] == dish_id]
        assert len(matched) == 1
        assert matched[0]["is_available"] is False
        assert matched[0]["price_vnd"] == 165000
        assert unique_name not in detail_after_update["signature_dishes_preview"]

        # Stale revision rejected with 409 without mutating DB
        stale_res = client.put(
            f"{base_url}/{dish_id}",
            headers=PARTNER_HEADERS,
            json={
                "category_name": "Khai vị",
                "name": unique_name,
                "description": "Ghi đè cũ",
                "price_vnd": 99000,
                "is_signature": False,
                "is_available": True,
                "expected_revision": 1,
            },
        )
        assert stale_res.status_code == 409
        assert stale_res.json()["detail"]["code"] == "REVISION_CONFLICT"
        assert stale_res.json()["detail"]["current_revision"] == 2

        # Soft delete with stale revision fails 409, with current revision succeeds
        stale_del = client.delete(
            f"{base_url}/{dish_id}",
            params={"expected_revision": 1},
            headers=PARTNER_HEADERS,
        )
        assert stale_del.status_code == 409

        del_res = client.delete(
            f"{base_url}/{dish_id}",
            params={"expected_revision": 2},
            headers=PARTNER_HEADERS,
        )
        assert del_res.status_code == 200
        assert del_res.json()["deleted_at"] is not None

        # Soft-deleted item hidden from partner active list, F3 detail, and F3 search
        partner_after_del = client.get(base_url, headers=PARTNER_HEADERS).json()
        assert not any(d["id"] == dish_id for d in partner_after_del["dishes"])

        detail_after_del = client.get(f"/api/venues/{VENUE_ID}").json()
        assert not any(d["id"] == dish_id for d in detail_after_del["dishes"])

        search_after_del = client.get("/api/venues", params={"q": unique_name}).json()
        assert search_after_del["total"] == 0

        # Audit row remains in DB with deleted_at set; repeat DELETE returns 404
        with SessionLocal() as db:
            persisted = db.get(DishModel, dish_id)
            assert persisted is not None
            assert persisted.deleted_at is not None
            assert persisted.revision == 3

        assert client.delete(f"{base_url}/{dish_id}", headers=PARTNER_HEADERS).status_code == 404
    finally:
        _hard_delete_dish(dish_id)


def test_unapproved_venue_menu_edits_stay_hidden_from_public_f3() -> None:
    ensure_db_seeded()
    base_url = f"/api/partner/venues/{UNAPPROVED_VENUE_ID}/dishes"
    secret_name = f"SecretDraftDish {uuid4().hex[:6]}"

    res = client.post(
        base_url,
        headers=UNAPPROVED_PARTNER_HEADERS,
        json={
            "category_name": "Món chính",
            "name": secret_name,
            "description": "Chưa duyệt",
            "price_vnd": 120000,
        },
    )
    assert res.status_code == 201, res.text
    dish_id = res.json()["id"]
    try:
        assert client.get(f"/api/venues/{UNAPPROVED_VENUE_ID}").status_code == 404
        search_res = client.get("/api/venues", params={"q": secret_name})
        assert search_res.status_code == 200
        assert search_res.json()["total"] == 0
    finally:
        _hard_delete_dish(dish_id)
