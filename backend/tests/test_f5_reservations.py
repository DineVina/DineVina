import json
import os
import urllib.error
import urllib.request
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from app.auth import ActorContext
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import ReservationModel, UserModel
from app.reservations_service import (
    VN_TZ,
    _load_reservation_or_404,
    cancel_by_customer,
    create_reservation,
    partner_cancel,
    partner_check_in,
    partner_confirm,
    partner_no_show,
)
from app.schemas import ReservationCreateIn
from auth_helpers import bearer_headers, ensure_test_user
from fastapi import HTTPException
from fastapi.testclient import TestClient

client = TestClient(app)

ensure_db_seeded()
CUST_1 = bearer_headers("test-cust-1", "customer")
CUST_2 = bearer_headers("test-cust-2", "customer")
PARTNER_V1 = bearer_headers("test-partner-1", "partner_staff", ["v-hcmc-001"])
PARTNER_OTHER = bearer_headers("test-partner-other", "partner_staff", ["v-hcmc-002"])
ADMIN_HDR = bearer_headers("test-admin-1", "administrator")


@pytest.fixture(autouse=True)
def _clean_f5_test_rows() -> Iterator[None]:
    ensure_db_seeded()
    with SessionLocal() as db:
        db.query(ReservationModel).filter(
            ReservationModel.customer_id.like("test-%")
        ).delete(synchronize_session=False)
        db.commit()
    yield
    with SessionLocal() as db:
        db.query(ReservationModel).filter(
            ReservationModel.customer_id.like("test-%")
        ).delete(synchronize_session=False)
        db.commit()


def _future_date_str(days_ahead: int = 10) -> str:
    target = datetime.now(VN_TZ).date() + timedelta(days=days_ahead)
    if target.weekday() == 0:
        target += timedelta(days=1)
    return target.isoformat()


def _create_booking(
    headers: dict[str, str] | None = None,
    venue_id: str = "v-hcmc-001",
    reserved_date: str | None = None,
    reserved_time: str = "19:00",
    party_size: int = 4,
    idempotency_key: str | None = None,
) -> dict:
    payload = {
        "venue_id": venue_id,
        "reserved_date": reserved_date or _future_date_str(10),
        "reserved_time": reserved_time,
        "party_size": party_size,
        "customer_name": "Nguyễn Test",
        "customer_phone": "0909888777",
        "special_requests": "Gần cửa sổ",
    }
    if idempotency_key is not None:
        payload["idempotency_key"] = idempotency_key
    res = client.post(
        "/api/reservations",
        json=payload,
        headers=headers or CUST_1,
    )
    assert res.status_code in (200, 201), res.text
    return res.json()


def test_seeded_f5_demo_reservations_exist() -> None:
    res = client.get("/api/admin/reservations/support", headers=ADMIN_HDR)
    assert res.status_code == 200
    payload = res.json()
    assert payload["total"] >= 3
    codes = {item["reservation_code"] for item in payload["items"]}
    assert {"DV-F50001", "DV-F50002", "DV-F50003"}.issubset(codes)


def test_availability_lookup_and_unapproved_guardrail() -> None:
    target_date = _future_date_str(5)
    res_ok = client.get(
        "/api/venues/v-hcmc-001/availability",
        params={"date": target_date, "party_size": 4},
    )
    assert res_ok.status_code == 200
    data = res_ok.json()
    assert data["venue_id"] == "v-hcmc-001"
    assert len(data["slots"]) >= 10
    slot_1900 = next(s for s in data["slots"] if s["time"] == "19:00")
    assert slot_1900["status"].lower() == "available"
    assert slot_1900["total_capacity"] > 0
    assert slot_1900["remaining_capacity"] == slot_1900["total_capacity"]

    res_unapproved = client.get(
        "/api/venues/v-unapproved-001/availability",
        params={"date": target_date, "party_size": 2},
    )
    assert res_unapproved.status_code == 404


def test_availability_rejects_past_date_and_invalid_party_size() -> None:
    past_date = (datetime.now(VN_TZ).date() - timedelta(days=2)).isoformat()
    res_past = client.get(
        "/api/venues/v-hcmc-001/availability",
        params={"date": past_date, "party_size": 2},
    )
    assert res_past.status_code == 422

    res_large = client.get(
        "/api/venues/v-hcmc-004/availability",
        params={"date": _future_date_str(3), "party_size": 50},
    )
    assert res_large.status_code == 200 or res_large.status_code == 422


def test_customer_auth_and_role_isolation() -> None:
    res_anon = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-001",
            "reserved_date": _future_date_str(4),
            "reserved_time": "19:00",
            "party_size": 2,
            "customer_name": "Guest",
            "customer_phone": "0909111222",
        },
    )
    assert res_anon.status_code == 401

    res_wrong_role = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-001",
            "reserved_date": _future_date_str(4),
            "reserved_time": "19:00",
            "party_size": 2,
            "customer_name": "Partner",
            "customer_phone": "0909111222",
        },
        headers=PARTNER_V1,
    )
    assert res_wrong_role.status_code == 403


