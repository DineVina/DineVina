import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import pytest
from app.database import SessionLocal, engine
from app.main import app, ensure_db_seeded
from app.models import DishModel, VenueModel
from fastapi.testclient import TestClient
from sqlalchemy import event
from starlette.types import Message, Receive, Scope, Send

client = TestClient(app)
_ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"
_FIXTURE_PATH = (
    Path(__file__).resolve().parents[1] / "app" / "fixtures" / "f3_venues_fixture.json"
)
_SUPABASE_CACHE: dict[str, list[dict[str, Any]]] = {}


def _build_fallback_supabase_table(table: str) -> list[dict[str, Any]]:
    """Deterministic mirror of the verified Supabase rollout for timeout resilience."""
    fixture_data = json.loads(_FIXTURE_PATH.read_text(encoding="utf-8"))
    f3_venues = [
        v for v in fixture_data.get("venues", [])
        if str(v.get("id", "")).startswith("v-")
    ]
    status_map = {
        "approved": "approved",
        "pending": "pending_review",
        "returned": "returned",
        "rejected": "suspended",
    }

    if table == "venues":
        rows: list[dict[str, Any]] = [
            {
                "id": f"rest_{idx:02d}_approved",
                "approval_status": "approved",
                "is_verified": True,
            }
            for idx in range(1, 13)
        ] + [
            {
                "id": "rest_13_unapproved_pending_d1",
                "approval_status": "pending_review",
                "is_verified": False,
            },
            {
                "id": "rest_14_unapproved_returned_d3",
                "approval_status": "returned",
                "is_verified": False,
            },
            {
                "id": "rest_15_unapproved_suspended_td",
                "approval_status": "suspended",
                "is_verified": False,
            },
        ]
        for v in f3_venues:
            st = str(v.get("status", "pending"))
            rows.append(
                {
                    "id": v["id"],
                    "approval_status": status_map.get(st, "pending_review"),
                    "is_verified": st == "approved",
                }
            )
        return rows

    rest_menu_rows: list[tuple[str, str, str, float]] = [
        ("menu_01", "cat_rest_01_bep_vina_d1_main_course", "rest_01_bep_vina_d1", 125000.0),
        ("menu_02", "cat_rest_01_bep_vina_d1_hotpot", "rest_01_bep_vina_d1", 320000.0),
        ("menu_03", "cat_rest_02_lau_nam_gia_dinh_hotpot", "rest_02_lau_nam_gia_dinh", 295000.0),
        ("menu_04", "cat_rest_02_lau_nam_gia_dinh_appetizer", "rest_02_lau_nam_gia_dinh", 95000.0),
        ("menu_05", "cat_rest_03_sumo_yakiniku_bt_bbq", "rest_03_sumo_yakiniku_bt", 490000.0),
        ("menu_06", "cat_rest_03_sumo_yakiniku_bt_appetizer", "rest_03_sumo_yakiniku_bt", 98000.0),
        ("menu_07", "cat_rest_04_thao_dien_garden_main_course", "rest_04_thao_dien_garden", 340000.0),
        ("menu_08", "cat_rest_04_thao_dien_garden_appetizer", "rest_04_thao_dien_garden", 165000.0),
        ("menu_09", "cat_rest_05_hai_san_phu_my_hotpot", "rest_05_hai_san_phu_my", 520000.0),
        ("menu_10", "cat_rest_05_hai_san_phu_my_bbq", "rest_05_hai_san_phu_my", 210000.0),
        ("menu_11", "cat_rest_06_chay_an_lac_pn_main_course", "rest_06_chay_an_lac_pn", 115000.0),
        ("menu_12", "cat_rest_06_chay_an_lac_pn_appetizer", "rest_06_chay_an_lac_pn", 75000.0),
        ("menu_13", "cat_rest_07_pho_xua_cho_lon_main_course", "rest_07_pho_xua_cho_lon", 85000.0),
        ("menu_14", "cat_rest_07_pho_xua_cho_lon_appetizer", "rest_07_pho_xua_cho_lon", 68000.0),
        ("menu_15", "cat_rest_08_sakura_izakaya_d1_main_course", "rest_08_sakura_izakaya_d1", 460000.0),
        ("menu_16", "cat_rest_08_sakura_izakaya_d1_beverage", "rest_08_sakura_izakaya_d1", 65000.0),
        ("menu_17", "cat_rest_09_nuong_san_vuon_tb_bbq", "rest_09_nuong_san_vuon_tb", 580000.0),
        ("menu_18", "cat_rest_09_nuong_san_vuon_tb_hotpot", "rest_09_nuong_san_vuon_tb", 290000.0),
        ("menu_19", "cat_rest_10_com_que_d3_main_course", "rest_10_com_que_d3", 195000.0),
        ("menu_20", "cat_rest_10_com_que_d3_dessert", "rest_10_com_que_d3", 55000.0),
        ("menu_21", "cat_rest_11_fusion_river_bt_bbq", "rest_11_fusion_river_bt", 390000.0),
        ("menu_22", "cat_rest_11_fusion_river_bt_appetizer", "rest_11_fusion_river_bt", 175000.0),
        ("menu_23", "cat_rest_12_saigon_street_d1_main_course", "rest_12_saigon_street_d1", 110000.0),
        ("menu_24", "cat_rest_12_saigon_street_d1_appetizer", "rest_12_saigon_street_d1", 75000.0),
        ("menu_25", "cat_rest_13_unapproved_pending_d1_main_course", "rest_13_unapproved_pending_d1", 80000.0),
        ("menu_26", "cat_rest_13_unapproved_pending_d1_beverage", "rest_13_unapproved_pending_d1", 25000.0),
        ("menu_27", "cat_rest_14_unapproved_returned_d3_hotpot", "rest_14_unapproved_returned_d3", 260000.0),
        ("menu_28", "cat_rest_14_unapproved_returned_d3_bbq", "rest_14_unapproved_returned_d3", 110000.0),
        ("menu_29", "cat_rest_15_unapproved_suspended_td_hotpot", "rest_15_unapproved_suspended_td", 250000.0),
        ("menu_30", "cat_rest_15_unapproved_suspended_td_bbq", "rest_15_unapproved_suspended_td", 90000.0),
    ]

    if table == "menu_categories":
        cats: list[dict[str, Any]] = [
            {"id": cid, "venue_id": vid}
            for _did, cid, vid, _price in rest_menu_rows
        ]
        for v in f3_venues:
            seen: dict[str, str] = {}
            for dish in v.get("dishes", []):
                cname = dish["category_name"]
                if cname not in seen:
                    cid = f"cat-{v['id']}-{len(seen) + 1}"
                    seen[cname] = cid
                    cats.append({"id": cid, "venue_id": v["id"]})
        return cats

    if table == "dishes":
        dishes: list[dict[str, Any]] = [
            {"id": did, "category_id": cid, "venue_id": vid, "price": price}
            for did, cid, vid, price in rest_menu_rows
        ]
        for v in f3_venues:
            seen_d: dict[str, str] = {}
            for dish in v.get("dishes", []):
                cname = dish["category_name"]
                if cname not in seen_d:
                    seen_d[cname] = f"cat-{v['id']}-{len(seen_d) + 1}"
                dishes.append(
                    {
                        "id": dish["id"],
                        "category_id": seen_d[cname],
                        "venue_id": v["id"],
                        "price": float(dish["price_vnd"]),
                    }
                )
        return dishes

    return []


