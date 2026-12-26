from __future__ import annotations

import json
import time
import urllib.error
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from threading import Event
from uuid import uuid4

from app import recommendation_service
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import ReservationModel, VenueAvailabilitySettingsModel, VenueModel
from fastapi.testclient import TestClient
from sqlalchemy import select

client = TestClient(app)
VN_TZ = timezone(timedelta(hours=7))
EVAL_DATASET_PATH = (
    Path(__file__).resolve().parents[1]
    / "app"
    / "fixtures"
    / "f9_eval_dataset.json"
)


def _future_non_monday_date(min_days_ahead: int = 5) -> str:
    base = datetime.now(VN_TZ).date() + timedelta(days=min_days_ahead)
    while base.weekday() == 0:
        base += timedelta(days=1)
    return base.isoformat()


def _next_monday_date() -> str:
    base = datetime.now(VN_TZ).date() + timedelta(days=1)
    while base.weekday() != 0:
        base += timedelta(days=1)
    return base.isoformat()


def test_f9_options_only_include_approved_venues() -> None:
    ensure_db_seeded()
    resp = client.get("/api/recommendations/options")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_approved_venues"] >= 20
    assert "Quận 1" in data["districts"]
    assert "Ẩm thực Việt" in data["cuisines"]
    assert "Phòng riêng" in data["amenities"]
    assert "Gia đình" in data["occasions"]


def test_f9_requires_explicit_consent() -> None:
    ensure_db_seeded()
    resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": False,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 1",
        },
    )
    assert resp.status_code == 422
    assert resp.json()["detail"]["code"] == "CONSENT_REQUIRED"


def test_f9_rejects_past_date_past_time_and_invalid_party_size() -> None:
    ensure_db_seeded()
    yesterday = (datetime.now(VN_TZ).date() - timedelta(days=1)).isoformat()
    past_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 2,
            "reserved_date": yesterday,
            "reserved_time": "19:00",
        },
    )
    assert past_resp.status_code == 422
    assert past_resp.json()["detail"]["code"] == "PAST_DATE"

    zero_party = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 0,
            "reserved_date": _future_non_monday_date(),
        },
    )
    assert zero_party.status_code == 422

    bad_budget = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 2,
            "reserved_date": _future_non_monday_date(),
            "min_budget_vnd": 500000,
            "max_budget_vnd": 200000,
        },
    )
    assert bad_budget.status_code == 422
    assert bad_budget.json()["detail"]["code"] == "INVALID_BUDGET_RANGE"


def test_f9_excludes_unapproved_and_dynamic_pending_venues() -> None:
    ensure_db_seeded()
    temp_id = f"v-temp-pending-{uuid4().hex[:8]}"
    with SessionLocal() as db:
        db.add(
            VenueModel(
                id=temp_id,
                name="Quán Chưa Duyệt Tạm Thời",
                slug=temp_id,
                tagline="Phòng riêng Quận 1",
                description="Món Việt chuẩn vị",
                address="99 Lê Lợi",
                district="Quận 1",
                city="TP. Hồ Chí Minh",
                cuisine="Ẩm thực Việt",
                price_range="200.000đ - 400.000đ/người",
                min_budget_vnd=200000,
                max_budget_vnd=400000,
                max_capacity=100,
                rating=5.0,
                review_count=999,
                amenities=["Phòng riêng"],
                opening_hours="10:00 - 22:00",
                status="pending",
                is_sample=True,
                sample_label="Test unapproved isolation",
            )
        )
        db.commit()

    try:
        resp = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": _future_non_monday_date(),
                "reserved_time": "19:00",
                "district": "Quận 1",
                "cuisine": "Ẩm thực Việt",
                "limit": 20,
            },
        )
        assert resp.status_code == 200
        returned_ids = {item["venue"]["id"] for item in resp.json()["items"]}
        assert temp_id not in returned_ids
        for forbidden in (
            "v-unapproved-001",
            "v-unapproved-002",
            "v-unapproved-003",
            "rest_13_unapproved_pending_d1",
            "rest_14_unapproved_returned_d3",
            "rest_15_unapproved_suspended_td",
        ):
            assert forbidden not in returned_ids
    finally:
        with SessionLocal() as db:
            row = db.get(VenueModel, temp_id)
            if row is not None:
                db.delete(row)
                db.commit()