@pytest.mark.parametrize(
    ("venue_id", "expected_status"),
    [("v-hcmc-001", 409), ("v-hcmc-002", 201)],
)
def test_reservation_respects_closed_days(venue_id: str, expected_status: int) -> None:
    today = datetime.now(VN_TZ).date()
    monday = today + timedelta(days=(7 - today.weekday()) % 7 or 7)
    response = client.post(
        "/api/reservations",
        headers=CUST_1,
        json={
            "venue_id": venue_id,
            "reserved_date": monday.isoformat(),
            "reserved_time": "19:00",
            "party_size": 2,
            "customer_name": "Nguyễn Test",
            "customer_phone": "0909888777",
        },
    )
    assert response.status_code == expected_status, response.text
    if expected_status == 409:
        assert response.json()["detail"]["code"] == "VENUE_CLOSED"


def test_create_reservation_holds_capacity_and_supports_idempotency() -> None:
    target_date = _future_date_str(6)
    if date.fromisoformat(target_date).weekday() == 0:  # F7 fixture closes on Mondays.
        target_date = _future_date_str(7)
    idem = f"idem-{uuid4().hex[:8]}"
    res1 = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-001",
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 10,
            "customer_name": "Nguyễn Test",
            "customer_phone": "0909888777",
            "idempotency_key": idem,
        },
        headers=CUST_1,
    )
    assert res1.status_code == 201
    created = res1.json()
    assert created["status"] == "Pending confirmation"
    assert len(created["status_history"]) == 1
    assert created["status_history"][0]["reason"] == "Khách đã gửi yêu cầu đặt bàn."

    res2 = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-001",
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 10,
            "customer_name": "Nguyễn Test",
            "customer_phone": "0909888777",
            "idempotency_key": idem,
        },
        headers=CUST_1,
    )
    assert res2.status_code == 200
    assert res2.json()["id"] == created["id"]

    avail = client.get(
        "/api/venues/v-hcmc-001/availability",
        params={"date": target_date, "party_size": 4},
    ).json()
    slot_1900 = next(s for s in avail["slots"] if s["time"] == "19:00")
    assert slot_1900["remaining_capacity"] == slot_1900["total_capacity"] - 10


def test_full_slot_rejects_with_409_and_adjacent_suggestions() -> None:
    target_date = _future_date_str(7)
    # v-hcmc-008 default F7 slot capacity = min(50, 40) = 40; fill 36 seats on 19:00
    _create_booking(
        venue_id="v-hcmc-008",
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=36,
    )
    res_full = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-008",
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 10,
            "customer_name": "Nguyễn Overflow",
            "customer_phone": "0909000111",
        },
        headers=CUST_2,
    )
    assert res_full.status_code == 409
    detail = res_full.json()["detail"]
    assert detail["code"] == "SLOT_FULL"
    assert "18:30" in detail["suggested_slots"]
    assert "19:30" in detail["suggested_slots"]


def test_customer_track_ownership_isolation() -> None:
    created = _create_booking(headers=CUST_1, reserved_date=_future_date_str(8))
    res_list = client.get("/api/reservations", headers=CUST_1)
    assert res_list.status_code == 200
    assert any(item["id"] == created["id"] for item in res_list.json()["items"])

    res_other = client.get(
        f"/api/reservations/{created['id']}", headers=CUST_2
    )
    assert res_other.status_code == 403


def test_partner_confirm_and_decline_with_mandatory_reason_and_ownership() -> None:
    booking = _create_booking(headers=CUST_1, reserved_date=_future_date_str(9))

    res_wrong_venue = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm",
        headers=PARTNER_OTHER,
    )
    assert res_wrong_venue.status_code == 403

    res_confirm = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm",
        headers=PARTNER_V1,
    )
    assert res_confirm.status_code == 200
    assert res_confirm.json()["status"] == "Confirmed"
    assert len(res_confirm.json()["status_history"]) == 2
    assert res_confirm.json()["status_history"][-1]["reason"] == (
        "Nhà hàng đã kiểm tra lại chỗ trống và xác nhận đặt bàn."
    )

    booking2 = _create_booking(
        headers=CUST_2,
        reserved_date=_future_date_str(9),
        reserved_time="19:30",
    )
    res_blank_reason = client.post(
        f"/api/partner/reservations/{booking2['id']}/decline",
        json={"reason": "   "},
        headers=PARTNER_V1,
    )
    assert res_blank_reason.status_code == 422

    res_decline = client.post(
        f"/api/partner/reservations/{booking2['id']}/decline",
        json={"reason": "Hết bàn khu vực phòng lạnh"},
        headers=PARTNER_V1,
    )
    assert res_decline.status_code == 200
    assert res_decline.json()["status"] == "Declined"


def _p06_current_booking(booking: dict) -> dict:
    response = client.get(f"/api/reservations/{booking['id']}", headers=CUST_1)
    assert response.status_code == 200
    return response.json()


def _p06_remaining_capacity(booking: dict) -> int:
    response = client.get(
        f"/api/venues/{booking['venue_id']}/availability",
        params={"date": booking["reserved_date"], "party_size": 1},
    )
    assert response.status_code == 200
    return next(
        slot["remaining_capacity"]
        for slot in response.json()["slots"]
        if slot["time"] == booking["reserved_time"]
    )


def test_p06_05_wrong_venue_cannot_confirm_or_change_history() -> None:
    booking = _create_booking()
    response = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_OTHER
    )
    assert response.status_code == 403
    current = _p06_current_booking(booking)
    assert current["status"] == booking["status"]
    assert current["status_history"] == booking["status_history"]


