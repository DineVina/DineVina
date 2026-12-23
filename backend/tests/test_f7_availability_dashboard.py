from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, timedelta

import pytest
from app import availability_service
from app.availability_service import VN_TZ
from app.database import SessionLocal, engine
from app.main import app, ensure_db_seeded
from app.models import (
    ReservationModel,
    ReservationStatusHistoryModel,
    VenueAvailabilitySettingsModel,
    VenueBlockedSlotModel,
    VenueModel,
    VenueOperatingHoursModel,
)
from auth_helpers import bearer_headers
from fastapi.testclient import TestClient

client = TestClient(app)
VENUE_ID = "v-hcmc-001"
TEST_RESERVATION_PREFIX = "f7-test-"
ensure_db_seeded()
PARTNER_HEADERS = bearer_headers("partner-f7-test", "partner_staff", [VENUE_ID])
ADMIN_HEADERS = bearer_headers("admin-f7-test", "administrator")
CUSTOMER_HEADERS = bearer_headers("customer-f7-test", "customer")


def _cleanup_f7_test_rows() -> None:
    with SessionLocal() as db:
        test_ids = [
            row_id
            for (row_id,) in db.query(ReservationModel.id)
            .filter(
                ReservationModel.id.like(f"{TEST_RESERVATION_PREFIX}%")
                | ReservationModel.customer_id.like(f"{TEST_RESERVATION_PREFIX}%")
            )
            .all()
        ]
        if test_ids:
            db.query(ReservationStatusHistoryModel).filter(
                ReservationStatusHistoryModel.reservation_id.in_(test_ids)
            ).delete(synchronize_session=False)
            db.query(ReservationModel).filter(
                ReservationModel.id.in_(test_ids)
            ).delete(synchronize_session=False)
        db.query(VenueBlockedSlotModel).filter(
            VenueBlockedSlotModel.created_by == "partner-f7-test"
        ).delete(synchronize_session=False)
        db.commit()


@pytest.fixture(autouse=True)
def _isolate_f7_test_data() -> Iterator[None]:
    ensure_db_seeded()
    _cleanup_f7_test_rows()
    yield
    _cleanup_f7_test_rows()


def _insert_reservation(
    *,
    reservation_id: str,
    reservation_code: str,
    status: str,
    reserved_date: str,
    reserved_time: str,
    response_deadline: datetime,
    now: datetime,
    party_size: int = 4,
    customer_id: str = "customer-f7-test",
    customer_name: str = "F7 Test Customer",
    customer_phone: str = "0900000000",
) -> None:
    with SessionLocal() as db:
        db.query(ReservationStatusHistoryModel).filter(
            ReservationStatusHistoryModel.reservation_id == reservation_id
        ).delete(synchronize_session=False)
        db.query(ReservationModel).filter(
            ReservationModel.id == reservation_id
        ).delete(synchronize_session=False)
        db.add(
            ReservationModel(
                id=reservation_id,
                reservation_code=reservation_code,
                venue_id=VENUE_ID,
                customer_id=customer_id,
                customer_name=customer_name,
                customer_phone=customer_phone,
                reserved_date=reserved_date,
                reserved_time=reserved_time,
                party_size=party_size,
                special_requests="",
                status=status,
                idempotency_key=f"key-{reservation_id}",
                response_deadline=response_deadline.astimezone(UTC),
                cancellation_deadline=(now + timedelta(days=1)).astimezone(UTC),
                created_at=now.astimezone(UTC),
                updated_at=now.astimezone(UTC),
            )
        )
        db.commit()


def _settings_payload(capacity: int = 24) -> dict:
    return {
        "default_slot_capacity": capacity,
        "operating_hours": [
            {
                "day_of_week": day,
                "open_time": "10:00",
                "close_time": "22:00",
                "is_active": day != 0,
            }
            for day in range(7)
        ],
    }