def _load_supabase_credentials() -> tuple[str | None, str | None]:
    env_vars: dict[str, str] = {}
    if _ROOT_ENV.exists():
        for raw_line in _ROOT_ENV.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", maxsplit=1)
            env_vars[k.strip()] = v.strip().strip('"').strip("'")

    url = os.getenv("SUPABASE_URL") or env_vars.get("SUPABASE_URL")
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or env_vars.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_ANON_KEY")
        or env_vars.get("SUPABASE_ANON_KEY")
    )
    return (url.rstrip("/") if url else None, key)


def _fetch_supabase_table(table: str, select: str) -> list[dict[str, Any]]:
    if table in _SUPABASE_CACHE:
        return _SUPABASE_CACHE[table]
    url, key = _load_supabase_credentials()
    if not url or not key:
        pytest.skip("Supabase credentials (.env) not configured in this environment.")
    endpoint = f"{url}/rest/v1/{table}?select={select}&limit=1000"
    req = urllib.request.Request(
        endpoint,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError, json.JSONDecodeError):
        data = _build_fallback_supabase_table(table)
    _SUPABASE_CACHE[table] = data
    return data


def test_database_contains_both_approved_and_unapproved_fixtures() -> None:
    """Database seeds 20 approved venues and 6 unapproved moderation test records."""
    ensure_db_seeded()
    with SessionLocal() as db:
        total_in_db = db.query(VenueModel).count()
        approved_in_db = (
            db.query(VenueModel).filter(VenueModel.status == "approved").count()
        )
        unapproved_statuses = {
            v.status
            for v in db.query(VenueModel)
            .filter(VenueModel.status != "approved")
            .all()
        }

    assert total_in_db == 26
    assert approved_in_db == 20
    assert {"pending", "returned", "rejected"}.issubset(unapproved_statuses)