def test_f9_uses_f7_defaults_without_creating_availability_settings(monkeypatch) -> None:
    ensure_db_seeded()
    monkeypatch.setenv("F9_LLM_ENABLED", "false")
    venue_id = f"v-f9-no-settings-{uuid4().hex[:8]}"
    with SessionLocal() as db:
        db.add(
            VenueModel(
                id=venue_id,
                slug=venue_id,
                name="F9 default-hours test",
                address="Test address",
                district="Quận 1",
                city="TP. Hồ Chí Minh",
                cuisine="Ẩm thực Việt",
                price_range="200.000đ - 400.000đ/người",
                min_budget_vnd=200000,
                max_budget_vnd=400000,
                max_capacity=12,
                rating=4.5,
                review_count=1,
                amenities=["Sân thượng F9 test"],
                opening_hours="18:00 - 20:00",
                status="approved",
                is_sample=True,
            )
        )
        db.commit()

    try:
        response = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": _future_non_monday_date(),
                "reserved_time": "19:00",
                "mandatory_amenities": ["Sân thượng F9 test"],
            },
        )
        assert response.status_code == 200, response.text
        items = response.json()["items"]
        assert [item["venue"]["id"] for item in items] == [venue_id]
        availability = items[0]["availability_snapshot"]
        assert availability["total_capacity"] == 12
        assert availability["available_times"] == ["18:00", "18:30", "19:00", "19:30"]
        with SessionLocal() as db:
            assert db.scalar(
                select(VenueAvailabilitySettingsModel).where(
                    VenueAvailabilitySettingsModel.venue_id == venue_id
                )
            ) is None
    finally:
        with SessionLocal() as db:
            venue = db.get(VenueModel, venue_id)
            if venue is not None:
                db.delete(venue)
                db.commit()


def test_f9_respects_f7_closed_days_blocked_slots_and_live_capacity() -> None:
    ensure_db_seeded()
    # 1) v-hcmc-001 is closed on Monday (closed_days=[0])
    monday = _next_monday_date()
    with SessionLocal() as db:
        venue = db.get(VenueModel, "v-hcmc-001")
        assert venue is not None
        availability = recommendation_service._batch_calculate_availability(db, [venue], monday, 4)
        assert availability[venue.id].closed_reason == "Nhà hàng đóng cửa vào ngày này."
        assert availability[venue.id].slots == []
    monday_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": monday,
            "reserved_time": "19:00",
            "district": "Quận 1",
            "limit": 20,
        },
    )
    assert monday_resp.status_code == 200
    assert "v-hcmc-001" not in {
        item["venue"]["id"] for item in monday_resp.json()["items"]
    }

    # 2) v-hcmc-001 has blocked slot day_offset=3 from 14:00 to 16:00 (when not Monday)
    day3 = datetime.now(VN_TZ).date() + timedelta(days=3)
    if day3.weekday() != 0:
        block_resp = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": day3.isoformat(),
                "reserved_time": "14:00",
                "district": "Quận 1",
                "limit": 20,
            },
        )
        assert block_resp.status_code == 200
        assert "v-hcmc-001" not in {
            item["venue"]["id"] for item in block_resp.json()["items"]
        }



def test_f9_respects_live_capacity() -> None:
    ensure_db_seeded()
    target_date = _future_non_monday_date(30)
    reservation_id = f"f9-capacity-{uuid4().hex}"
    now = datetime.now(UTC)
    with SessionLocal() as db:
        db.add(ReservationModel(
            id=reservation_id,
            reservation_code=f"F9{uuid4().hex[:16]}",
            venue_id="v-hcmc-001",
            customer_id=reservation_id,
            customer_name="F9 capacity test",
            customer_phone="0900000000",
            reserved_date=target_date,
            reserved_time="18:00",
            party_size=10,
            status="Confirmed",
            response_deadline=now + timedelta(hours=1),
            cancellation_deadline=now + timedelta(days=1),
            created_at=now,
            updated_at=now,
        ))
        db.commit()

    try:
        fit_resp = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 10,
                "reserved_date": target_date,
                "reserved_time": "18:00",
                "district": "Quận 1",
                "limit": 20,
            },
        )
        assert fit_resp.status_code == 200
        v1_item = next(
            (i for i in fit_resp.json()["items"] if i["venue"]["id"] == "v-hcmc-001"),
            None,
        )
        assert v1_item is not None
        assert v1_item["availability_snapshot"]["remaining_capacity"] == 14

        over_resp = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 15,
                "reserved_date": target_date,
                "reserved_time": "18:00",
                "district": "Quận 1",
                "limit": 20,
            },
        )
        assert over_resp.status_code == 200
        assert "v-hcmc-001" not in {
            item["venue"]["id"] for item in over_resp.json()["items"]
        }

    finally:
        with SessionLocal() as db:
            reservation = db.get(ReservationModel, reservation_id)
            if reservation is not None:
                db.delete(reservation)
                db.commit()