def _future_iso(days: int) -> str:
    return (datetime.now(VN_TZ).date() + timedelta(days=days)).isoformat()


def _open_future_date(days: int = 12) -> date:
    target = datetime.now(VN_TZ).date() + timedelta(days=days)
    if target.weekday() == 0:
        target += timedelta(days=1)
    return target


def _reset_settings() -> dict:
    response = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=_settings_payload(),
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_partner_endpoints_require_authentication() -> None:
    response = client.get(f"/api/partner/venues/{VENUE_ID}/availability-settings")
    assert response.status_code == 401
    assert response.json()["detail"]["code"] == "AUTH_REQUIRED"


def test_partner_endpoints_reject_customer_role_and_foreign_venue() -> None:
    response = client.get(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=CUSTOMER_HEADERS,
    )
    assert response.status_code == 403
    foreign = bearer_headers("other-partner", "partner_staff", ["v-hcmc-002"])
    response = client.get(
        f"/api/partner/venues/{VENUE_ID}/availability-settings", headers=foreign
    )
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "VENUE_ACCESS_DENIED"


def test_availability_settings_round_trip_and_revision_conflict() -> None:
    first = _reset_settings()
    assert first["venue_id"] == VENUE_ID
    assert first["default_slot_capacity"] == 24
    assert len(first["operating_hours"]) == 7

    payload = _settings_payload(capacity=20)
    payload["expected_revision"] = first["revision"]
    response = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=payload,
    )
    assert response.status_code == 200, response.text
    updated = response.json()
    assert updated["default_slot_capacity"] == 20
    assert updated["revision"] == first["revision"] + 1
    assert updated["updated_by"] == "partner-f7-test"

    payload["expected_revision"] = first["revision"]
    conflict = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=payload,
    )
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["code"] == "REVISION_CONFLICT"


def test_availability_settings_validate_time_and_capacity_bounds() -> None:
    payload = _settings_payload()
    payload["operating_hours"][1]["close_time"] = "09:00"
    response = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=payload,
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_TIME_RANGE"

    payload = _settings_payload(capacity=999)
    response = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=payload,
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "CAPACITY_EXCEEDS_MAXIMUM"

    partial_payload = _settings_payload()
    partial_payload["operating_hours"] = partial_payload["operating_hours"][:6]
    partial_res = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=partial_payload,
    )
    assert partial_res.status_code == 422
    assert partial_res.json()["detail"]["code"] == "MISSING_OPERATING_DAYS"


def test_uc_p04_admin_write_blocked_and_uneditable_venue_rejected() -> None:
    for path in (
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        f"/api/partner/venues/{VENUE_ID}/dashboard",
    ):
        admin_get = client.get(path, headers=ADMIN_HEADERS)
        assert admin_get.status_code == 403, f"{path}: {admin_get.status_code}"
        assert admin_get.json()["detail"]["code"] == "FORBIDDEN_ROLE"

    admin_put = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=ADMIN_HEADERS,
        json=_settings_payload(),
    )
    assert admin_put.status_code == 403
    assert admin_put.json()["detail"]["code"] == "FORBIDDEN_ROLE"

    unapproved_headers = bearer_headers(
        "partner-f7-unapproved",
        "partner_staff",
        ["v-unapproved-001"],
    )
    unapproved_put = client.put(
        "/api/partner/venues/v-unapproved-001/availability-settings",
        headers=unapproved_headers,
        json=_settings_payload(),
    )
    assert unapproved_put.status_code == 409
    assert unapproved_put.json()["detail"]["code"] == "VENUE_NOT_EDITABLE"