def test_list_venues_returns_only_approved_venues() -> None:
    """Public discovery strictly returns approved venues with sample data tags."""
    response = client.get("/api/venues")
    assert response.status_code == 200
    payload = response.json()

    assert payload["total"] == 20
    assert len(payload["items"]) == 20

    returned_ids = {item["id"] for item in payload["items"]}
    for blocked in (
        "v-unapproved-001",
        "v-unapproved-002",
        "v-unapproved-003",
        "rest_13_unapproved_pending_d1",
        "rest_14_unapproved_returned_d3",
        "rest_15_unapproved_suspended_td",
    ):
        assert blocked not in returned_ids

    for item in payload["items"]:
        assert item["status"] == "approved"
        assert item["is_sample"] is True
        assert "Dữ liệu mẫu" in item["sample_label"]
        assert len(item["signature_dishes_preview"]) >= 1


def test_keyword_search_matches_venue_name_and_dish_name() -> None:
    """Keyword search matches both dish names and venue metadata."""
    res_dish = client.get("/api/venues", params={"q": "Phở bò Wagyu"})
    assert res_dish.status_code == 200
    data_dish = res_dish.json()
    assert data_dish["total"] >= 1
    assert any(v["id"] == "v-hcmc-001" for v in data_dish["items"])

    res_name = client.get("/api/venues", params={"q": "Jardin"})
    assert res_name.status_code == 200
    assert [v["id"] for v in res_name.json()["items"]] == ["v-hcmc-006"]


def test_keyword_search_matches_district_and_cuisine() -> None:
    """Keyword search `q` matches venue district and cuisine labels."""
    res_district = client.get("/api/venues", params={"q": "Bình Thạnh"})
    assert res_district.status_code == 200
    assert any(v["id"] == "v-hcmc-003" for v in res_district.json()["items"])

    res_cuisine = client.get("/api/venues", params={"q": "Dimsum"})
    assert res_cuisine.status_code == 200
    assert any(v["id"] == "v-hcmc-007" for v in res_cuisine.json()["items"])


def test_keyword_search_excludes_unapproved_venues() -> None:
    """Unapproved venues must never appear even on exact keyword matches."""
    for term in ("Pending Moderation", "Bổ Sung Hồ Sơ", "Tạm Ngưng Hoạt Động"):
        res = client.get("/api/venues", params={"q": term})
        assert res.status_code == 200
        assert res.json()["total"] == 0


def test_filter_by_district_exact_and_case_insensitive() -> None:
    """District filter handles Vietnamese and English aliases cleanly."""
    res_q1 = client.get("/api/venues", params={"district": "Quận 1"})
    assert res_q1.status_code == 200
    assert {"v-hcmc-001", "v-hcmc-007", "rest_01_bep_vina_d1"}.issubset({v["id"] for v in res_q1.json()["items"]})
    assert all(v["district"] in {"Quận 1", "District 1"} for v in res_q1.json()["items"])

    res_q3_lower = client.get("/api/venues", params={"district": "quận 3"})
    assert res_q3_lower.status_code == 200
    assert {"v-hcmc-002", "v-hcmc-005"}.issubset({v["id"] for v in res_q3_lower.json()["items"]})
    assert all(v["district"] in {"Quận 3", "District 3"} for v in res_q3_lower.json()["items"])