def test_f9_deterministic_ordering_and_natural_language_parsing() -> None:
    ensure_db_seeded()
    payload = {
        "consent_granted": True,
        "reserved_date": _future_non_monday_date(),
        "natural_query": "Tối 19:00 đi ăn sinh nhật 8 người ở Quận 1 tầm 300k có phòng riêng",
    }
    first = client.post("/api/recommendations", json=payload).json()
    second = client.post("/api/recommendations", json=payload).json()

    assert [i["venue"]["id"] for i in first["items"]] == [
        i["venue"]["id"] for i in second["items"]
    ]
    assert [i["score"] for i in first["items"]] == [
        i["score"] for i in second["items"]
    ]
    parsed = first["parsed_intent"]
    assert parsed["party_size"] == 8
    assert parsed["reserved_time"] == "19:00"
    assert parsed["district"] == "Quận 1"
    assert parsed["cuisine"] is None
    assert parsed["occasion"] == "Sinh nhật"
    assert "Phòng riêng" in parsed["amenities"]
    assert first["items"][0]["venue"]["id"] in ("v-hcmc-001", "v-hcmc-007")
    assert first["items"][0]["explanation"]


def test_f9_natural_query_does_not_leak_full_sentence_into_district_or_cuisine() -> None:
    ensure_db_seeded()
    target_date = _future_non_monday_date()

    # Exact dish + district + amenity query with no explicit cuisine alias
    wagyu_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "natural_query": "Tối 19:00 tìm quán có Phở bò Wagyu cho 4 người ở Quận 1 có phòng riêng",
        },
    )
    assert wagyu_resp.status_code == 200
    wagyu = wagyu_resp.json()
    assert wagyu["parsed_intent"]["district"] == "Quận 1"
    assert wagyu["parsed_intent"]["cuisine"] is None
    assert wagyu["f3_fallback_filters"]["cuisine"] is None
    assert wagyu["relaxed_constraints"] == []
    assert wagyu["items"][0]["venue"]["id"] == "v-hcmc-001"
    assert wagyu["items"][0]["score_breakdown"]["cuisine_score"] == 15.0

    # Dish-only query with neither district nor cuisine alias
    dish_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 2,
            "reserved_date": target_date,
            "reserved_time": "12:00",
            "natural_query": "Tìm quán có Mì Quảng tầm 150k",
        },
    )
    assert dish_resp.status_code == 200
    dish = dish_resp.json()
    assert dish["parsed_intent"]["district"] is None
    assert dish["parsed_intent"]["cuisine"] is None
    assert dish["f3_fallback_filters"]["district"] is None
    assert dish["f3_fallback_filters"]["cuisine"] is None
    assert dish["relaxed_constraints"] == []
    assert dish["items"][0]["venue"]["id"] == "v-hcmc-008"

    # Explicit cuisine keyword inside natural_query still matches canonically
    cua_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "natural_query": "Muốn ăn Cua Cà Mau",
        },
    )
    assert cua_resp.status_code == 200
    cua = cua_resp.json()
    assert cua["parsed_intent"]["district"] is None
    assert cua["parsed_intent"]["cuisine"] == "Hải sản"
    assert cua["items"][0]["venue"]["id"] == "v-hcmc-003"