def test_capacity_reduction_conflict_preserves_settings() -> None:
    _reset_settings()
    target_date = _open_future_date(16).isoformat()
    now = datetime.now(VN_TZ).replace(microsecond=0)
    _insert_reservation(
        reservation_id="f7-test-cap-hold",
        reservation_code="DVF7CAP1",
        status="Confirmed",
        reserved_date=target_date,
        reserved_time="19:00",
        response_deadline=now + timedelta(hours=1),
        now=now,
        party_size=12,
    )
    conflict = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=_settings_payload(capacity=10),
    )
    assert conflict.status_code == 409
    detail = conflict.json()["detail"]
    assert detail["code"] == "CAPACITY_REDUCTION_CONFLICT"
    assert detail["conflict"]["reserved_seats"] >= 12

    current = client.get(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
    ).json()
    assert current["default_slot_capacity"] == 24


def test_blocked_slot_lifecycle_and_public_availability() -> None:
    _reset_settings()
    target_date = _open_future_date(12)
    blocked_date = target_date.isoformat()
    payload = {
        "blocked_date": blocked_date,
        "start_time": "18:00",
        "end_time": "19:30",
        "reason": "Private event maintenance",
    }
    created = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json=payload,
    )
    assert created.status_code == 201, created.text
    block = created.json()
    assert block["status"] == "Active"

    overlap = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={**payload, "start_time": "19:00", "end_time": "20:00"},
    )
    assert overlap.status_code == 409
    assert overlap.json()["detail"]["code"] == "BLOCKED_SLOT_OVERLAP"

    availability = client.get(
        f"/api/venues/{VENUE_ID}/availability?date={blocked_date}&party_size=2"
    )
    assert availability.status_code == 200
    slots = {row["time"]: row for row in availability.json()["slots"]}
    assert slots["18:00"]["status"] == "Blocked"
    assert slots["19:00"]["status"] == "Blocked"
    assert slots["19:30"]["status"] == "Available"

    cancelled = client.delete(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots/{block['id']}",
        headers=PARTNER_HEADERS,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "Cancelled"
    cancelled_again = client.delete(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots/{block['id']}",
        headers=PARTNER_HEADERS,
    )
    assert cancelled_again.status_code == 200


def test_blocked_slot_rejects_past_range_and_warns_pending(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _reset_settings()
    open_day = _open_future_date(5)
    fixed_now = datetime.combine(open_day, datetime.min.time(), tzinfo=VN_TZ).replace(
        hour=14, minute=15
    )
    monkeypatch.setattr(availability_service, "_now", lambda: fixed_now)

    past_day = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={
            "blocked_date": (open_day - timedelta(days=1)).isoformat(),
            "start_time": "18:00",
            "end_time": "19:00",
            "reason": "Past date",
        },
    )
    assert past_day.status_code == 422
    assert past_day.json()["detail"]["code"] == "PAST_DATE"

    past_time = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={
            "blocked_date": open_day.isoformat(),
            "start_time": "14:00",
            "end_time": "15:00",
            "reason": "Already started",
        },
    )
    assert past_time.status_code == 422
    assert past_time.json()["detail"]["code"] == "PAST_DATETIME"

    _insert_reservation(
        reservation_id="f7-test-pending-warn",
        reservation_code="DVF7WARN",
        status="Pending confirmation",
        reserved_date=(open_day + timedelta(days=1)).isoformat(),
        reserved_time="18:00",
        response_deadline=fixed_now + timedelta(minutes=20),
        now=fixed_now,
    )
    pending_warn = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={
            "blocked_date": (open_day + timedelta(days=1)).isoformat(),
            "start_time": "18:00",
            "end_time": "19:00",
            "reason": "VIP buyout",
        },
    )
    assert pending_warn.status_code == 201, pending_warn.text
    assert "f7-test-pending-warn" in pending_warn.json()["affected_pending_reservation_ids"]