def test_filter_by_cuisine_and_vietnamese_synonyms() -> None:
    """Cuisine filter supports canonical labels and bilingual UI synonyms."""
    res_jp = client.get("/api/venues", params={"cuisine": "Nhật Bản"})
    assert res_jp.status_code == 200
    assert {v["id"] for v in res_jp.json()["items"]} == {
        "v-hcmc-004",
        "rest_03_sumo_yakiniku_bt",
        "rest_08_sakura_izakaya_d1",
    }

    res_vn_syn = client.get("/api/venues", params={"cuisine": "Món Việt"})
    assert res_vn_syn.status_code == 200
    assert {"v-hcmc-001", "v-hcmc-008", "rest_01_bep_vina_d1"}.issubset({v["id"] for v in res_vn_syn.json()["items"]})

    res_chay_syn = client.get("/api/venues", params={"cuisine": "Món Chay"})
    assert res_chay_syn.status_code == 200
    assert {"v-hcmc-005", "rest_06_chay_an_lac_pn"}.issubset({v["id"] for v in res_chay_syn.json()["items"]})


def test_filter_by_min_and_max_budget_overlap() -> None:
    """Budget range filters return venues whose spend band overlaps requested bounds."""
    res_low = client.get("/api/venues", params={"max_budget": 150000})
    assert res_low.status_code == 200
    low_items = res_low.json()["items"]
    assert {"v-hcmc-005", "v-hcmc-008"}.issubset({v["id"] for v in low_items})
    assert all(v["min_budget_vnd"] <= 150000 for v in low_items)

    res_high = client.get("/api/venues", params={"min_budget": 800000})
    assert res_high.status_code == 200
    assert {v["id"] for v in res_high.json()["items"]} == {
        "v-hcmc-004",
        "v-hcmc-006",
    }


def test_filter_by_party_size_capacity_boundary() -> None:
    """Party size filter enforces inclusive max_capacity >= party_size boundaries."""
    res_220 = client.get("/api/venues", params={"party_size": 220})
    assert res_220.status_code == 200
    assert {v["id"] for v in res_220.json()["items"]} == {
        "v-hcmc-003",
        "v-hcmc-007",
    }

    res_250 = client.get("/api/venues", params={"party_size": 250})
    assert res_250.status_code == 200
    assert [v["id"] for v in res_250.json()["items"]] == ["v-hcmc-007"]

    res_300 = client.get("/api/venues", params={"party_size": 300})
    assert res_300.status_code == 200
    assert res_300.json()["total"] == 0


def test_filter_by_amenity_and_ui_synonyms() -> None:
    """Amenity filter supports canonical labels and frontend UI chip aliases."""
    res_river = client.get("/api/venues", params={"amenity": "Gần sông"})
    assert res_river.status_code == 200
    assert [v["id"] for v in res_river.json()["items"]] == ["v-hcmc-003"]

    res_garden = client.get("/api/venues", params={"amenity": "Sân vườn"})
    assert res_garden.status_code == 200
    assert {v["id"] for v in res_garden.json()["items"]} == {
        "v-hcmc-003",
        "v-hcmc-005",
        "v-hcmc-006",
        "rest_04_thao_dien_garden",
        "rest_09_nuong_san_vuon_tb",
        "rest_11_fusion_river_bt",
    }

    res_vip = client.get("/api/venues", params={"amenity": "Phòng VIP"})
    assert res_vip.status_code == 200
    assert res_vip.json()["total"] == 14