def test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms(
    monkeypatch,
) -> None:
    ensure_db_seeded()
    monkeypatch.setenv("F9_LLM_ENABLED", "true")
    monkeypatch.setenv("F9_LLM_API_KEY", "dummy-test-key")

    def _fail_timeout(*_args, **_kwargs):
        raise TimeoutError("Simulated LLM timeout")

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _fail_timeout)
    t0 = time.perf_counter()
    resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 1",
        },
    )
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    assert resp.status_code == 200
    body = resp.json()
    assert body["explanation_mode"] == "rule_based_fallback"
    assert body["fallback_used"] is True
    assert body["fallback_reason"] == "llm_provider_unavailable"
    assert len(body["items"]) > 0
    assert elapsed_ms < 500.0

    # Also test URLError
    def _fail_network(*_args, **_kwargs):
        raise urllib.error.URLError("Connection refused")

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _fail_network)
    resp_net = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
        },
    )
    assert resp_net.status_code == 200
    assert resp_net.json()["explanation_mode"] == "rule_based_fallback"

    # Also test hallucinated number -> rejected by grounding guard -> fallback
    def _ungrounded_llm(candidates, _intent):
        return {
            c.venue.id: f"{c.venue.name} giảm 99% chỉ còn 12345đ."
            for c in candidates
        }

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _ungrounded_llm)
    resp_guard = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
        },
    )
    assert resp_guard.status_code == 200
    assert resp_guard.json()["explanation_mode"] == "rule_based_fallback"
    assert resp_guard.json()["fallback_reason"] == "llm_ungrounded_output"

    # Valid grounded LLM output succeeds
    def _valid_llm(candidates, intent):
        return {
            c.venue.id: (
                f"{c.venue.name} tại {c.venue.district} đáp ứng {intent.party_size} "
                f"khách lúc {c.recommended_slot.time} với mức giá {c.venue.price_range}."
            )
            for c in candidates
        }

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _valid_llm)
    resp_ok = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 1",
        },
    )
    assert resp_ok.status_code == 200
    assert resp_ok.json()["explanation_mode"] == "llm_grounded"
    assert resp_ok.json()["fallback_used"] is False


def test_f9_provider_wall_wait_is_bounded_when_transport_blocks(monkeypatch) -> None:
    ensure_db_seeded()
    monkeypatch.setenv("F9_LLM_ENABLED", "true")
    monkeypatch.setenv("F9_LLM_API_KEY", "fixture-key")
    monkeypatch.setenv("F9_LLM_TIMEOUT_SECONDS", "0.1")
    provider_started = Event()
    release_provider = Event()

    def slow_urlopen(*_args, **_kwargs):
        provider_started.set()
        release_provider.wait(timeout=10)
        raise TimeoutError("Simulated stalled transport")

    monkeypatch.setattr(recommendation_service.urllib.request, "urlopen", slow_urlopen)
    started = time.perf_counter()
    try:
        response = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": _future_non_monday_date(),
                "reserved_time": "19:00",
            },
        )
        assert provider_started.is_set()
        assert time.perf_counter() - started < 5
        assert response.status_code == 200
        assert response.json()["fallback_reason"] == "llm_provider_unavailable"
        assert response.json()["items"]
    finally:
        release_provider.set()


def test_f9_grounded_llm_explanation_allows_reserved_date_parts(monkeypatch) -> None:
    ensure_db_seeded()
    monkeypatch.setenv("F9_LLM_ENABLED", "true")
    monkeypatch.setenv("F9_LLM_API_KEY", "dummy-test-key")
    reserved_date = _future_non_monday_date()

    def _dated_llm(candidates, intent):
        return {
            c.venue.id: (
                f"{c.venue.name} tại {c.venue.district} phù hợp cho "
                f"{intent.party_size} khách ngày {intent.reserved_date} "
                f"lúc {c.recommended_slot.time}."
            )
            for c in candidates
        }

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _dated_llm)
    resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": reserved_date,
            "reserved_time": "19:00",
            "district": "Quận 1",
            "limit": 1,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["explanation_mode"] == "llm_grounded"
    assert body["fallback_used"] is False
    assert reserved_date in body["items"][0]["explanation"]