def test_confirmed_reservation_prevents_blocking() -> None:
    _reset_settings()
    blocked_date = _open_future_date(14).isoformat()
    reservation_id = "f7-test-confirmed-conflict"
    now = datetime.now(VN_TZ).replace(microsecond=0)
    _insert_reservation(
        reservation_id=reservation_id,
        reservation_code="DVF7CONF",
        status="Confirmed",
        reserved_date=blocked_date,
        reserved_time="18:00",
        response_deadline=now + timedelta(hours=1),
        now=now,
        customer_id="customer-conflict",
        customer_name="Conflict Test",
    )

    response = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={
            "blocked_date": blocked_date,
            "start_time": "17:30",
            "end_time": "18:30",
            "reason": "Attempt overlapping confirmed booking",
        },
    )
    assert response.status_code == 409
    body = response.json()["detail"]
    assert body["code"] == "CONFIRMED_RESERVATION_CONFLICT"
    assert reservation_id in body["conflicting_reservation_ids"]
    assert "DVF7CONF" in body["conflicting_reservation_codes"]


def test_public_availability_capacity_and_closed_day() -> None:
    _reset_settings()
    open_day = _open_future_date(15)
    open_date = open_day.isoformat()
    response = client.get(
        f"/api/venues/{VENUE_ID}/availability?date={open_date}&party_size=4"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["slot_granularity_minutes"] == 30
    assert data["slots"]
    assert all(row["total_capacity"] == 24 for row in data["slots"])
    assert any(row["status"] == "Available" for row in data["slots"])

    monday_offset = (0 - datetime.now(VN_TZ).date().weekday()) % 7 or 7
    monday = (datetime.now(VN_TZ).date() + timedelta(days=monday_offset)).isoformat()
    closed = client.get(f"/api/venues/{VENUE_ID}/availability?date={monday}")
    assert closed.status_code == 200
    assert closed.json()["slots"] == []
    assert closed.json()["closed_reason"] == "Nhà hàng đóng cửa vào ngày này."


def test_public_availability_marks_today_past_slots_in_vietnam_time(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _reset_settings()
    open_day = _open_future_date(6)
    fixed_now = datetime.combine(open_day, datetime.min.time(), tzinfo=VN_TZ).replace(
        hour=14, minute=0
    )
    monkeypatch.setattr(availability_service, "_now", lambda: fixed_now)

    today_res = client.get(
        f"/api/venues/{VENUE_ID}/availability?date={open_day.isoformat()}&party_size=2"
    )
    assert today_res.status_code == 200
    today_slots = {row["time"]: row["status"] for row in today_res.json()["slots"]}
    assert today_slots["13:30"] == "Past"
    assert today_slots["14:00"] == "Past"
    assert today_slots["14:30"] == "Available"

    next_open = open_day + timedelta(days=1)
    if next_open.weekday() == 0:
        next_open += timedelta(days=1)
    future_res = client.get(
        f"/api/venues/{VENUE_ID}/availability?date={next_open.isoformat()}&party_size=2"
    )
    assert future_res.status_code == 200
    assert all(row["status"] != "Past" for row in future_res.json()["slots"])


def test_f5_booking_and_confirm_enforce_f7_hours_capacity_and_blocks() -> None:
    _reset_settings()
    target_day = _open_future_date(18)
    target_date = target_day.isoformat()
    f7_customer = bearer_headers("f7-test-cust-sync", "customer")

    # Narrow Tuesday..Sunday opening hours to 17:00-21:00 and capacity to 8
    narrowed = _settings_payload(capacity=8)
    for row in narrowed["operating_hours"]:
        if row["is_active"]:
            row["open_time"] = "17:00"
            row["close_time"] = "21:00"
    saved = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=narrowed,
    )
    assert saved.status_code == 200

    # Outside newly configured hours (11:00 < 17:00) -> 422 INVALID_SLOT
    outside = client.post(
        "/api/reservations",
        headers=f7_customer,
        json={
            "venue_id": VENUE_ID,
            "reserved_date": target_date,
            "reserved_time": "11:00",
            "party_size": 2,
            "customer_name": "Sync Guest",
            "customer_phone": "0901112233",
        },
    )
    assert outside.status_code == 422
    assert outside.json()["detail"]["code"] == "INVALID_SLOT"

    # Exceeds F7 default_slot_capacity=8 even though venue.max_capacity=120 -> 409 SLOT_FULL
    over_cap = client.post(
        "/api/reservations",
        headers=f7_customer,
        json={
            "venue_id": VENUE_ID,
            "reserved_date": target_date,
            "reserved_time": "18:00",
            "party_size": 10,
            "customer_name": "Sync Guest",
            "customer_phone": "0901112233",
        },
    )
    assert over_cap.status_code == 409
    assert over_cap.json()["detail"]["code"] == "SLOT_FULL"

    # Create valid pending reservation at 19:00, then block 19:00-19:30 -> confirm blocked
    pending = client.post(
        "/api/reservations",
        headers=f7_customer,
        json={
            "venue_id": VENUE_ID,
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 4,
            "customer_name": "Sync Guest",
            "customer_phone": "0901112233",
        },
    )
    assert pending.status_code == 201, pending.text
    res_id = pending.json()["id"]

    block = client.post(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots",
        headers=PARTNER_HEADERS,
        json={
            "blocked_date": target_date,
            "start_time": "19:00",
            "end_time": "19:30",
            "reason": "Private table hold",
        },
    )
    assert block.status_code == 201
    assert res_id in block.json()["affected_pending_reservation_ids"]

    blocked_new = client.post(
        "/api/reservations",
        headers=f7_customer,
        json={
            "venue_id": VENUE_ID,
            "reserved_date": target_date,
            "reserved_time": "19:00",
            "party_size": 2,
            "customer_name": "Blocked Guest",
            "customer_phone": "0901112244",
        },
    )
    assert blocked_new.status_code == 409
    assert blocked_new.json()["detail"]["code"] == "SLOT_BLOCKED"
    assert "18:30" in blocked_new.json()["detail"]["suggested_slots"]

    confirm_blocked = client.post(
        f"/api/partner/reservations/{res_id}/confirm",
        headers=PARTNER_HEADERS,
    )
    assert confirm_blocked.status_code == 409
    assert confirm_blocked.json()["detail"]["code"] == "SLOT_BLOCKED"

    # Cancel block -> confirmation succeeds
    client.delete(
        f"/api/partner/venues/{VENUE_ID}/blocked-slots/{block.json()['id']}",
        headers=PARTNER_HEADERS,
    )
    confirm_ok = client.post(
        f"/api/partner/reservations/{res_id}/confirm",
        headers=PARTNER_HEADERS,
    )
    assert confirm_ok.status_code == 200
    assert confirm_ok.json()["status"] == "Confirmed"
    _reset_settings()


def test_dashboard_summary_filters_and_admin_access(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixed_now = datetime.now(VN_TZ).replace(microsecond=0)
    monkeypatch.setattr(availability_service, "_now", lambda: fixed_now)

    active_deadline = fixed_now + timedelta(minutes=2)
    _insert_reservation(
        reservation_id="f7-test-dash-pending",
        reservation_code="DVF7TPEN",
        status="Pending confirmation",
        reserved_date=(fixed_now.date() + timedelta(days=1)).isoformat(),
        reserved_time="18:30",
        response_deadline=active_deadline,
        now=fixed_now,
        customer_name="Pending Dashboard Test",
    )
    _insert_reservation(
        reservation_id="f7-test-dash-confirmed",
        reservation_code="DVF7TCON",
        status="Confirmed",
        reserved_date=fixed_now.date().isoformat(),
        reserved_time="19:00",
        response_deadline=fixed_now + timedelta(hours=2),
        now=fixed_now,
        customer_name="Confirmed Dashboard Test",
    )

    response = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard", headers=PARTNER_HEADERS
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["venue_id"] == VENUE_ID
    assert data["summary"]["pending_reservations"] >= 1
    assert data["summary"]["confirmed_today"] >= 1
    assert data["summary"]["open_event_inquiries"] >= 1
    assert data["summary"]["nearest_response_deadline"] is not None
    nearest_deadline = datetime.fromisoformat(
        data["summary"]["nearest_response_deadline"]
    )
    assert fixed_now < nearest_deadline <= active_deadline
    assert data["reservation_queue"]["total"] >= 2
    assert data["event_queue"]["items"]

    filtered = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?status=Confirmed&page=1&page_size=1",
        headers=PARTNER_HEADERS,
    )
    assert filtered.status_code == 200
    queue = filtered.json()["reservation_queue"]
    assert queue["page"] == 1
    assert queue["page_size"] == 1
    assert queue["total"] >= 1
    assert len(queue["items"]) == 1
    assert all(item["status"] == "Confirmed" for item in queue["items"])

    searched = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?query=DVF7T",
        headers=PARTNER_HEADERS,
    )
    assert searched.status_code == 200
    searched_queue = searched.json()["reservation_queue"]
    assert searched_queue["total"] == 2
    assert {item["reservation_code"] for item in searched_queue["items"]} == {
        "DVF7TPEN",
        "DVF7TCON",
    }