def test_p06_06_expired_confirmation_releases_held_seats() -> None:
    booking = _create_booking()
    held_capacity = _p06_remaining_capacity(booking)
    with SessionLocal() as db:
        row = db.get(ReservationModel, booking["id"])
        row.response_deadline = datetime.now(UTC) - timedelta(minutes=1)
        db.commit()

    response = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_V1
    )
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "RESERVATION_EXPIRED"
    current = _p06_current_booking(booking)
    assert current["status"] == "Expired"
    assert [entry["to_state"] for entry in current["status_history"]] == [
        "Pending confirmation", "Expired",
    ]
    assert _p06_remaining_capacity(booking) == held_capacity + booking["party_size"]


def test_p06_07_second_decision_preserves_first_decision() -> None:
    booking = _create_booking()
    url = f"/api/partner/reservations/{booking['id']}"
    confirmed = client.post(f"{url}/confirm", headers=PARTNER_V1)
    assert confirmed.status_code == 200
    declined = client.post(
        f"{url}/decline", headers=PARTNER_V1, json={"reason": "No tables"}
    )
    assert declined.status_code == 409
    assert declined.json()["detail"]["code"] == "INVALID_STATE_TRANSITION"
    current = _p06_current_booking(booking)
    assert current["status"] == "Confirmed"
    assert [entry["to_state"] for entry in current["status_history"]] == [
        "Pending confirmation", "Confirmed",
    ]


def test_p06_08_decline_restores_exact_party_size() -> None:
    booking = _create_booking(party_size=3)
    held_capacity = _p06_remaining_capacity(booking)
    response = client.post(
        f"/api/partner/reservations/{booking['id']}/decline",
        json={"reason": "No tables"},
        headers=PARTNER_V1,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "Declined"
    assert _p06_remaining_capacity(booking) == held_capacity + 3


def test_p06_10_competing_decisions_record_only_the_winner() -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.database import engine

    if engine.dialect.name != "postgresql":
        pytest.skip("PostgreSQL row locking required")
    booking = _create_booking()
    url = f"/api/partner/reservations/{booking['id']}"
    barrier = Barrier(2)

    def decide(action: str):
        with TestClient(app) as concurrent_client:
            payload = {"json": {"reason": "No tables"}} if action == "decline" else {}
            barrier.wait(timeout=10)
            return concurrent_client.post(f"{url}/{action}", headers=PARTNER_V1, **payload)

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(decide, ("confirm", "decline")))

    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = next(response.json()["status"] for response in responses if response.is_success)
    loser = next(response for response in responses if response.status_code == 409)
    assert loser.json()["detail"]["code"] == "INVALID_STATE_TRANSITION"
    assert winner in {"Confirmed", "Declined"}
    current = _p06_current_booking(booking)
    assert current["status"] == winner
    assert [entry["to_state"] for entry in current["status_history"]] == [
        "Pending confirmation", winner,
    ]


def test_customer_cancel_2h_cutoff_and_hotline_fallback() -> None:
    target_date = _future_date_str(12)
    booking = _create_booking(
        headers=CUST_1, reserved_date=target_date, reserved_time="19:00"
    )
    res_c = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm",
        headers=PARTNER_V1,
    )
    assert res_c.status_code == 200

    reserved_dt = datetime.fromisoformat(f"{target_date}T19:00:00+07:00")
    customer_actor = ActorContext("test-cust-1", "customer", frozenset())

    with SessionLocal() as db:
        with pytest.raises(HTTPException) as late_exc:
            cancel_by_customer(
                db,
                customer_actor,
                booking["id"],
                "Kẹt xe đột xuất",
                now=reserved_dt - timedelta(minutes=119),
            )
        late_detail: Any = late_exc.value.detail
        assert late_exc.value.status_code == 409
        assert late_detail["code"] == "CANCELLATION_CUTOFF_PASSED"
        assert late_detail["venue_hotline"]

        ok_out = cancel_by_customer(
            db,
            customer_actor,
            booking["id"],
            "Thay đổi lịch họp",
            now=reserved_dt - timedelta(minutes=121),
        )
        assert ok_out.status == "Cancelled by customer"


def test_partner_60m_expiry_and_operational_cancel() -> None:
    target_date = _future_date_str(14)
    stale_booking = _create_booking(
        headers=CUST_1, reserved_date=target_date, reserved_time="18:00"
    )
    partner_actor = ActorContext(
        "test-partner-1", "partner_staff", frozenset({"v-hcmc-001"})
    )
    with SessionLocal() as db:
        with pytest.raises(HTTPException) as exp_exc:
            partner_confirm(
                db,
                partner_actor,
                stale_booking["id"],
                now=datetime.now(VN_TZ) + timedelta(minutes=61),
            )
        exp_detail: Any = exp_exc.value.detail
        assert exp_exc.value.status_code == 409
        assert exp_detail["code"] == "RESERVATION_EXPIRED"

    refreshed = client.get(
        f"/api/reservations/{stale_booking['id']}", headers=CUST_1
    ).json()
    assert refreshed["status"] == "Expired"
    assert refreshed["status_history"][-1]["reason"] == (
        "Đã hết thời hạn phản hồi của nhà hàng."
    )

    op_booking = _create_booking(
        headers=CUST_1, reserved_date=target_date, reserved_time="19:00"
    )
    client.post(
        f"/api/partner/reservations/{op_booking['id']}/confirm",
        headers=PARTNER_V1,
    )
    res_op_cancel = client.post(
        f"/api/partner/reservations/{op_booking['id']}/cancel",
        json={"reason": "Bảo trì điện khẩn cấp"},
        headers=PARTNER_V1,
    )
    assert res_op_cancel.status_code == 200
    assert res_op_cancel.json()["status"] == "Cancelled by restaurant"