def test_f9_offline_evaluation_30_scenarios() -> None:
    ensure_db_seeded()
    dataset = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
    scenarios = dataset["scenarios"]
    assert len(scenarios) == 30
    forbidden_ids = set(dataset["unapproved_forbidden_ids"])

    target_date = _future_non_monday_date(6)
    latencies_ms: list[float] = []
    precision_scores: list[float] = []

    for sc in scenarios:
        req = dict(sc["request"])
        req.setdefault("reserved_date", target_date)
        t0 = time.perf_counter()
        resp = client.post("/api/recommendations", json=req)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        assert resp.status_code == 200, f"{sc['id']} failed: {resp.text}"
        body = resp.json()

        returned_ids = [item["venue"]["id"] for item in body["items"]]
        # Zero ineligible / unapproved venues
        assert not (set(returned_ids) & forbidden_ids), f"{sc['id']} leaked unapproved venue"
        for item in body["items"]:
            assert item["venue"]["status"] == "approved"
            assert item["explanation"]
            assert item["venue"]["price_range"] in item["factual_badges"]
            assert item["availability_snapshot"]["remaining_capacity"] >= body["parsed_intent"]["party_size"]

        if sc.get("expect_non_empty"):
            assert len(returned_ids) > 0, f"{sc['id']} unexpectedly empty"
        if sc.get("expect_fallback"):
            assert len(returned_ids) == 0
            assert body["fallback_used"] is True
            assert body["f3_fallback_filters"]["party_size"] == body["parsed_intent"]["party_size"]
        if sc.get("expect_relaxed"):
            assert len(body["relaxed_constraints"]) > 0

        expected_top3 = sc.get("expected_top3") or []
        if expected_top3:
            top3 = returned_ids[:3]
            hits = sum(1 for vid in top3 if vid in expected_top3)
            precision_scores.append(hits / min(len(top3), len(expected_top3)))

    avg_p3 = sum(precision_scores) / len(precision_scores)
    sorted_lat = sorted(latencies_ms)
    p95_ms = sorted_lat[int(0.95 * (len(sorted_lat) - 1))]
    assert avg_p3 >= 0.85, f"Precision@3 too low: {avg_p3:.3f}"
    assert p95_ms < 2500.0, f"p95 latency exceeded 2.5s: {p95_ms:.1f} ms"


def test_f9_soft_relaxation_and_zero_match_f3_fallback() -> None:
    ensure_db_seeded()
    # Impossible combo (Quận 5 + Nhật Bản) relaxes soft constraints while keeping approved/capacity
    relaxed = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 5",
            "cuisine": "Nhật Bản",
        },
    )
    assert relaxed.status_code == 200
    r_body = relaxed.json()
    assert len(r_body["items"]) > 0
    assert len(r_body["relaxed_constraints"]) > 0
    assert r_body["notice"]

    # Zero eligible venues (party_size=50 exceeds F7 slot cap) returns F3 fallback filters
    zero = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 50,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 1",
            "cuisine": "Ẩm thực Việt",
        },
    )
    assert zero.status_code == 200
    z_body = zero.json()
    assert z_body["items"] == []
    assert z_body["fallback_used"] is True
    assert z_body["fallback_reason"] == "no_eligible_venues"
    assert z_body["f3_fallback_filters"]["district"] == "Quận 1"
    assert z_body["f3_fallback_filters"]["cuisine"] == "Ẩm thực Việt"
    assert z_body["f3_fallback_filters"]["party_size"] == 50


def test_f9_empty_env_base_url_falls_back_to_default_gemini_url(monkeypatch) -> None:
    ensure_db_seeded()
    monkeypatch.setenv("F9_LLM_ENABLED", "true")
    monkeypatch.setenv("F9_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("F9_LLM_BASE_URL", "")
    monkeypatch.setenv("F9_LLM_MODEL", "")
    monkeypatch.setenv("F9_LLM_TIMEOUT_SECONDS", "")
    monkeypatch.setenv("F9_LLM_API_KEY", "dummy-test-key")

    captured: dict[str, object] = {}

    class _FakeResp:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self) -> bytes:
            import json as _json

            return _json.dumps(
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": _json.dumps(
                                            {
                                                "explanations": {
                                                    "v-hcmc-001": "Nhà Hàng Việt Xưa Sài Gòn tại Quận 1 có giá 200.000đ - 450.000đ/người."
                                                }
                                            }
                                        )
                                    }
                                ]
                            }
                        }
                    ]
                }
            ).encode("utf-8")

    def _fake_urlopen(req, timeout=2.0):
        captured["url"] = req.full_url
        captured["headers"] = dict(req.header_items())
        captured["timeout"] = timeout
        return _FakeResp()

    monkeypatch.setattr(recommendation_service.urllib.request, "urlopen", _fake_urlopen)
    resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "party_size": 4,
            "reserved_date": _future_non_monday_date(),
            "reserved_time": "19:00",
            "district": "Quận 1",
            "limit": 1,
        },
    )
    assert resp.status_code == 200
    assert str(captured["url"]).startswith("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent")
    assert "key=" not in str(captured["url"])
    assert captured["timeout"] == 2.0
    assert resp.json()["explanation_mode"] == "llm_grounded"