def test_dashboard_pending_expiration_boundary(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixed_now = datetime.now(VN_TZ).replace(microsecond=0)
    clock = [fixed_now]
    monkeypatch.setattr(availability_service, "_now", lambda: clock[0])

    future_date = (fixed_now.date() + timedelta(days=1)).isoformat()
    _insert_reservation(
        reservation_id="f7-test-pending-active",
        reservation_code="DVF7TACT",
        status="Pending confirmation",
        reserved_date=future_date,
        reserved_time="17:30",
        response_deadline=fixed_now + timedelta(minutes=2),
        now=fixed_now,
        customer_name="Active Pending Test",
    )
    _insert_reservation(
        reservation_id="f7-test-pending-overdue",
        reservation_code="DVF7TOVR",
        status="Pending confirmation",
        reserved_date=future_date,
        reserved_time="18:00",
        response_deadline=fixed_now - timedelta(minutes=1),
        now=fixed_now - timedelta(minutes=31),
        customer_name="Overdue Pending Test",
    )

    dashboard = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard", headers=PARTNER_HEADERS
    )
    assert dashboard.status_code == 200, dashboard.text
    assert dashboard.json()["summary"]["pending_reservations"] >= 1

    active_search = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?query=DVF7TACT",
        headers=PARTNER_HEADERS,
    )
    assert active_search.status_code == 200
    assert active_search.json()["reservation_queue"]["total"] == 1
    assert (
        active_search.json()["reservation_queue"]["items"][0]["status"]
        == "Pending confirmation"
    )

    overdue_search = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?query=DVF7TOVR",
        headers=PARTNER_HEADERS,
    )
    assert overdue_search.status_code == 200
    assert overdue_search.json()["reservation_queue"]["total"] == 0

    with SessionLocal() as db:
        active_row = db.get(ReservationModel, "f7-test-pending-active")
        overdue_row = db.get(ReservationModel, "f7-test-pending-overdue")
        assert active_row is not None and active_row.status == "Pending confirmation"
        assert overdue_row is not None and overdue_row.status == "Expired"
        overdue_history = (
            db.query(ReservationStatusHistoryModel)
            .filter(
                ReservationStatusHistoryModel.reservation_id == "f7-test-pending-overdue"
            )
            .all()
        )
        assert any(
            h.from_state == "Pending confirmation"
            and h.to_state == "Expired"
            and h.reason == "Đã hết thời hạn phản hồi của nhà hàng."
            for h in overdue_history
        )

    clock[0] = fixed_now + timedelta(minutes=3)
    after_expiry = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?query=DVF7TACT",
        headers=PARTNER_HEADERS,
    )
    assert after_expiry.status_code == 200
    assert after_expiry.json()["reservation_queue"]["total"] == 0

    with SessionLocal() as db:
        expired_now = db.get(ReservationModel, "f7-test-pending-active")
        assert expired_now is not None and expired_now.status == "Expired"
        active_history = (
            db.query(ReservationStatusHistoryModel)
            .filter(
                ReservationStatusHistoryModel.reservation_id == "f7-test-pending-active"
            )
            .all()
        )
        assert any(
            h.from_state == "Pending confirmation"
            and h.to_state == "Expired"
            and h.reason == "Đã hết thời hạn phản hồi của nhà hàng."
            for h in active_history
        )