def test_partner_checkin_and_30m_no_show_grace_and_admin_support() -> None:
    target_date = _future_date_str(15)
    b1 = _create_booking(
        headers=CUST_1, reserved_date=target_date, reserved_time="19:00"
    )
    b2 = _create_booking(
        headers=CUST_2, reserved_date=target_date, reserved_time="19:30"
    )
    client.post(
        f"/api/partner/reservations/{b1['id']}/confirm", headers=PARTNER_V1
    )
    client.post(
        f"/api/partner/reservations/{b2['id']}/confirm", headers=PARTNER_V1
    )

    partner_actor = ActorContext(
        "test-partner-1", "partner_staff", frozenset({"v-hcmc-001"})
    )
    dt_b1 = datetime.fromisoformat(f"{target_date}T19:00:00+07:00")
    dt_b2 = datetime.fromisoformat(f"{target_date}T19:30:00+07:00")

    with SessionLocal() as db:
        completed = partner_check_in(db, partner_actor, b1["id"], now=dt_b1)
        assert completed.status == "Completed"
        assert completed.status_history[-1].reason == "Nhà hàng đã xác nhận khách đến nhận bàn."

        with pytest.raises(HTTPException) as early_ns:
            partner_no_show(
                db,
                partner_actor,
                b2["id"],
                "Too early",
                now=dt_b2 + timedelta(minutes=25),
            )
        assert early_ns.value.status_code == 409

        no_show = partner_no_show(
            db,
            partner_actor,
            b2["id"],
            "",
            now=dt_b2 + timedelta(minutes=31),
        )
        assert no_show.status == "No-show"
        assert no_show.status_history[-1].reason == "Khách không đến trong thời gian chờ 30 phút."

    res_admin_forbidden = client.get(
        f"/api/admin/reservations/{b1['id']}", headers=CUST_1
    )
    assert res_admin_forbidden.status_code == 403

    res_admin = client.get(
        f"/api/admin/reservations/{b1['id']}", headers=ADMIN_HDR
    )
    assert res_admin.status_code == 200
    history_states = [
        h["to_state"] for h in res_admin.json()["status_history"]
    ]
    assert history_states == [
        "Pending confirmation",
        "Confirmed",
        "Completed",
    ]


def test_partner_queue_list_filters_and_ownership_guardrail() -> None:
    d1 = _future_date_str(16)
    d2 = _future_date_str(17)
    b1 = _create_booking(
        headers=CUST_1, reserved_date=d1, reserved_time="19:00", party_size=2
    )
    b2 = _create_booking(
        headers=CUST_2, reserved_date=d2, reserved_time="19:30", party_size=3
    )
    client.post(
        f"/api/partner/reservations/{b1['id']}/confirm", headers=PARTNER_V1
    )

    res_all = client.get("/api/partner/reservations", headers=PARTNER_V1)
    assert res_all.status_code == 200
    returned_ids = {item["id"] for item in res_all.json()["items"]}
    assert {b1["id"], b2["id"]}.issubset(returned_ids)

    res_filtered = client.get(
        "/api/partner/reservations",
        params={"status": "Confirmed", "reserved_date": d1},
        headers=PARTNER_V1,
    )
    assert res_filtered.status_code == 200
    assert [i["id"] for i in res_filtered.json()["items"]] == [b1["id"]]

    res_wrong_venue = client.get(
        "/api/partner/reservations",
        params={"venue_id": "v-hcmc-002"},
        headers=PARTNER_V1,
    )
    assert res_wrong_venue.status_code == 403

    res_cust_forbidden = client.get("/api/partner/reservations", headers=CUST_1)
    assert res_cust_forbidden.status_code == 403


def test_overlapping_capacity_and_release_on_decline() -> None:
    target_date = _future_date_str(18)
    # v-hcmc-008 default F7 slot capacity = min(50, 40) = 40
    b1 = _create_booking(
        headers=CUST_1,
        venue_id="v-hcmc-008",
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=25,
    )
    _create_booking(
        headers=CUST_2,
        venue_id="v-hcmc-008",
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=15,
    )

    res_overflow = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-008",
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 1,
            "customer_name": "Late Guest",
            "customer_phone": "0909333444",
        },
        headers=CUST_1,
    )
    assert res_overflow.status_code == 409

    partner_v8 = bearer_headers("test-partner-8", "partner_staff", ["v-hcmc-008"])
    res_decline = client.post(
        f"/api/partner/reservations/{b1['id']}/decline",
        json={"reason": "Khách đổi ngày"},
        headers=partner_v8,
    )
    assert res_decline.status_code == 200

    res_after_release = client.post(
        "/api/reservations",
        json={
            "venue_id": "v-hcmc-008",
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 10,
            "customer_name": "New Guest",
            "customer_phone": "0909333555",
        },
        headers=CUST_1,
    )
    assert res_after_release.status_code == 201


