from __future__ import annotations

from uuid import uuid4

import pytest
from app.database import SessionLocal
from app.filter_taxonomy import (
    amenity_matches,
    cuisine_matches,
    district_matches,
)
from app.main import app, ensure_db_seeded
from app.models import VenueModel
from fastapi.testclient import TestClient

client = TestClient(app)


def _ids(params: dict[str, object]) -> set[str]:
    resp = client.get("/api/venues", params=params)
    assert resp.status_code == 200
    return {item["id"] for item in resp.json()["items"]}


def _insert_temp_venue(**overrides: object) -> str:
    ensure_db_seeded()
    venue_id = f"tmp-bilingual-{uuid4().hex[:8]}"
    defaults: dict[str, object] = {
        "id": venue_id,
        "name": "Temp Test Kitchen",
        "slug": venue_id,
        "tagline": "Test tagline",
        "description": "Test description",
        "address": "1 Test Street",
        "district": "District 10",
        "city": "TP. Hồ Chí Minh",
        "cuisine": "Peruvian",
        "price_range": "200.000đ - 400.000đ/người",
        "min_budget_vnd": 200000,
        "max_budget_vnd": 400000,
        "max_capacity": 40,
        "rating": 4.2,
        "review_count": 5,
        "cover_image": "",
        "gallery_images": [],
        "amenities": ["EV Charging"],
        "opening_hours": "10:00 - 22:00",
        "contact_phone": "0280000000",
        "cancellation_policy": "Free before 2 hours.",
        "available_slots": [],
        "status": "approved",
        "is_sample": True,
        "sample_label": "Bilingual test",
    }
    defaults.update(overrides)
    with SessionLocal() as db:
        db.add(VenueModel(**defaults))
        db.commit()
    return venue_id


def _delete_temp_venue(venue_id: str) -> None:
    with SessionLocal() as db:
        row = db.get(VenueModel, venue_id)
        if row is not None:
            db.delete(row)
            db.commit()


def test_filter_options_deduplicate_bilingual_equivalents() -> None:
    ensure_db_seeded()
    resp = client.get("/api/venues/filters")
    assert resp.status_code == 200
    meta = resp.json()

    assert meta["total_approved_venues"] == 20
    # Legacy string arrays remain present and deduplicated
    assert len(meta["districts"]) == len(set(meta["districts"]))
    assert len(meta["cuisines"]) == len(set(meta["cuisines"]))
    assert len(meta["amenities"]) == len(set(meta["amenities"]))
    assert "District 1" not in meta["districts"]
    assert "Binh Thanh" not in meta["districts"]
    assert "Private Room" not in meta["amenities"]

    # Structured bilingual facet arrays
    d_map = {item["value"]: item for item in meta["district_options"]}
    assert set(d_map) == {
        "district_1",
        "district_3",
        "district_5",
        "district_7",
        "binh_thanh",
        "phu_nhuan",
        "tan_binh",
        "thu_duc",
    }
    assert d_map["district_1"]["label_vi"] == "Quận 1"
    assert d_map["district_1"]["label_en"] == "District 1"
    assert "Quận 1" in d_map["district_1"]["aliases"]

    assert d_map["binh_thanh"]["label_vi"] == "Bình Thạnh"
    assert d_map["binh_thanh"]["label_en"] == "Binh Thanh"
    assert "Bình Thạnh" in d_map["binh_thanh"]["aliases"]

    a_map = {item["value"]: item for item in meta["amenity_options"]}
    assert a_map["private_room"]["label_vi"] == "Phòng riêng"
    assert a_map["private_room"]["label_en"] == "Private Room"
    assert "Phòng riêng" in a_map["private_room"]["aliases"]
    assert a_map["air_conditioning"]["label_vi"] == "Điều hòa"
    assert a_map["air_conditioning"]["label_en"] == "Air Conditioning"

    # Wi-Fi aliases share one option while unrelated amenities stay distinct.
    assert "free_wifi" not in a_map
    assert "wifi" in a_map
    assert a_map["wifi"]["label_vi"] == "Wi-Fi"
    assert "riverside" in a_map

    c_map = {item["value"]: item for item in meta["cuisine_options"]}
    assert c_map["vietnamese"]["label_vi"] == "Ẩm thực Việt"
    assert c_map["vietnamese"]["label_en"] == "Vietnamese"
    assert "traditional" in c_map
    assert "street_food" in c_map
    assert "hotpot" in c_map
    assert "bbq" in c_map