def test_public_availability_clamps_capacity_to_venue_max_capacity() -> None:
    _reset_settings()
    open_date = _open_future_date(16).isoformat()
    with SessionLocal() as db:
        venue = db.get(VenueModel, VENUE_ID)
        assert venue is not None
        original_max_capacity = venue.max_capacity
        venue.max_capacity = 8
        db.commit()

    try:
        sold_out_res = client.get(
            f"/api/venues/{VENUE_ID}/availability?date={open_date}&party_size=10"
        )
        assert sold_out_res.status_code == 200, sold_out_res.text
        slots = sold_out_res.json()["slots"]
        assert slots
        assert all(row["total_capacity"] == 8 for row in slots)
        assert all(row["remaining_capacity"] <= 8 for row in slots)
        non_blocked = [row for row in slots if row["status"] != "Blocked"]
        assert non_blocked
        assert all(row["status"] == "Sold out" for row in non_blocked)

        fit_res = client.get(
            f"/api/venues/{VENUE_ID}/availability?date={open_date}&party_size=6"
        )
        assert fit_res.status_code == 200, fit_res.text
        fit_slots = fit_res.json()["slots"]
        assert all(row["total_capacity"] == 8 for row in fit_slots)
        assert any(row["status"] == "Available" for row in fit_slots)
    finally:
        with SessionLocal() as db:
            venue = db.get(VenueModel, VENUE_ID)
            if venue is not None:
                venue.max_capacity = original_max_capacity
                db.commit()
        _reset_settings()