def test_f9_llm_fallback_logs_structured_fields_without_secrets(
    monkeypatch,
    caplog,
) -> None:
    import logging

    ensure_db_seeded()
    secret_key = "super-secret-do-not-log-123"
    private_query = "Tối 19:00 đi ăn Quận 1 riêng tư tên khách test"
    monkeypatch.setenv("F9_LLM_ENABLED", "true")
    monkeypatch.setenv("F9_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("F9_LLM_MODEL", "gemini-test-model")
    monkeypatch.setenv("F9_LLM_API_KEY", secret_key)

    def _fail_http(*_args, **_kwargs):
        raise urllib.error.HTTPError(
            url="https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent",
            code=404,
            msg="Not Found",
            hdrs=None,  # type: ignore[arg-type]
            fp=None,
        )

    monkeypatch.setattr(recommendation_service, "_call_llm_provider", _fail_http)
    with caplog.at_level(logging.WARNING, logger="app.recommendation_service"):
        resp = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": _future_non_monday_date(),
                "reserved_time": "19:00",
                "district": "Quận 1",
                "natural_query": private_query,
                "limit": 1,
            },
        )
    assert resp.status_code == 200
    assert resp.json()["fallback_reason"] == "llm_provider_unavailable"
    log_text = "\n".join(r.getMessage() for r in caplog.records)
    assert "reason=llm_provider_unavailable" in log_text
    assert "provider=gemini" in log_text
    assert "model=gemini-test-model" in log_text
    assert "error_type=HTTPError" in log_text
    assert "http_status=404" in log_text
    assert "db_latency_ms=" in log_text
    assert "llm_latency_ms=" in log_text
    assert secret_key not in log_text
    assert private_query not in log_text

    # Also verify ungrounded output warning logs without secrets or raw query
    caplog.clear()
    monkeypatch.setattr(
        recommendation_service,
        "_call_llm_provider",
        lambda candidates, _intent: {c.venue.id: f"{c.venue.name} giảm 99%." for c in candidates},
    )
    with caplog.at_level(logging.WARNING, logger="app.recommendation_service"):
        resp_ug = client.post(
            "/api/recommendations",
            json={
                "consent_granted": True,
                "party_size": 4,
                "reserved_date": _future_non_monday_date(),
                "reserved_time": "19:00",
                "district": "Quận 1",
                "natural_query": private_query,
                "limit": 1,
            },
        )
    assert resp_ug.status_code == 200
    assert resp_ug.json()["fallback_reason"] == "llm_ungrounded_output"
    ug_log = "\n".join(r.getMessage() for r in caplog.records)
    assert "reason=llm_ungrounded_output" in ug_log
    assert "db_latency_ms=" in ug_log
    assert "llm_latency_ms=" in ug_log
    assert secret_key not in ug_log
    assert private_query not in ug_log


def test_f9_parse_intent_issue_254_vietnamese_budget_and_tomorrow():
    from app.schemas import RecommendationRequestIn

    tomorrow = (recommendation_service._now_vn().date() + timedelta(days=1)).isoformat()
    intent = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query="Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00 ngày mai, dưới 300.000 đ/người.",
        )
    )
    assert intent.cuisine == "Ẩm thực Việt"
    assert intent.district == "Quận 1"
    assert intent.party_size == 4
    assert intent.reserved_time == "19:00"
    assert intent.reserved_date == tomorrow
    assert intent.min_budget_vnd is None
    assert intent.max_budget_vnd == 300_000


def test_f9_extract_budget_vnd_full_currency_formats():
    assert recommendation_service._extract_budget_vnd("dưới 300.000 đ/người") == (None, 300_000)
    assert recommendation_service._extract_budget_vnd("200.000 - 400.000đ") == (200_000, 400_000)
    assert recommendation_service._extract_budget_vnd("trên 500.000 đồng") == (500_000, None)
    assert recommendation_service._extract_budget_vnd("tối đa 350,000 vnđ") == (None, 350_000)
    assert recommendation_service._extract_budget_vnd("dưới 300k") == (None, 300_000)