@pytest.mark.parametrize(
    "aliases",
    [
        ("Quận 1", "District 1", "district_1", "quận 1", "Q1"),
        ("Quận 3", "District 3", "district_3"),
        ("Quận 5", "District 5", "district_5"),
        ("Bình Thạnh", "Binh Thanh", "binh_thanh"),
        ("Phú Nhuận", "Phu Nhuan", "phu_nhuan"),
        ("Tân Bình", "Tan Binh", "tan_binh"),
        ("Thủ Đức", "Thu Duc", "thu_duc"),
    ],
)
def test_district_aliases_return_identical_results(aliases: tuple[str, ...]) -> None:
    baseline = _ids({"district": aliases[0]})
    assert len(baseline) >= 1
    for alias in aliases[1:]:
        assert _ids({"district": alias}) == baseline


@pytest.mark.parametrize(
    "aliases",
    [
        ("Ẩm thực Việt", "Món Việt", "Vietnamese", "vietnamese"),
        ("Nhật Bản", "Món Nhật", "Japanese", "japanese"),
        ("Hải sản", "Seafood", "seafood"),
        ("Ẩm thực Chay", "Món chay", "Vegetarian", "vegetarian"),
        ("Lẩu", "Hotpot", "hotpot"),
        ("Nướng", "BBQ", "bbq"),
        ("Dimsum & Hoa", "Dimsum & Chinese", "chinese_dimsum"),
    ],
)
def test_cuisine_aliases_return_identical_results(aliases: tuple[str, ...]) -> None:
    baseline = _ids({"cuisine": aliases[0]})
    assert len(baseline) >= 1
    for alias in aliases[1:]:
        assert _ids({"cuisine": alias}) == baseline


@pytest.mark.parametrize(
    "aliases",
    [
        ("Phòng riêng", "Private Room", "private_room", "Phòng VIP"),
        ("Chỗ đậu ô tô", "Bãi đỗ xe", "Parking", "parking"),
        ("Bàn ngoài trời", "Outdoor Seating", "outdoor_seating", "Sân vườn"),
        ("Ghế trẻ em", "Kid Friendly", "kid_friendly"),
        ("Điều hòa", "Air Conditioning", "air_conditioning"),
        ("Tiếp cận xe lăn", "Wheelchair Accessible", "wheelchair_accessible"),
        ("Wi-Fi", "Wi-Fi miễn phí", "Free Wi-Fi", "free_wifi", "wifi"),
    ],
)
def test_amenity_aliases_return_identical_results(aliases: tuple[str, ...]) -> None:
    baseline = _ids({"amenity": aliases[0]})
    assert len(baseline) >= 1
    for alias in aliases[1:]:
        assert _ids({"amenity": alias}) == baseline


def test_combined_bilingual_queries_match_and_exclude_unapproved() -> None:
    vi_ids = _ids(
        {
            "district": "Quận 1",
            "cuisine": "Ẩm thực Việt",
            "amenity": "Phòng riêng",
        }
    )
    en_ids = _ids(
        {
            "district": "District 1",
            "cuisine": "Vietnamese",
            "amenity": "Private Room",
        }
    )
    key_ids = _ids(
        {
            "district": "district_1",
            "cuisine": "vietnamese",
            "amenity": "private_room",
        }
    )
    assert vi_ids == en_ids == key_ids
    assert vi_ids == {"v-hcmc-001", "rest_01_bep_vina_d1"}
    assert "v-unapproved-001" not in vi_ids
    assert "rest_13_unapproved_pending_d1" not in vi_ids