def test_partner_dashboard_paginates_event_queue_independently(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixed_now = datetime.now(VN_TZ).replace(microsecond=0)
    monkeypatch.setattr(availability_service, "_now", lambda: fixed_now)

    future_date = _open_future_date(17).isoformat()
    _insert_reservation(
        reservation_id="f7-test-page-res-1",
        reservation_code="DVF7PG01",
        status="Pending confirmation",
        reserved_date=future_date,
        reserved_time="18:00",
        response_deadline=fixed_now + timedelta(minutes=15),
        now=fixed_now,
        customer_name="Page Test Guest 1",
    )
    _insert_reservation(
        reservation_id="f7-test-page-res-2",
        reservation_code="DVF7PG02",
        status="Confirmed",
        reserved_date=future_date,
        reserved_time="19:00",
        response_deadline=fixed_now + timedelta(hours=1),
        now=fixed_now,
        customer_name="Page Test Guest 2",
    )

    res_page2 = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?page=2&page_size=1",
        headers=PARTNER_HEADERS,
    )
    assert res_page2.status_code == 200, res_page2.text
    data_page2 = res_page2.json()
    assert data_page2["reservation_queue"]["page"] == 2
    assert data_page2["reservation_queue"]["page_size"] == 1
    assert len(data_page2["reservation_queue"]["items"]) == 1

    event_q1 = data_page2["event_queue"]
    assert event_q1["page"] == 1
    assert event_q1["page_size"] == 1
    assert event_q1["total"] >= 2
    assert len(event_q1["items"]) == 1

    ev_page2 = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard"
        "?page=1&page_size=1&event_page=2&event_page_size=1",
        headers=PARTNER_HEADERS,
    )
    assert ev_page2.status_code == 200, ev_page2.text
    data_ev2 = ev_page2.json()
    assert data_ev2["reservation_queue"]["page"] == 1
    event_q2 = data_ev2["event_queue"]
    assert event_q2["page"] == 2
    assert event_q2["page_size"] == 1
    assert len(event_q2["items"]) == 1
    assert event_q2["items"][0]["id"] != event_q1["items"][0]["id"]

    over_event_page = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?event_page_size=51",
        headers=PARTNER_HEADERS,
    )
    assert over_event_page.status_code == 422


