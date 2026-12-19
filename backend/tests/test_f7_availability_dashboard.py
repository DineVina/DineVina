from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta

import pytest
from app import availability_service
from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import ReservationModel, ReservationStatusHistoryModel
from fastapi.testclient import TestClient

client = TestClient(app)
VENUE_ID = "v-hcmc-001"
TEST_RESERVATION_PREFIX = "f7-test-"
PARTNER_HEADERS = {
    "X-User-Id": "partner-f7-test",
    "X-User-Role": "partner_staff",
    "X-Partner-Venues": VENUE_ID,
}
ADMIN_HEADERS = {
    "X-User-Id": "admin-f7-test",
    "X-User-Role": "administrator",
}
CUSTOMER_HEADERS = {"X-User-Id": "customer-f7-test", "X-User-Role": "customer"}


def _cleanup_f7_test_rows() -> None:
    with SessionLocal() as db:
        test_ids = [
            row_id
            for (row_id,) in db.query(ReservationModel.id)
            .filter(ReservationModel.id.like(f"{TEST_RESERVATION_PREFIX}%"))
            .all()
        ]
        if test_ids:
            db.query(ReservationStatusHistoryModel).filter(
                ReservationStatusHistoryModel.reservation_id.in_(test_ids)
            ).delete(synchronize_session=False)
            db.query(ReservationModel).filter(
                ReservationModel.id.in_(test_ids)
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
                response_deadline=response_deadline,
                cancellation_deadline=now + timedelta(days=1),
                created_at=now,
                updated_at=now,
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
    return (date.today() + timedelta(days=days)).isoformat()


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
    foreign = {
        "X-User-Id": "other-partner",
        "X-User-Role": "partner_staff",
        "X-Partner-Venues": "v-hcmc-002",
    }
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


def test_blocked_slot_lifecycle_and_public_availability() -> None:
    _reset_settings()
    target_date = date.today() + timedelta(days=12)
    if target_date.weekday() == 0:  # The test settings close the venue on Mondays.
        target_date += timedelta(days=1)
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
    assert created.status_code in (201, 409), created.text
    if created.status_code == 409:
        existing = client.get(
            f"/api/partner/venues/{VENUE_ID}/blocked-slots?status=all",
            headers=PARTNER_HEADERS,
        ).json()
        for row in existing:
            if row["blocked_date"] == blocked_date and row["start_time"] == "18:00":
                client.delete(
                    f"/api/partner/venues/{VENUE_ID}/blocked-slots/{row['id']}",
                    headers=PARTNER_HEADERS,
                )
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
    assert slots["18:00"]["status"] == "blocked"
    assert slots["19:00"]["status"] == "blocked"
    assert slots["19:30"]["status"] == "available"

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


def test_confirmed_reservation_prevents_blocking() -> None:
    _reset_settings()
    blocked_date = _future_iso(14)
    reservation_id = "f7-test-confirmed-conflict"
    now = datetime.now(UTC).replace(microsecond=0)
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


def test_public_availability_capacity_and_closed_day() -> None:
    _reset_settings()
    open_day = date.today() + timedelta(days=15)
    if open_day.weekday() == 0:
        open_day += timedelta(days=1)
    open_date = open_day.isoformat()
    response = client.get(
        f"/api/venues/{VENUE_ID}/availability?date={open_date}&party_size=4"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["slot_granularity_minutes"] == 30
    assert data["slots"]
    assert all(row["total_capacity"] == 24 for row in data["slots"])
    assert any(row["status"] == "available" for row in data["slots"])

    monday_offset = (0 - date.today().weekday()) % 7 or 7
    monday = (date.today() + timedelta(days=monday_offset)).isoformat()
    closed = client.get(f"/api/venues/{VENUE_ID}/availability?date={monday}")
    assert closed.status_code == 200
    assert closed.json()["slots"] == []
    assert closed.json()["closed_reason"]


def test_dashboard_summary_filters_and_admin_access(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixed_now = datetime.now(UTC).replace(microsecond=0)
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
        headers=ADMIN_HEADERS,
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
    fixed_now = datetime.now(UTC).replace(microsecond=0)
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
            h.from_state == "Pending confirmation" and h.to_state == "Expired"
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
            h.from_state == "Pending confirmation" and h.to_state == "Expired"
            for h in active_history
        )


def test_dashboard_invalid_auth_and_not_found_are_structured() -> None:
    missing = client.get(
        "/api/partner/venues/missing-venue/dashboard", headers=ADMIN_HEADERS
    )
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "VENUE_NOT_FOUND"