def test_non_equivalent_and_district_boundary_rules() -> None:
    assert district_matches("Quận 10", "Quận 1") is False
    assert district_matches("District 10", "Q1") is False
    assert district_matches("District 1", "Quận 1") is True
    assert cuisine_matches("Street Food", "Vietnamese") is False
    assert cuisine_matches("Traditional", "Vietnamese") is False
    assert amenity_matches(["Wi-Fi"], "Free Wi-Fi") is True
    assert amenity_matches(["Gần sông"], "Outdoor Seating") is False

    # Compound cuisine filter requires both components
    assert _ids({"cuisine": "Lẩu & Nướng"}) == {"v-hcmc-002", "rest_09_nuong_san_vuon_tb"}

    # Keyword q resolves bilingual district aliases
    q_vi = _ids({"q": "Quận 1"})
    q_en = _ids({"q": "District 1"})
    assert {"v-hcmc-001", "v-hcmc-007", "rest_01_bep_vina_d1", "rest_08_sakura_izakaya_d1", "rest_12_saigon_street_d1"}.issubset(q_vi)
    assert {"v-hcmc-001", "v-hcmc-007", "rest_01_bep_vina_d1", "rest_08_sakura_izakaya_d1", "rest_12_saigon_street_d1"}.issubset(q_en)


def test_unknown_values_remain_selectable_and_unapproved_stay_hidden() -> None:
    approved_id = _insert_temp_venue(
        status="approved",
        district="Thành phố Mới",
        cuisine="Peruvian",
        amenities=["EV Charging"],
    )
    hidden_id = _insert_temp_venue(
        status="pending",
        district="Huyện Bí Mật",
        cuisine="Martian",
        amenities=["Helipad"],
    )
    try:
        meta = client.get("/api/venues/filters").json()
        d_map = {item["value"]: item for item in meta["district_options"]}
        c_map = {item["value"]: item for item in meta["cuisine_options"]}
        a_map = {item["value"]: item for item in meta["amenity_options"]}

        assert "Thành phố Mới" in d_map
        assert d_map["Thành phố Mới"]["label_vi"] == "Thành phố Mới"
        assert d_map["Thành phố Mới"]["label_en"] == "Thành phố Mới"
        assert "peruvian" in c_map
        assert c_map["peruvian"]["label_vi"] == "Peruvian"
        assert c_map["peruvian"]["label_en"] == "Peruvian"
        assert "ev charging" in a_map
        assert a_map["ev charging"]["label_vi"] == "EV Charging"
        assert a_map["ev charging"]["label_en"] == "EV Charging"

        # Unapproved unknown values MUST NOT leak into facets or results
        assert "Huyện Bí Mật" not in d_map
        assert "martian" not in c_map
        assert "helipad" not in a_map
        assert _ids({"district": "Huyện Bí Mật"}) == set()
        assert _ids({"cuisine": "Martian"}) == set()
        assert _ids({"amenity": "Helipad"}) == set()

        # Approved unknown values ARE selectable
        assert _ids({"district": "Thành phố Mới"}) == {approved_id}
        assert _ids({"cuisine": "Peruvian"}) == {approved_id}
        assert _ids({"amenity": "EV Charging"}) == {approved_id}
        assert hidden_id not in _ids({"page_size": 50})
    finally:
        _delete_temp_venue(approved_id)
        _delete_temp_venue(hidden_id)


def test_f9_options_include_bilingual_facets_without_label_corruption() -> None:
    ensure_db_seeded()
    resp = client.get("/api/recommendations/options")
    assert resp.status_code == 200
    data = resp.json()
    c_map = {item["value"]: item for item in data["cuisine_options"]}
    assert c_map["bbq"]["label_vi"] == "Nướng"
    assert c_map["bbq"]["label_en"] == "BBQ"
    assert c_map["japanese"]["label_vi"] == "Nhật Bản"
    assert c_map["japanese"]["label_en"] == "Japanese"
    assert "Nướng" in data["cuisines"]
    assert "Nhật Bản" in data["cuisines"]


def test_vietnamese_filter_matches_legacy_english_data() -> None:
    venue_id = _insert_temp_venue(district="District 1", amenities=["Private Room"])
    try:
        assert venue_id in _ids({"district": "Quận 1", "amenity": "Phòng riêng"})
        options = client.get("/api/venues/filters").json()
        private_room = next(item for item in options["amenity_options"] if item["value"] == "private_room")
        assert {"Phòng riêng", "Private Room"}.issubset(private_room["aliases"])
    finally:
        _delete_temp_venue(venue_id)


def test_venue_write_normalizes_and_deduplicates_wifi_aliases() -> None:
    from app.schemas import VenueWriteIn

    payload = VenueWriteIn(name="Wi-Fi test", amenities=[
        "Wi-Fi miễn phí", "Free Wi-Fi", "Wi-Fi", "Phòng riêng",
    ])
    assert payload.amenities == ["Wi-Fi", "Phòng riêng"]