def test_f9_context_merges_follow_up_criteria_and_overrides_changed_fields():
    from app.schemas import RecommendationRequestIn

    tomorrow = (recommendation_service._now_vn().date() + timedelta(days=1)).isoformat()
    first = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query=(
                "Tìm quán Việt ở Quận 1 cho 4 người lúc 19:00 ngày mai, "
                "dưới 300.000 đ/người, có phòng riêng, dịp sinh nhật."
            ),
        )
    )
    assert first.district == "Quận 1"
    assert first.cuisine == "Ẩm thực Việt"
    assert first.party_size == 4
    assert first.reserved_time == "19:00"
    assert first.reserved_date == tomorrow
    assert first.max_budget_vnd == 300_000
    assert first.occasion == "Sinh nhật"
    assert "Phòng riêng" in first.amenities

    district_only = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query="Đổi sang Quận 3",
            context=first.model_dump(),
        )
    )
    assert district_only.district == "Quận 3"
    assert district_only.cuisine == "Ẩm thực Việt"
    assert district_only.party_size == 4
    assert district_only.reserved_time == "19:00"
    assert district_only.reserved_date == tomorrow
    assert district_only.max_budget_vnd == 300_000
    assert district_only.min_budget_vnd is None
    assert district_only.occasion == "Sinh nhật"
    assert district_only.amenities == first.amenities
    assert district_only.dish_keywords == []

    cheaper = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query="Dưới 200k thôi",
            context=district_only.model_dump(),
        )
    )
    assert cheaper.district == "Quận 3"
    assert cheaper.cuisine == "Ẩm thực Việt"
    assert cheaper.max_budget_vnd == 200_000
    assert cheaper.min_budget_vnd is None
    assert cheaper.amenities == first.amenities
    assert cheaper.dish_keywords == []

    overridden = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query="Tìm quán Nhật cho 2 người lúc 18:30 hôm nay",
            context=first.model_dump(),
        )
    )
    today = recommendation_service._now_vn().date().isoformat()
    assert overridden.district == "Quận 1"
    assert overridden.cuisine == "Nhật Bản"
    assert overridden.party_size == 2
    assert overridden.reserved_time == "18:30"
    assert overridden.reserved_date == today
    assert overridden.max_budget_vnd == 300_000
    assert overridden.occasion == "Sinh nhật"


def test_f9_context_ignores_past_date_and_expired_inherited_time():
    from app.schemas import RecommendationRequestIn

    today = recommendation_service._now_vn().date()
    yesterday = (today - timedelta(days=1)).isoformat()
    intent = recommendation_service._parse_intent(
        RecommendationRequestIn(
            consent_granted=True,
            natural_query="Đổi sang Quận 3",
            context={
                "party_size": 4,
                "reserved_date": yesterday,
                "reserved_time": "00:00",
                "district": "Quận 1",
                "cuisine": "Ẩm thực Việt",
            },
        )
    )
    assert intent.district == "Quận 3"
    assert intent.party_size == 4
    assert intent.reserved_date == today.isoformat()
    assert intent.reserved_time is None
    assert intent.cuisine == "Ẩm thực Việt"


def test_f9_api_accepts_context_and_merges_follow_up_turn():
    ensure_db_seeded()
    future_date = _future_non_monday_date()
    first_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "natural_query": "Tìm quán Việt cho 4 người lúc 19:00, dưới 300.000 đ/người",
            "reserved_date": future_date,
        },
    )
    assert first_resp.status_code == 200, first_resp.text
    first_intent = first_resp.json()["parsed_intent"]
    assert first_intent["district"] is None

    follow_resp = client.post(
        "/api/recommendations",
        json={
            "consent_granted": True,
            "natural_query": "Đổi sang Quận 3",
            "context": first_intent,
        },
    )
    assert follow_resp.status_code == 200, follow_resp.text
    follow_intent = follow_resp.json()["parsed_intent"]
    assert follow_intent["district"] == "Quận 3"
    assert follow_intent["cuisine"] == "Ẩm thực Việt"
    assert follow_intent["party_size"] == 4
    assert follow_intent["reserved_time"] == "19:00"
    assert follow_intent["reserved_date"] == future_date
    assert follow_intent["max_budget_vnd"] == 300_000
    assert follow_intent["dish_keywords"] == []