def test_supabase_reservations_table_reachability() -> None:
    env_path = Path(__file__).resolve().parents[2] / ".env"
    env_vars: dict[str, str] = {}
    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", maxsplit=1)
                env_vars[k.strip()] = v.strip().strip('"').strip("'")

    url = (os.getenv("SUPABASE_URL") or env_vars.get("SUPABASE_URL") or "").rstrip(
        "/"
    )
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or env_vars.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.getenv("SUPABASE_ANON_KEY")
        or env_vars.get("SUPABASE_ANON_KEY")
    )
    if not url or not key:
        pytest.skip("Supabase credentials (.env) not configured.")

    req = urllib.request.Request(
        f"{url}/rest/v1/reservations?select=id,venue_id,status&limit=5",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            assert resp.status == 200
            rows = json.loads(resp.read().decode("utf-8"))
            assert isinstance(rows, list)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        pytest.skip(f"Supabase network unavailable: {exc}")


@pytest.fixture
def verified_contact(monkeypatch: pytest.MonkeyPatch) -> str:
    from app.email_verification import issue_verification, verify_email

    tokens: list[str] = []
    monkeypatch.setattr(
        'app.email_verification._send_verification_email',
        lambda _user, token: tokens.append(token),
    )
    with SessionLocal() as db:
        user = db.get(UserModel, 'test-cust-1')
        user.status = 'pending_verification'
        issue_verification(db, user)
        verify_email(db, tokens[0])
        return user.email


def test_partner_cancel_queues_email_and_retries(
    monkeypatch: pytest.MonkeyPatch, verified_contact: str
) -> None:
    from app.cancellation_email import process_one
    from app.models import CancellationEmailModel

    payload = {
        "venue_id": "v-hcmc-001", "reserved_date": _future_date_str(20),
        "reserved_time": "19:00", "party_size": 2,
        "customer_name": "Khách Test", "customer_phone": "0909888777",
        "customer_email": verified_contact.upper(),
    }
    response = client.post('/api/reservations', json=payload, headers=CUST_1)
    assert response.status_code == 201
    reservation_id = response.json()['id']
    assert client.post(f'/api/partner/reservations/{reservation_id}/confirm', headers=PARTNER_V1).status_code == 200
    url = f'/api/partner/reservations/{reservation_id}/cancel'
    data = {'reason': 'Xin lỗi vì sự cố điện', 'partner_name': 'Chủ quán An'}
    assert client.post(url, json=data, headers=PARTNER_OTHER).status_code == 403
    with SessionLocal() as db:
        assert db.get(CancellationEmailModel, reservation_id) is None
    assert client.post(url, json=data, headers=PARTNER_V1).status_code == 200
    assert client.post(url, json=data, headers=PARTNER_V1).status_code == 409
    with SessionLocal() as db:
        item = db.get(CancellationEmailModel, reservation_id)
        assert item is not None
        assert (item.recipient, item.partner_name, item.message) == (
            verified_contact, 'Chủ quán An', 'Xin lỗi vì sự cố điện'
        )
        history = db.get(ReservationModel, reservation_id).status_history
        cancelled_at = next(h.created_at for h in history if h.to_state == 'Cancelled by restaurant')
        if cancelled_at.tzinfo is None:
            cancelled_at = cancelled_at.replace(tzinfo=UTC)
        cancellation_time = cancelled_at.astimezone(VN_TZ).strftime('%H:%M ngày %d/%m/%Y')
    monkeypatch.setenv('CANCELLATION_EMAIL_ENABLED', 'true')
    monkeypatch.setenv('DINEVINA_PUBLIC_URL', 'https://dinevina.example')
    monkeypatch.setenv('SMTP_FROM', 'DineVina <sender@example.test>')
    messages = []

    def fail(_message: Any) -> None:
        raise OSError('SMTP unavailable')

    monkeypatch.setattr('app.cancellation_email.send_message', fail)
    assert process_one()
    with SessionLocal() as db:
        item = db.get(CancellationEmailModel, reservation_id)
        assert item.status == 'pending'
        assert item.attempts == 1
        item.next_attempt_at = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()
    monkeypatch.setattr('app.cancellation_email.send_message', messages.append)
    assert process_one()
    assert messages[0]['To'] == verified_contact
    assert 'Chủ quán An' in messages[0].get_content()
    assert 'Xin lỗi vì sự cố điện' in messages[0].get_content()
    assert f'Thời gian hủy: {cancellation_time} (giờ Việt Nam).' in messages[0].get_content()
    assert f"Giờ đặt bàn: 19:00 ngày {payload['reserved_date']}." in messages[0].get_content()
    assert 'https://dinevina.example/' in messages[0].get_content()
    with SessionLocal() as db:
        item = db.get(CancellationEmailModel, reservation_id)
        assert item.status == 'sent'
        assert item.attempts == 2
        db.delete(item)
        db.commit()


def test_smtp_uses_starttls_and_shared_sender(monkeypatch: pytest.MonkeyPatch) -> None:
    from email.message import EmailMessage

    from app.cancellation_email import process_one, send_message

    monkeypatch.delenv('CANCELLATION_EMAIL_ENABLED', raising=False)
    assert not process_one()
    monkeypatch.setenv('SMTP_USERNAME', 'sender@example.test')
    monkeypatch.setenv('SMTP_PASSWORD', 'test-only-password')
    calls: list[str] = []

    class FakeSMTP:
        def __init__(self, host: str, port: int, timeout: int) -> None:
            assert (host, port, timeout) == ('smtp.gmail.com', 587, 20)
        def __enter__(self):
            return self
        def __exit__(self, *args: object) -> None:
            pass
        def ehlo(self) -> None:
            calls.append('ehlo')
        def starttls(self, *, context: Any) -> None:
            assert context is not None
            calls.append('starttls')
        def login(self, username: str, password: str) -> None:
            assert (username, password) == ('sender@example.test', 'test-only-password')
            calls.append('login')
        def send_message(self, message: EmailMessage) -> None:
            assert message['To'] == 'guest@example.test'
            calls.append('send')

    monkeypatch.setattr('app.smtp_delivery.smtplib.SMTP', FakeSMTP)
    message = EmailMessage()
    message['From'] = 'sender@example.test'
    message['To'] = 'guest@example.test'
    message.set_content('test')
    send_message(message)
    assert calls == ['ehlo', 'starttls', 'ehlo', 'login', 'send']


def test_cancellation_email_requires_partner_session_for_owned_venue(verified_contact: str) -> None:
    from app.auth import issue_session_token
    from app.models import CancellationEmailModel

    booking = _create_booking(reserved_date=_future_date_str(22))
    with SessionLocal() as db:
        row = db.get(ReservationModel, booking['id'])
        row.customer_email = verified_contact
        db.commit()
    assert client.post(
        f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_V1
    ).status_code == 200
    ensure_test_user('test-cust-1', 'customer')
    ensure_test_user('test-foreign', 'partner_staff', ['v-hcmc-002'])
    ensure_test_user('test-owner', 'partner_staff', ['v-hcmc-001'])
    customer, _ = issue_session_token('test-cust-1', 'customer')
    foreign, _ = issue_session_token('test-foreign', 'partner_staff', ['v-hcmc-002'])
    owner, _ = issue_session_token('test-owner', 'partner_staff', ['v-hcmc-001'])
    url = f"/api/partner/reservations/{booking['id']}/cancel"
    payload = {'reason': 'Nhà hàng tạm đóng cửa', 'partner_name': 'Chủ quán An'}
    for token in (customer, foreign):
        response = client.post(url, json=payload, headers={'Authorization': f'Bearer {token}'})
        assert response.status_code == 403
    with SessionLocal() as db:
        assert db.get(CancellationEmailModel, booking['id']) is None
    assert client.post(
        url,
        json=payload,
        headers={'X-User-Id': 'spoof', 'X-User-Role': 'partner_staff', 'X-Partner-Venues': 'v-hcmc-001'},
    ).status_code == 401
    assert client.post(url, json=payload, headers={'Authorization': f'Bearer {owner}'}).status_code == 200
    with SessionLocal() as db:
        queued = db.get(CancellationEmailModel, booking['id'])
        assert queued is not None
        assert queued.recipient == verified_contact
        db.delete(queued)
        db.commit()


def test_concurrent_partner_cancellations_queue_one_email(verified_contact: str) -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.database import engine
    from app.models import CancellationEmailModel

    if engine.dialect.name != 'postgresql':
        pytest.skip('PostgreSQL row locking required')
    booking = _create_booking(reserved_date=_future_date_str(24))
    with SessionLocal() as db:
        row = db.get(ReservationModel, booking['id'])
        row.customer_email = verified_contact
        db.commit()
    assert client.post(
        f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_V1
    ).status_code == 200
    barrier = Barrier(2)

    def cancel() -> int:
        with TestClient(app) as concurrent_client:
            barrier.wait(timeout=10)
            return concurrent_client.post(
                f"/api/partner/reservations/{booking['id']}/cancel",
                json={'reason': 'Bảo trì', 'partner_name': 'Chủ quán'},
                headers=PARTNER_V1,
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(lambda _: cancel(), range(2))) == [200, 409]
    with SessionLocal() as db:
        assert db.query(CancellationEmailModel).filter_by(reservation_id=booking['id']).count() == 1


@pytest.mark.parametrize('contact_kind', ['absent', 'different', 'unverified'])
def test_partner_cancel_skips_unverified_contact(
    contact_kind: str, verified_contact: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.email_verification import issue_verification
    from app.models import CancellationEmailModel

    booking = _create_booking(reserved_date=_future_date_str(25))
    contacts = {'absent': None, 'different': 'other@example.test', 'unverified': verified_contact}
    with SessionLocal() as db:
        db.get(ReservationModel, booking['id']).customer_email = contacts[contact_kind]
        if contact_kind == 'unverified':
            # A resent token remains unused even after manual activation.
            user = db.get(UserModel, 'test-cust-1')
            monkeypatch.setattr('app.email_verification._send_verification_email', lambda *_: None)
            issue_verification(db, user)
        db.commit()
    url = f"/api/partner/reservations/{booking['id']}"
    assert client.post(f'{url}/confirm', headers=PARTNER_V1).status_code == 200
    response = client.post(f'{url}/cancel', headers=PARTNER_V1, json={
        'reason': 'Bảo trì', 'partner_name': 'Chủ quán',
    })
    assert response.status_code == 200
    assert response.json()['status'] == 'Cancelled by restaurant'
    with SessionLocal() as db:
        assert db.get(CancellationEmailModel, booking['id']) is None


def test_worker_never_sends_legacy_pending_mail(
    verified_contact: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.cancellation_email import process_one
    from app.models import CancellationEmailModel

    booking = _create_booking(reserved_date=_future_date_str(27))
    with SessionLocal() as db:
        db.get(ReservationModel, booking['id']).customer_email = verified_contact
        db.add(CancellationEmailModel(
            reservation_id=booking['id'], recipient=verified_contact,
            partner_name='Chủ quán', message='Thông báo cũ',
            status='pending', next_attempt_at=datetime.now(UTC) - timedelta(minutes=2),
        ))
        db.commit()
    monkeypatch.setenv('CANCELLATION_EMAIL_ENABLED', 'true')
    messages: list[Any] = []
    monkeypatch.setattr('app.cancellation_email.send_message', messages.append)
    assert process_one()
    assert messages == []
    with SessionLocal() as db:
        row = db.get(CancellationEmailModel, booking['id'])
        assert (row.status, row.attempts) == ('failed', 0)
        db.delete(row)
        db.commit()


def test_create_reservation_recovers_from_idempotency_integrity_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    target_date = _future_date_str(15)
    idem_key = f"idem-race-{uuid4().hex[:8]}"
    original = _create_booking(
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=2,
        idempotency_key=idem_key,
    )

    cust_actor = ActorContext("test-cust-1", "customer", frozenset())
    payload = ReservationCreateIn(
        venue_id="v-hcmc-001",
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=2,
        customer_name="Nguyễn Test",
        customer_phone="0909888777",
        special_requests="Gần cửa sổ",
        idempotency_key=idem_key,
    )

    with SessionLocal() as db:
        orig_query = db.query
        skipped_first_lookup = False

        class _MissFirstQuery:
            def __init__(self, inner: Any) -> None:
                self._inner = inner

            def options(self, *args: Any, **kwargs: Any) -> "_MissFirstQuery":
                self._inner = self._inner.options(*args, **kwargs)
                return self

            def filter(self, *args: Any, **kwargs: Any) -> "_MissFirstQuery":
                self._inner = self._inner.filter(*args, **kwargs)
                return self

            def first(self) -> Any:
                nonlocal skipped_first_lookup
                if not skipped_first_lookup:
                    skipped_first_lookup = True
                    return None
                return self._inner.first()

        def _racing_query(*entities: Any, **kwargs: Any) -> Any:
            q = orig_query(*entities, **kwargs)
            if not skipped_first_lookup and entities == (ReservationModel,):
                return _MissFirstQuery(q)
            return q

        monkeypatch.setattr(db, "query", _racing_query)

        recovered, created = create_reservation(db, cust_actor, payload)
        assert skipped_first_lookup is True
        assert created is False
        assert recovered.id == original["id"]
        assert recovered.reservation_code == original["reservation_code"]

        count = (
            db.query(ReservationModel)
            .filter(
                ReservationModel.customer_id == "test-cust-1",
                ReservationModel.idempotency_key == idem_key,
            )
            .count()
        )
        assert count == 1


def test_partner_cancel_rejected_after_arrival_grace_period() -> None:
    target_date = _future_date_str(16)
    booking = _create_booking(
        reserved_date=target_date,
        reserved_time="19:00",
        party_size=2,
    )
    confirm_res = client.post(
        f"/api/partner/reservations/{booking['id']}/confirm",
        headers=PARTNER_V1,
    )
    assert confirm_res.status_code == 200

    partner_actor = ActorContext(
        "test-partner-1", "partner_staff", frozenset({"v-hcmc-001"})
    )
    reserved_dt = datetime.fromisoformat(f"{target_date}T19:00:00+07:00")

    with SessionLocal() as db:
        with pytest.raises(HTTPException) as exc_info:
            partner_cancel(
                db,
                partner_actor,
                booking["id"],
                "Late operational cancellation",
                now=reserved_dt + timedelta(minutes=31),
            )
        assert exc_info.value.status_code == 409
        assert exc_info.value.detail["code"] == "PARTNER_CANCEL_WINDOW_PASSED"

        still_confirmed = db.get(ReservationModel, booking["id"])
        assert still_confirmed is not None
        assert still_confirmed.status == "Confirmed"

        cancelled = partner_cancel(
            db,
            partner_actor,
            booking["id"],
            "Operational cancel at grace boundary",
            now=reserved_dt + timedelta(minutes=30),
        )
        assert cancelled.status == "Cancelled by restaurant"


def test_load_reservation_lock_row_applies_for_update_on_postgresql() -> None:
    from types import SimpleNamespace

    booking = _create_booking(reserved_date=_future_date_str(17))

    # Real SQLite session: lock_row=True works cleanly without dialect error
    with SessionLocal() as db:
        loaded = _load_reservation_or_404(db, booking["id"], lock_row=True)
        assert loaded.id == booking["id"]

    # Simulated PostgreSQL session: verifies with_for_update() is applied iff lock_row=True
    for_update_calls: list[bool] = []
    sentinel = SimpleNamespace(id=booking["id"])

    class _FakeQuery:
        def options(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
            return self

        def filter(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
            return self

        def with_for_update(self) -> "_FakeQuery":
            for_update_calls.append(True)
            return self

        def first(self) -> Any:
            return sentinel

    fake_pg_db: Any = SimpleNamespace(
        bind=SimpleNamespace(dialect=SimpleNamespace(name="postgresql")),
        query=lambda *_args, **_kwargs: _FakeQuery(),
    )

    assert _load_reservation_or_404(fake_pg_db, booking["id"], lock_row=False) is sentinel
    assert for_update_calls == []

    assert _load_reservation_or_404(fake_pg_db, booking["id"], lock_row=True) is sentinel
    assert for_update_calls == [True]


def test_withdraw_pending_ownership_capacity_history_and_partner_actions() -> None:
    booking = _create_booking(party_size=3)
    url = f"/api/reservations/{booking['id']}/cancel"
    payload = {"reason": "Đổi kế hoạch", "expected_status": "Pending confirmation"}
    held = _p06_remaining_capacity(booking)
    assert client.post(url, headers=CUST_2, json=payload).status_code == 403
    current = _p06_current_booking(booking)
    assert current["status"] == "Pending confirmation"
    assert current["status_history"] == booking["status_history"]
    assert client.post(url, headers=CUST_1, json={"reason": "Legacy client"}).status_code == 409
    response = client.post(url, headers=CUST_1, json=payload)
    assert response.status_code == 200
    assert response.json()["status"] == "Cancelled by customer"
    assert _p06_remaining_capacity(booking) == held + 3
    assert client.post(url, headers=CUST_1, json=payload).status_code == 409
    for action in ("confirm", "decline"):
        response = client.post(
            f"/api/partner/reservations/{booking['id']}/{action}",
            headers=PARTNER_V1, json={"reason": "Không còn bàn"},
        )
        assert response.status_code == 409
    queue = client.get('/api/partner/reservations', headers=PARTNER_V1).json()
    item = next(item for item in queue['items'] if item['id'] == booking['id'])
    assert [(h['from_state'], h['to_state']) for h in item['status_history']][-1] == (
        'Pending confirmation', 'Cancelled by customer'
    )
    assert len(item['status_history']) == 2


@pytest.mark.parametrize("offset, expected", [(-1, "Cancelled by customer"), (0, "Expired"), (1, "Expired")])
def test_withdraw_deadline_boundary(offset: int, expected: str) -> None:
    booking = _create_booking()
    deadline = datetime.fromisoformat(booking['response_deadline'])
    customer = ActorContext("test-cust-1", "customer", frozenset())
    with SessionLocal() as db:
        if expected == 'Expired':
            with pytest.raises(HTTPException) as exc:
                cancel_by_customer(db, customer, booking['id'], 'Đổi lịch',
                    now=deadline + timedelta(microseconds=offset), expected_status='Pending confirmation')
            assert exc.value.status_code == 409
        else:
            result = cancel_by_customer(db, customer, booking['id'], 'Đổi lịch',
                now=deadline + timedelta(microseconds=offset), expected_status='Pending confirmation')
            assert result.status == expected
    current = _p06_current_booking(booking)
    assert current['status'] == expected
    assert [entry['to_state'] for entry in current['status_history']] == [
        'Pending confirmation', expected,
    ]


def test_withdraw_rejects_if_partner_confirmed_first() -> None:
    booking = _create_booking()
    assert client.post(f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_V1).status_code == 200
    response = client.post(f"/api/reservations/{booking['id']}/cancel", headers=CUST_1,
        json={'reason': 'Đổi lịch', 'expected_status': 'Pending confirmation'})
    assert response.status_code == 409
    assert _p06_current_booking(booking)['status'] == 'Confirmed'


def test_withdraw_and_expiry_concurrent_postgres() -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.availability_service import expire_due_reservations
    from app.database import engine

    if engine.dialect.name != 'postgresql':
        pytest.skip('PostgreSQL row locking required')
    booking = _create_booking()
    deadline = datetime.fromisoformat(booking['response_deadline'])
    barrier = Barrier(2)
    customer = ActorContext('test-cust-1', 'customer', frozenset())

    def withdraw():
        with SessionLocal() as db:
            barrier.wait(timeout=10)
            try:
                return cancel_by_customer(db, customer, booking['id'], 'Đổi lịch',
                    now=deadline - timedelta(microseconds=1), expected_status='Pending confirmation').status
            except HTTPException as exc:
                assert exc.status_code == 409
                return 'lost'

    def expire():
        with SessionLocal() as db:
            barrier.wait(timeout=10)
            return expire_due_reservations(db, booking['venue_id'], now=deadline)

    with ThreadPoolExecutor(max_workers=2) as pool:
        a, b = pool.submit(withdraw), pool.submit(expire)
        withdrawal, expired = a.result(timeout=20), b.result(timeout=20)
    current = _p06_current_booking(booking)
    assert (withdrawal, current['status']) in [
        ('lost', 'Expired'), ('Cancelled by customer', 'Cancelled by customer')
    ]
    if withdrawal == 'lost':
        assert expired >= 1
    assert len(current['status_history']) == 2


def test_withdraw_and_confirm_concurrent_postgres() -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.database import engine

    if engine.dialect.name != 'postgresql':
        pytest.skip('PostgreSQL row locking required')
    booking = _create_booking()
    barrier = Barrier(2)

    def decide(action: str):
        with TestClient(app) as concurrent_client:
            barrier.wait(timeout=10)
            if action == 'withdraw':
                return concurrent_client.post(
                    f"/api/reservations/{booking['id']}/cancel", headers=CUST_1,
                    json={'reason': 'Đổi lịch', 'expected_status': 'Pending confirmation'},
                )
            return concurrent_client.post(
                f"/api/partner/reservations/{booking['id']}/confirm", headers=PARTNER_V1,
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(decide, ('withdraw', 'confirm')))
    assert sorted(response.status_code for response in responses) == [200, 409]
    current = _p06_current_booking(booking)
    assert current['status'] in ('Cancelled by customer', 'Confirmed')
    assert [entry['to_state'] for entry in current['status_history']] == [
        'Pending confirmation', current['status'],
    ]