def test_dashboard_invalid_auth_and_not_found_are_structured() -> None:
    missing = client.get(
        "/api/partner/venues/missing-venue/dashboard", headers=PARTNER_HEADERS
    )
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "VENUE_NOT_FOUND"

    over_page = client.get(
        f"/api/partner/venues/{VENUE_ID}/dashboard?page_size=51",
        headers=PARTNER_HEADERS,
    )
    assert over_page.status_code == 422


def test_postgresql_concurrent_revision_and_capacity_safety() -> None:
    if engine.dialect.name != "postgresql":
        pytest.skip("PostgreSQL row-level locking test requires PostgreSQL.")

    first = _reset_settings()
    expected_rev = first["revision"]

    def _put_with_rev(cap: int) -> int:
        payload = _settings_payload(capacity=cap)
        payload["expected_revision"] = expected_rev
        with TestClient(app) as local_client:
            res = local_client.put(
                f"/api/partner/venues/{VENUE_ID}/availability-settings",
                headers=PARTNER_HEADERS,
                json=payload,
            )
            return res.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(_put_with_rev, [20, 22]))
    assert sorted(statuses) == [200, 409]

    _reset_settings()
    target_date = _open_future_date(20).isoformat()
    cap_res = client.put(
        f"/api/partner/venues/{VENUE_ID}/availability-settings",
        headers=PARTNER_HEADERS,
        json=_settings_payload(capacity=10),
    )
    assert cap_res.status_code == 200

    conc_headers = [
        bearer_headers(f"f7-test-conc-{idx}", "customer") for idx in range(5)
    ]

    def _book_slot(idx: int) -> int:
        with TestClient(app) as local_client:
            res = local_client.post(
                "/api/reservations",
                headers=conc_headers[idx],
                json={
                    "venue_id": VENUE_ID,
                    "reserved_date": target_date,
                    "reserved_time": "20:00",
                    "party_size": 4,
                    "customer_name": f"Conc Guest {idx}",
                    "customer_phone": "0901234000",
                },
            )
            return res.status_code

    with ThreadPoolExecutor(max_workers=5) as pool:
        booking_statuses = list(pool.map(_book_slot, range(5)))
    assert booking_statuses.count(201) == 2
    assert booking_statuses.count(409) == 3
    _reset_settings()


def test_first_availability_lookup_survives_concurrent_settings_creation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    venue_id = "v-hcmc-005"
    with SessionLocal() as db:
        for model in (VenueOperatingHoursModel, VenueAvailabilitySettingsModel):
            db.query(model).filter(model.venue_id == venue_id).delete(synchronize_session=False)
        db.commit()

    create_defaults = availability_service._add_default_settings
    lost_race = False

    def another_visitor_wins(db, venue):
        nonlocal lost_race
        if not lost_race:
            lost_race = True
            with SessionLocal() as other:
                create_defaults(other, other.get(VenueModel, venue.id))
                other.commit()
        return create_defaults(db, venue)

    monkeypatch.setattr(availability_service, "_add_default_settings", another_visitor_wins)
    target_date = (datetime.now(VN_TZ).date() + timedelta(days=3)).isoformat()
    response = client.get(
        f"/api/venues/{venue_id}/availability", params={"date": target_date, "party_size": 2}
    )

    assert lost_race
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        assert (
            db.query(VenueOperatingHoursModel)
            .filter(VenueOperatingHoursModel.venue_id == venue_id)
            .count()
            == 7
        )