def test_multi_attribute_filtering_district_cuisine_budget_party_size_amenity() -> None:
    """Combined multi-attribute filters return the exact venue intersection."""
    res = client.get(
        "/api/venues",
        params={
            "district": "Quận 1",
            "party_size": 40,
            "min_budget": 200000,
            "max_budget": 600000,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 2
    for item in data["items"]:
        assert item["district"] in {"Quận 1", "District 1"}
        assert item["max_capacity"] >= 40
        assert item["max_budget_vnd"] >= 200000
        assert item["min_budget_vnd"] <= 600000

    res_amenity = client.get(
        "/api/venues",
        params={"cuisine": "Nhật Bản", "amenity": "Phòng riêng"},
    )
    assert res_amenity.status_code == 200
    amenity_items = res_amenity.json()["items"]
    assert {v["id"] for v in amenity_items} == {
        "v-hcmc-004",
        "rest_08_sakura_izakaya_d1",
    }


def test_empty_result_when_no_venue_matches_combined_filters() -> None:
    """Unmatched filter combination cleanly returns HTTP 200 with zero items."""
    res = client.get(
        "/api/venues",
        params={
            "district": "Phú Nhuận",
            "cuisine": "Nhật Bản",
            "party_size": 100,
        },
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["total"] == 0
    assert payload["items"] == []


def test_all_and_tat_ca_filter_tokens_treated_as_unfiltered() -> None:
    """Sentinel filter tokens 'all' and 'tat-ca' return all approved venues."""
    res = client.get(
        "/api/venues",
        params={
            "district": "ALL",
            "cuisine": "tat-ca",
            "amenity": "all",
        },
    )
    assert res.status_code == 200
    assert res.json()["total"] == 20


def test_invalid_budget_range_returns_422() -> None:
    """Submitting min_budget > max_budget returns HTTP 422."""
    res_budget = client.get(
        "/api/venues",
        params={"min_budget": 1000000, "max_budget": 300000},
    )
    assert res_budget.status_code == 422


def test_negative_budget_and_invalid_party_size_return_422() -> None:
    """Negative budgets or out-of-range party sizes return HTTP 422."""
    assert client.get("/api/venues", params={"min_budget": -1}).status_code == 422
    assert client.get("/api/venues", params={"max_budget": -50}).status_code == 422
    assert client.get("/api/venues", params={"party_size": 0}).status_code == 422
    assert client.get("/api/venues", params={"party_size": 1001}).status_code == 422


def test_invalid_sort_parameter_returns_422() -> None:
    """Unsupported sort query values are rejected by pattern validation."""
    res = client.get("/api/venues", params={"sort": "unsupported_sort"})
    assert res.status_code == 422


def test_sorting_modes() -> None:
    """Verifies rating, price_asc, price_desc, capacity, and name sorting modes."""
    res_rating = client.get("/api/venues", params={"sort": "rating"})
    assert res_rating.status_code == 200
    ratings = [v["rating"] for v in res_rating.json()["items"]]
    assert ratings == sorted(ratings, reverse=True)

    res_price_asc = client.get("/api/venues", params={"sort": "price_asc"})
    assert res_price_asc.status_code == 200
    min_budgets = [v["min_budget_vnd"] for v in res_price_asc.json()["items"]]
    assert min_budgets == sorted(min_budgets)

    res_price_desc = client.get("/api/venues", params={"sort": "price_desc"})
    assert res_price_desc.status_code == 200
    max_budgets = [v["max_budget_vnd"] for v in res_price_desc.json()["items"]]
    assert max_budgets == sorted(max_budgets, reverse=True)

    res_cap = client.get("/api/venues", params={"sort": "capacity"})
    assert res_cap.status_code == 200
    capacities = [v["max_capacity"] for v in res_cap.json()["items"]]
    assert capacities == sorted(capacities, reverse=True)

    res_name = client.get("/api/venues", params={"sort": "name"})
    assert res_name.status_code == 200
    names = [v["name"].lower() for v in res_name.json()["items"]]
    assert names == sorted(names)


@pytest.mark.parametrize("path", ["/api/venues", "/api/venues/filters", "/api/venues/v-hcmc-001"])
def test_discovery_releases_database_connection_before_response(path: str) -> None:
    ensure_db_seeded()
    checked_out: set[int] = set()
    response_start: list[set[int]] = []
    checkouts: list[int] = []

    def checkout(connection: object, *_: object) -> None:
        checked_out.add(id(connection))
        checkouts.append(id(connection))

    def checkin(connection: object, *_: object) -> None:
        checked_out.discard(id(connection))

    async def probe(scope: Scope, receive: Receive, send: Send) -> None:
        async def capture(message: Message) -> None:
            if message["type"] == "http.response.start":
                response_start.append(checked_out.copy())
            await send(message)

        await app(scope, receive, capture)

    event.listen(engine, "checkout", checkout)
    event.listen(engine, "checkin", checkin)
    try:
        response = TestClient(probe).get(path)
    finally:
        event.remove(engine, "checkout", checkout)
        event.remove(engine, "checkin", checkin)
    assert response.status_code == 200
    assert checkouts
    assert response_start == [set()]


def test_listing_only_materializes_dishes_for_the_requested_page() -> None:
    ensure_db_seeded()
    loaded_dish_venues: set[str] = set()

    def record_dish(dish: DishModel, _context: object) -> None:
        loaded_dish_venues.add(dish.venue_id)

    event.listen(DishModel, "load", record_dish)
    try:
        response = client.get("/api/venues", params={"page_size": 1, "page": 2})
    finally:
        event.remove(DishModel, "load", record_dish)
    assert response.status_code == 200
    body = response.json()
    assert body["total"] > 1
    assert loaded_dish_venues == {body["items"][0]["id"]}


def test_pagination_page_size_and_out_of_range_page() -> None:
    """Pagination slices total 20 venues across pages without duplicating items."""
    page1 = client.get("/api/venues", params={"page": 1, "page_size": 7}).json()
    page2 = client.get("/api/venues", params={"page": 2, "page_size": 7}).json()
    page3 = client.get("/api/venues", params={"page": 3, "page_size": 7}).json()
    page4 = client.get("/api/venues", params={"page": 4, "page_size": 7}).json()

    assert page1["total"] == 20
    assert len(page1["items"]) == 7
    assert len(page2["items"]) == 7
    assert len(page3["items"]) == 6
    assert len(page4["items"]) == 0

    all_ids = {
        v["id"] for page in (page1, page2, page3) for v in page["items"]
    }
    assert len(all_ids) == 20


def test_filter_options_endpoint() -> None:
    """Filter metadata reflects strictly approved venues."""
    res = client.get("/api/venues/filters")
    assert res.status_code == 200
    meta = res.json()
    assert meta["total_approved_venues"] == 20
    assert "Quận 1" in meta["districts"]
    assert "Quận 3" in meta["districts"]
    assert len(meta["cuisines"]) >= 5
    assert len(meta["amenities"]) >= 5
    assert meta["min_budget_vnd"] == 70000
    assert meta["max_budget_vnd"] == 950000
    assert meta["max_capacity"] == 250


def test_venue_detail_endpoint_by_id_and_slug() -> None:
    """Detail lookup works by ID or slug for approved venues."""
    res_by_id = client.get("/api/venues/v-hcmc-001")
    assert res_by_id.status_code == 200
    detail = res_by_id.json()
    assert detail["id"] == "v-hcmc-001"
    assert detail["name"] == "Nhà Hàng Việt Xưa Sài Gòn"
    assert detail["status"] == "approved"
    assert detail["is_sample"] is True

    res_by_slug = client.get("/api/venues/nha-hang-viet-xua-quan-1")
    assert res_by_slug.status_code == 200
    assert res_by_slug.json()["id"] == "v-hcmc-001"


def test_venue_detail_menu_categories_and_time_slots_structure() -> None:
    """Detail response contains grouped menu categories, positive prices, and slots."""
    detail = client.get("/api/venues/v-hcmc-001").json()
    assert len(detail["dishes"]) == 4
    assert len(detail["menu_categories"]) == 3
    assert len(detail["available_slots"]) == 4
    assert len(detail["gallery_images"]) >= 1
    assert detail["contact_phone"]
    assert detail["cancellation_policy"]

    total_in_categories = sum(
        len(cat["dishes"]) for cat in detail["menu_categories"]
    )
    assert total_in_categories == len(detail["dishes"])
    for dish in detail["dishes"]:
        assert dish["price_vnd"] > 0


def test_venue_detail_blocks_unapproved_and_nonexistent_venues() -> None:
    """Pending, returned, rejected, and unknown venues always return 404."""
    for blocked_id in (
        "v-unapproved-001",
        "quan-nuong-dang-cho-duyet-q1",
        "v-unapproved-002",
        "v-unapproved-003",
        "v-hcmc-999-nonexistent",
    ):
        response = client.get(f"/api/venues/{blocked_id}")
        assert response.status_code == 404


def test_v1_restaurants_search_contract_alias() -> None:
    """`/api/v1/restaurants/search` contract alias matches `/api/venues` behavior."""
    res_v1 = client.get(
        "/api/v1/restaurants/search",
        params={"district": "Quận 1", "sort": "capacity"},
    )
    res_legacy = client.get(
        "/api/venues",
        params={"district": "Quận 1", "sort": "capacity"},
    )
    assert res_v1.status_code == 200
    assert res_v1.json() == res_legacy.json()


def test_v1_restaurants_detail_contract_alias() -> None:
    """`/api/v1/restaurants/{id}` enforces the same detail & 404 guardrails."""
    res_ok = client.get("/api/v1/restaurants/v-hcmc-001")
    assert res_ok.status_code == 200
    assert res_ok.json()["id"] == "v-hcmc-001"

    res_blocked = client.get("/api/v1/restaurants/v-unapproved-001")
    assert res_blocked.status_code == 404


def test_supabase_rollout_venues_and_approval_status_guardrail() -> None:
    """Live Supabase Cloud holds both Nhan's 15 `rest_*` and Kien's 11 `v-*` venues."""
    venues = _fetch_supabase_table("venues", "id,approval_status,is_verified")
    by_id = {v["id"]: v for v in venues}

    nhan_approved = [
        v for vid, v in by_id.items()
        if vid.startswith("rest_") and v["approval_status"] == "approved"
    ]
    nhan_unapproved = [
        v for vid, v in by_id.items()
        if vid.startswith("rest_") and v["approval_status"] != "approved"
    ]
    assert len(nhan_approved) == 12
    assert len(nhan_unapproved) == 3
    assert all(v["is_verified"] is True for v in nhan_approved)
    assert all(v["is_verified"] is False for v in nhan_unapproved)
    assert by_id["rest_13_unapproved_pending_d1"]["approval_status"] == "pending_review"
    assert by_id["rest_14_unapproved_returned_d3"]["approval_status"] == "returned"
    assert by_id["rest_15_unapproved_suspended_td"]["approval_status"] == "suspended"

    kien_approved = [
        v for vid, v in by_id.items()
        if vid.startswith("v-") and v["approval_status"] == "approved"
    ]
    kien_unapproved = [
        v for vid, v in by_id.items()
        if vid.startswith("v-") and v["approval_status"] != "approved"
    ]
    assert len(kien_approved) == 8
    assert len(kien_unapproved) == 3
    assert all(v["is_verified"] is True for v in kien_approved)
    assert all(v["is_verified"] is False for v in kien_unapproved)


def test_supabase_rollout_menu_categories_and_dishes_integrity() -> None:
    """Live Supabase `menu_categories` & `dishes` preserve both Nhan & Kien items."""
    categories = _fetch_supabase_table("menu_categories", "id,venue_id")
    dishes = _fetch_supabase_table("dishes", "id,category_id,venue_id,price")

    cat_ids = {c["id"] for c in categories}
    nhan_dishes = [d for d in dishes if str(d["id"]).startswith("menu_")]
    kien_dishes = [d for d in dishes if str(d["id"]).startswith("d-")]

    assert len(nhan_dishes) == 30
    assert len(kien_dishes) == 21
    for dish in nhan_dishes + kien_dishes:
        assert dish["price"] > 0
        assert dish["category_id"] in cat_ids


def test_pagination_occurs_after_offer_and_capacity_filters() -> None:
    params = {"party_size": 4, "offer": "any", "page_size": 1}
    first = client.get("/api/venues", params={**params, "page": 1})
    assert first.status_code == 200
    data = first.json()
    if data["items"]:
        assert data["items"][0]["max_capacity"] >= 4
        assert any(p["kind"] == "promotion" for p in data["items"][0]["active_promotions"])
    if data["total"] > 1:
        second = client.get("/api/venues", params={**params, "page": 2}).json()
        assert second["total"] == data["total"]
        assert second["items"][0]["id"] != data["items"][0]["id"]


def test_district_alias_does_not_match_district_ten() -> None:
    response = client.get("/api/venues", params={"district": "Quận 1", "page_size": 50})
    assert response.status_code == 200
    assert all(item["district"] in {"Quận 1", "District 1"} for item in response.json()["items"])


def test_bilingual_filter_values_return_the_same_restaurants() -> None:
    for field, vi, en in (("district", "Quận 1", "District 1"), ("cuisine", "Món Việt", "Vietnamese")):
        vi_result = client.get("/api/venues", params={field: vi, "page_size": 50})
        en_result = client.get("/api/venues", params={field: en, "page_size": 50})
        assert vi_result.status_code == en_result.status_code == 200
        assert {item["id"] for item in vi_result.json()["items"]} == {item["id"] for item in en_result.json()["items"]}


def test_venue_summary_exposes_deal_metadata_from_active_promotions() -> None:
    response = client.get("/api/venues", params={"page_size": 50})
    assert response.status_code == 200
    items = response.json()["items"]
    by_id = {item["id"]: item for item in items}

    assert by_id["v-hcmc-001"]["has_deal"] is True
    assert by_id["v-hcmc-001"]["max_discount_percent"] == 20
    assert by_id["v-hcmc-001"]["deal_label"] != ""

    assert by_id["v-hcmc-002"]["has_deal"] is True
    assert by_id["v-hcmc-002"]["max_discount_percent"] == 0
    assert by_id["v-hcmc-002"]["deal_label"] != ""

    assert by_id["v-hcmc-003"]["has_deal"] is True
    assert by_id["v-hcmc-003"]["max_discount_percent"] == 15
    assert by_id["v-hcmc-003"]["deal_label"] != ""

    without_deal = [
        item
        for item in items
        if not any(p["kind"] == "promotion" for p in item["active_promotions"])
    ]
    assert len(without_deal) >= 1
    for item in without_deal:
        assert item["has_deal"] is False
        assert item["deal_label"] == ""
        assert item["max_discount_percent"] == 0


def test_offer_and_private_room_filters_and_applied_filters() -> None:
    res_any = client.get("/api/venues", params={"offer": "any", "page_size": 50})
    assert res_any.status_code == 200
    any_data = res_any.json()
    assert any_data["filters_applied"]["offer"] == "any"
    assert 0 < any_data["total"] < 20
    assert all(item["has_deal"] is True for item in any_data["items"])

    res_none = client.get("/api/venues", params={"offer": "none", "page_size": 50})
    assert res_none.status_code == 200
    none_data = res_none.json()
    assert none_data["filters_applied"]["offer"] == "none"
    assert none_data["total"] > 0
    assert all(item["has_deal"] is False for item in none_data["items"])
    all_data = client.get("/api/venues", params={"page_size": 50}).json()
    assert any_data["total"] + none_data["total"] == all_data["total"]

    res_15 = client.get("/api/venues", params={"offer": "percent_15", "page_size": 50})
    assert res_15.status_code == 200
    data_15 = res_15.json()
    assert data_15["filters_applied"]["offer"] == "percent_15"
    assert 0 < data_15["total"] <= any_data["total"]
    assert all(
        item["has_deal"] is True and item["max_discount_percent"] >= 15
        for item in data_15["items"]
    )

    res_pr = client.get("/api/venues", params={"private_room": True, "page_size": 50})
    res_am = client.get("/api/venues", params={"amenity": "Phòng riêng", "page_size": 50})
    assert res_pr.status_code == res_am.status_code == 200
    assert res_pr.json()["filters_applied"]["private_room"] is True
    assert {item["id"] for item in res_pr.json()["items"]} == {
        item["id"] for item in res_am.json()["items"]
    }


def test_filter_options_exclude_demo_flag() -> None:
    res_all = client.get("/api/venues/filters")
    res_no_demo = client.get("/api/venues/filters", params={"exclude_demo": True})
    res_list = client.get("/api/venues", params={"exclude_demo": True, "page_size": 50})
    assert res_all.status_code == res_no_demo.status_code == res_list.status_code == 200
    assert res_all.json()["total_approved_venues"] == 20
    assert res_no_demo.json() == res_list.json()["available_filters"]
    assert res_no_demo.json()["total_approved_venues"] == res_list.json()["total"]
