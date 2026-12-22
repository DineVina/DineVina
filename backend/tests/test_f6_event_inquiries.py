"""Comprehensive tests for F6 Event Inquiries, Proposals, Allocations, and Cancellation."""
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from app.database import SessionLocal
from app.main import app, ensure_db_seeded
from app.models import (
    EventActivityModel,
    EventAllocationModel,
    EventInquiryModel,
    EventProposalModel,
    VenueAvailabilitySettingsModel,
)
from auth_helpers import bearer_headers
from fastapi.testclient import TestClient

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


def _future_date(days: int = 14) -> str:
    return (datetime.now(VN_TZ).date() + timedelta(days=days)).isoformat()


def _future_expiry(hours: int = 48) -> str:
    return (datetime.now(UTC) + timedelta(hours=hours)).isoformat()


def _past_expiry() -> str:
    return (datetime.now(UTC) - timedelta(hours=1)).isoformat()


def _create_inquiry(
    client: TestClient,
    headers: dict[str, str],
    *,
    venue_id: str = "v-hcmc-001",
    days_ahead: int = 14,
    party_size: int = 10,
    budget_min: int = 5_000_000,
    budget_max: int = 12_000_000,
    idempotency_key: str | None = None,
):
    body = {
        "venue_id": venue_id,
        "customer_name": "Nguyen Van Test",
        "customer_phone": "0901234567",
        "occasion": "Sinh nhat cong ty",
        "preferred_date": _future_date(days_ahead),
        "preferred_time": "18:00",
        "party_size": party_size,
        "budget_min_vnd": budget_min,
        "budget_max_vnd": budget_max,
        "special_needs": "Man hinh chieu va banh kem",
    }
    if idempotency_key:
        body["idempotency_key"] = idempotency_key
    return client.post("/api/event-inquiries", json=body, headers=headers)


def _proposal_payload(
    *,
    event_date: str,
    start_time: str = "18:00",
    end_time: str = "20:00",
    seats_to_reserve: int = 12,
    price_vnd: int = 8_500_000,
    expires_at: str | None = None,
    expected_version: int | None = None,
) -> dict:
    payload: dict = {
        "menu_summary": "Set menu 6 mon dac biet",
        "area": "Phong VIP Lau 2",
        "price_vnd": price_vnd,
        "terms": "Xac nhan truoc 48 gio, thanh toan tai nha hang.",
        "event_date": event_date,
        "start_time": start_time,
        "end_time": end_time,
        "seats_to_reserve": seats_to_reserve,
        "expires_at": expires_at or _future_expiry(),
    }
    if expected_version is not None:
        payload["expected_version"] = expected_version
    return payload


def _setup_client() -> tuple[TestClient, dict[str, str], dict[str, str], dict[str, str], dict[str, str]]:
    ensure_db_seeded()
    client = TestClient(app)
    cust_a = bearer_headers("f6-cust-a", "customer")
    cust_b = bearer_headers("f6-cust-b", "customer")
    partner_1 = bearer_headers("f6-partner-1", "partner_staff", ["v-hcmc-001"])
    partner_2 = bearer_headers("f6-partner-2", "partner_staff", ["v-hcmc-002"])
    return client, cust_a, cust_b, partner_1, partner_2


def test_full_lifecycle_multi_slot_allocation_f5_f7_and_cancellation() -> None:
    client, cust_a, cust_b, partner_1, partner_2 = _setup_client()
    admin = bearer_headers("f6-admin-1", "administrator")
    # Pick an open day: v-hcmc-001 is closed on Mondays, so a fixed offset fails on some weekdays (#190).
    open_days = _open_days_ahead(client, "v-hcmc-001", 20)
    target_date = _future_date(open_days)

    # Check initial availability on v-hcmc-001 at 18:00, 18:30, 19:00, 19:30
    before = client.get(f"/api/venues/v-hcmc-001/availability?date={target_date}&party_size=2")
    assert before.status_code == 200
    before_slots = {s["time"]: s["remaining_capacity"] for s in before.json()["slots"]}
    assert before_slots["18:00"] >= 12
    assert before_slots["19:30"] >= 12

    # 1. Customer submits inquiry (with idempotency key)
    idem = f"f6-idem-{target_date}-full"
    r1 = _create_inquiry(client, cust_a, days_ahead=open_days, party_size=10, idempotency_key=idem)
    assert r1.status_code == 201
    inq = r1.json()
    assert inq["status"] == "Submitted"
    assert inq["inquiry_code"].startswith("EV-")
    assert inq["allocations"] == []

    # Idempotent retry returns same inquiry without duplicating
    r1_dup = _create_inquiry(client, cust_a, days_ahead=open_days, party_size=10, idempotency_key=idem)
    assert r1_dup.status_code == 201
    assert r1_dup.json()["id"] == inq["id"]

    # Does NOT appear to foreign customer or foreign partner
    assert client.get(f"/api/event-inquiries/{inq['id']}", headers=cust_b).status_code == 403
    assert client.get(f"/api/partner/event-inquiries/{inq['id']}", headers=partner_2).status_code == 403

    # Appears in F7 partner dashboard open event queue
    dash = client.get("/api/partner/venues/v-hcmc-001/dashboard", headers=partner_1)
    assert dash.status_code == 200
    assert any(item["id"] == inq["id"] for item in dash.json()["event_queue"]["items"])

    # 2. Partner requests clarification -> customer replies -> Under review
    rc = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/clarify",
        json={"message": "Khach co an chay khong?"},
        headers=partner_1,
    )
    assert rc.status_code == 200
    assert rc.json()["status"] == "Clarification requested"

    # Foreign customer cannot reply
    assert (
        client.post(
            f"/api/event-inquiries/{inq['id']}/reply",
            json={"message": "Hack"},
            headers=cust_b,
        ).status_code
        == 403
    )

    rr = client.post(
        f"/api/event-inquiries/{inq['id']}/reply",
        json={"message": "Co 2 suat chay."},
        headers=cust_a,
    )
    assert rr.status_code == 200
    assert rr.json()["status"] == "Under review"

    # 3. Partner sends proposal v1 (12 seats > 10 party_size, 18:00-20:00 -> 4 slots)
    rp1 = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/proposals",
        json=_proposal_payload(event_date=target_date, start_time="18:00", end_time="20:00", seats_to_reserve=12),
        headers=partner_1,
    )
    assert rp1.status_code == 200
    v1 = rp1.json()["proposals"][0]
    assert v1["version"] == 1
    assert v1["seats_to_reserve"] == 12
    assert rp1.json()["status"] == "Proposal sent"

    # Cannot overwrite unexpired sent proposal
    rp_blocked = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/proposals",
        json=_proposal_payload(event_date=target_date, seats_to_reserve=14),
        headers=partner_1,
    )
    assert rp_blocked.status_code == 409
    assert rp_blocked.json()["detail"]["code"] == "INVALID_TRANSITION"

    # 4. Customer requests revision -> partner sends proposal v2 (preserves v1)
    rev = client.post(
        f"/api/event-inquiries/{inq['id']}/revise",
        json={"message": "Xin doi sang menu hai san."},
        headers=cust_a,
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "Revision requested"

    rp2 = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/proposals",
        json=_proposal_payload(
            event_date=target_date,
            start_time="18:00",
            end_time="20:00",
            seats_to_reserve=12,
            price_vnd=9_200_000,
        ),
        headers=partner_1,
    )
    assert rp2.status_code == 200
    assert len(rp2.json()["proposals"]) == 2
    v2 = rp2.json()["proposals"][1]
    assert v2["version"] == 2

    # Stale proposal v1 cannot be accepted
    acc_stale = client.post(
        f"/api/event-inquiries/{inq['id']}/accept",
        json={"proposal_id": v1["id"]},
        headers=cust_a,
    )
    assert acc_stale.status_code == 409
    assert acc_stale.json()["detail"]["code"] == "STALE_VERSION"

    # Stale expected_version returns 409 STALE_VERSION
    acc_bad_ver = client.post(
        f"/api/event-inquiries/{inq['id']}/accept",
        json={"proposal_id": v2["id"], "expected_version": 1},
        headers=cust_a,
    )
    assert acc_bad_ver.status_code == 409
    assert acc_bad_ver.json()["detail"]["code"] == "STALE_VERSION"

    # 5. Customer accepts v2 -> NO capacity allocated yet!
    acc = client.post(
        f"/api/event-inquiries/{inq['id']}/accept",
        json={"proposal_id": v2["id"], "expected_version": rp2.json()["version"]},
        headers=cust_a,
    )
    assert acc.status_code == 200
    assert acc.json()["status"] == "Proposal accepted"
    assert acc.json()["allocations"] == []

    mid = client.get(f"/api/venues/v-hcmc-001/availability?date={target_date}&party_size=2")
    mid_slots = {s["time"]: s["remaining_capacity"] for s in mid.json()["slots"]}
    assert mid_slots["18:00"] == before_slots["18:00"]

    # 6. Partner confirms v2 -> creates 4 Active event_allocations (18:00, 18:30, 19:00, 19:30)
    conf = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/confirm",
        json={"proposal_id": v2["id"], "expected_version": acc.json()["version"]},
        headers=partner_1,
    )
    assert conf.status_code == 200
    conf_data = conf.json()
    assert conf_data["status"] == "Event confirmed"
    assert [a["slot_time"] for a in conf_data["allocations"]] == ["18:00", "18:30", "19:00", "19:30"]
    assert all(a["status"] == "Active" and a["seats_reserved"] == 12 for a in conf_data["allocations"])

    # F5/F7 availability reduced by 12 seats across all 4 slots, untouched at 20:00
    after = client.get(f"/api/venues/v-hcmc-001/availability?date={target_date}&party_size=2")
    after_slots = {s["time"]: s["remaining_capacity"] for s in after.json()["slots"]}
    for slot in ("18:00", "18:30", "19:00", "19:30"):
        assert after_slots[slot] == before_slots[slot] - 12
    assert after_slots["20:00"] == before_slots["20:00"]

    # The proposal check must also count already confirmed F6 allocations.
    other = _create_inquiry(client, cust_b, days_ahead=open_days).json()
    blocked_proposal = client.post(
        f"/api/partner/event-inquiries/{other['id']}/proposals",
        json=_proposal_payload(event_date=target_date, seats_to_reserve=after_slots["18:00"] + 1),
        headers=partner_1,
    )
    assert blocked_proposal.status_code == 409
    assert blocked_proposal.json()["detail"]["conflict"]["occupied_f6"] >= 12

    # F7 blocked slot overlapping confirmed event is rejected with 409 CONFIRMED_EVENT_CONFLICT
    blk = client.post(
        "/api/partner/venues/v-hcmc-001/blocked-slots",
        json={
            "blocked_date": target_date,
            "start_time": "18:30",
            "end_time": "19:30",
            "reason": "Test block overlap",
        },
        headers=partner_1,
    )
    assert blk.status_code == 409
    assert blk.json()["detail"]["code"] == "CONFIRMED_EVENT_CONFLICT"

    # F7 capacity reduction below active F6 event seats is rejected with 409 CAPACITY_REDUCTION_CONFLICT
    settings_now = client.get(
        "/api/partner/venues/v-hcmc-001/availability-settings", headers=partner_1
    ).json()
    red = client.put(
        "/api/partner/venues/v-hcmc-001/availability-settings",
        json={
            "default_slot_capacity": 8,
            "slot_granularity_minutes": 30,
            "expected_revision": settings_now["revision"],
            "operating_hours": settings_now["operating_hours"],
        },
        headers=partner_1,
    )
    assert red.status_code == 409
    assert red.json()["detail"]["code"] == "CAPACITY_REDUCTION_CONFLICT"

    # Admin reads full audit trail (UC-A04)
    adm_get = client.get(f"/api/admin/event-inquiries/{inq['id']}", headers=admin)
    assert adm_get.status_code == 200
    assert len(adm_get.json()["proposals"]) == 2
    assert len(adm_get.json()["allocations"]) == 4
    assert len(adm_get.json()["activities"]) >= 6

    # 7. Customer requests cancellation -> capacity STILL reserved while pending!
    creq = client.post(
        f"/api/event-inquiries/{inq['id']}/cancellation-requests",
        json={"reason": "Doi ke hoach cong ty."},
        headers=cust_a,
    )
    assert creq.status_code == 200
    assert creq.json()["status"] == "Event confirmed"
    assert creq.json()["cancellation_pending"] is True

    # Duplicate request rejected (partner endpoint)
    dup_req = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/cancellation-requests",
        json={"reason": "Gui lai"},
        headers=partner_1,
    )
    assert dup_req.status_code == 409
    assert dup_req.json()["detail"]["code"] == "CANCELLATION_PENDING"

    # Foreign partner cannot decide
    assert (
        client.post(
            f"/api/partner/event-inquiries/{inq['id']}/cancellation-requests/decide",
            json={"decision": "approve", "reason": "Unauthorized"},
            headers=partner_2,
        ).status_code
        == 403
    )

    # Admin rejects first -> event remains confirmed and slots stay Active
    rej = client.post(
        f"/api/admin/event-inquiries/{inq['id']}/cancellation-requests/decide",
        json={"decision": "reject", "reason": "Can xac minh them voi khach."},
        headers=admin,
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "Event confirmed"
    assert rej.json()["cancellation_pending"] is False
    still_held = client.get(f"/api/venues/v-hcmc-001/availability?date={target_date}&party_size=2")
    assert {s["time"]: s["remaining_capacity"] for s in still_held.json()["slots"]}["18:00"] == before_slots["18:00"] - 12

    # Partner requests cancellation -> partner cannot self-approve; admin approves and releases all 4 slots atomically
    preq = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/cancellation-requests",
        json={"reason": "Khach goi hotline xac nhan huy."},
        headers=partner_1,
    )
    assert preq.status_code == 200
    self_appv = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Tu duyet."},
        headers=partner_1,
    )
    assert self_appv.status_code == 403
    assert self_appv.json()["detail"]["code"] == "SELF_APPROVAL_FORBIDDEN"
    appv = client.post(
        f"/api/admin/event-inquiries/{inq['id']}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Da xac minh."},
        headers=admin,
    )
    assert appv.status_code == 200
    assert appv.json()["status"] == "Cancelled"
    assert all(a["status"] == "Released" for a in appv.json()["allocations"])

    # Duplicate decision cannot release twice
    again = client.post(
        f"/api/admin/event-inquiries/{inq['id']}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Double approve"},
        headers=admin,
    )
    assert again.status_code == 409
    assert again.json()["detail"]["code"] == "NO_CANCELLATION_REQUEST"

    # Capacity is fully restored in F5/F7 availability
    restored = client.get(f"/api/venues/v-hcmc-001/availability?date={target_date}&party_size=2")
    restored_slots = {s["time"]: s["remaining_capacity"] for s in restored.json()["slots"]}
    for slot in ("18:00", "18:30", "19:00", "19:30"):
        assert restored_slots[slot] == before_slots[slot]


def test_validation_decline_expiry_and_multi_slot_rollback() -> None:
    client, cust_a, _cust_b, partner_1, _partner_2 = _setup_client()
    target_date = _future_date(_open_days_ahead(client, "v-hcmc-001", 22))

    # Past date rejected
    past = client.post(
        "/api/event-inquiries",
        json={
            "venue_id": "v-hcmc-001",
            "customer_name": "Test",
            "customer_phone": "0901234567",
            "occasion": "Past",
            "preferred_date": (datetime.now(VN_TZ).date() - timedelta(days=1)).isoformat(),
            "preferred_time": "18:00",
            "party_size": 10,
            "budget_min_vnd": 1_000_000,
            "budget_max_vnd": 5_000_000,
        },
        headers=cust_a,
    )
    assert past.status_code == 422

    # Budget min > max rejected
    bad_budget = _create_inquiry(client, cust_a, budget_min=10_000_000, budget_max=5_000_000)
    assert bad_budget.status_code == 422

    # Party size > venue max_capacity rejected
    too_big = _create_inquiry(client, cust_a, party_size=9999)
    assert too_big.status_code == 422

    # Unauthenticated rejected
    assert (
        client.post(
            "/api/event-inquiries",
            json={
                "venue_id": "v-hcmc-001",
                "customer_name": "Guest",
                "customer_phone": "0901234567",
                "occasion": "Guest test",
                "preferred_date": target_date,
                "preferred_time": "18:00",
                "party_size": 8,
                "budget_min_vnd": 1_000_000,
                "budget_max_vnd": 2_000_000,
            },
        ).status_code
        == 401
    )

    # Customer declines sent proposal -> Closed
    d_inq = _create_inquiry(client, cust_a, days_ahead=22).json()
    dp = client.post(
        f"/api/partner/event-inquiries/{d_inq['id']}/proposals",
        json=_proposal_payload(event_date=target_date),
        headers=partner_1,
    )
    assert dp.status_code == 200
    dec = client.post(
        f"/api/event-inquiries/{d_inq['id']}/decline",
        json={"reason": "Chua phu hop ngan sach."},
        headers=cust_a,
    )
    assert dec.status_code == 200
    assert dec.json()["status"] == "Closed"

    # Expired proposal cannot be accepted, AND partner can send a new version after expiry
    e_inq = _create_inquiry(client, cust_a, days_ahead=23).json()
    exp_date = _future_date(_open_days_ahead(client, "v-hcmc-001", 23))
    future_soon = datetime.now(UTC) + timedelta(seconds=60)
    ep = client.post(
        f"/api/partner/event-inquiries/{e_inq['id']}/proposals",
        json=_proposal_payload(event_date=exp_date, expires_at=future_soon.isoformat()),
        headers=partner_1,
    )
    assert ep.status_code == 200
    p_id = ep.json()["proposals"][0]["id"]
    with SessionLocal() as db:
        row = db.get(EventProposalModel, p_id)
        assert row is not None
        row.expires_at = datetime.now(UTC) - timedelta(minutes=5)
        db.commit()

    exp_acc = client.post(
        f"/api/event-inquiries/{e_inq['id']}/accept",
        json={"proposal_id": p_id},
        headers=cust_a,
    )
    assert exp_acc.status_code == 409
    assert exp_acc.json()["detail"]["code"] == "PROPOSAL_EXPIRED"

    # Now partner can issue v2 after v1 expired
    ep2 = client.post(
        f"/api/partner/event-inquiries/{e_inq['id']}/proposals",
        json=_proposal_payload(event_date=exp_date),
        headers=partner_1,
    )
    assert ep2.status_code == 200
    assert len(ep2.json()["proposals"]) == 2

    # Multi-slot atomic rollback: block 19:00 after acceptance, so confirmation still fails cleanly
    rb_days = _open_days_ahead(client, "v-hcmc-001", 25)
    rb_date = _future_date(rb_days)
    rb_inq = _create_inquiry(client, cust_a, days_ahead=rb_days).json()
    with SessionLocal() as db:
        settings = db.get(VenueAvailabilitySettingsModel, "v-hcmc-001")
        cap = settings.default_slot_capacity if settings else 20
    rbp = client.post(
        f"/api/partner/event-inquiries/{rb_inq['id']}/proposals",
        json=_proposal_payload(
            event_date=rb_date,
            start_time="18:00",
            end_time="20:00",
            seats_to_reserve=min(10, cap),
        ),
        headers=partner_1,
    )
    assert rbp.status_code == 200
    rbp = rbp.json()
    rb_acc = client.post(
        f"/api/event-inquiries/{rb_inq['id']}/accept",
        json={"proposal_id": rbp["proposals"][0]["id"]},
        headers=cust_a,
    )
    assert rb_acc.status_code == 200

    # Block middle slot
    blk = client.post(
        "/api/partner/venues/v-hcmc-001/blocked-slots",
        json={
            "blocked_date": rb_date,
            "start_time": "19:00",
            "end_time": "19:30",
            "reason": "Bao tri giua gio",
        },
        headers=partner_1,
    )
    assert blk.status_code == 201
    rb_conf = client.post(
        f"/api/partner/event-inquiries/{rb_inq['id']}/confirm",
        json={"proposal_id": rbp["proposals"][0]["id"]},
        headers=partner_1,
    )
    assert rb_conf.status_code == 409
    assert rb_conf.json()["detail"]["code"] == "CAPACITY_CONFLICT"

    with SessionLocal() as db:
        leftover = db.query(EventAllocationModel).filter(EventAllocationModel.inquiry_id == rb_inq["id"]).all()
        assert leftover == []
        inq_row = db.get(EventInquiryModel, rb_inq["id"])
        assert inq_row is not None and inq_row.status == "Proposal accepted"


def test_proposal_rejects_unavailable_slots_without_mutating_inquiry() -> None:
    client, cust_a, _, partner, _ = _setup_client()
    days = _open_days_ahead(client, "v-hcmc-001", 38)
    target = _future_date(days)
    inquiry = _create_inquiry(client, cust_a, days_ahead=days).json()
    path = f"/api/partner/event-inquiries/{inquiry['id']}/proposals"
    availability = client.get(f"/api/venues/v-hcmc-001/availability?date={target}&party_size=1").json()
    limit = next(slot["remaining_capacity"] for slot in availability["slots"] if slot["time"] == "18:00")
    response = client.post(path, json=_proposal_payload(event_date=target, seats_to_reserve=limit + 1), headers=partner)
    assert response.status_code == 409
    assert response.json()["detail"]["conflict"]["reason"] == "insufficient_capacity"
    assert response.json()["detail"]["conflict"]["slot"] == "18:00"

    # A pending F5 reservation in a later slot reduces the proposal's usable capacity.
    reservation = client.post(
        "/api/reservations",
        json={"venue_id": "v-hcmc-001", "reserved_date": target, "reserved_time": "18:30",
              "party_size": 2, "customer_name": "F5 regression", "customer_phone": "0901234567"},
        headers=cust_a,
    )
    assert reservation.status_code == 201
    updated = client.get(f"/api/venues/v-hcmc-001/availability?date={target}&party_size=1").json()
    remaining = next(slot["remaining_capacity"] for slot in updated["slots"] if slot["time"] == "18:30")
    response = client.post(
        path, json=_proposal_payload(event_date=target, start_time="18:30", end_time="19:00", seats_to_reserve=remaining + 1),
        headers=partner,
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict"]["occupied_f5"] >= 2

    block = client.post(
        "/api/partner/venues/v-hcmc-001/blocked-slots",
        json={"blocked_date": target, "start_time": "19:00", "end_time": "19:30", "reason": "Regression #189"},
        headers=partner,
    )
    assert block.status_code == 201
    response = client.post(path, json=_proposal_payload(event_date=target, seats_to_reserve=1), headers=partner)
    assert response.status_code == 409
    assert response.json()["detail"]["conflict"] == {"slot": "19:00", "reason": "blocked"}
    with SessionLocal() as db:
        row = db.get(EventInquiryModel, inquiry["id"])
        assert row is not None and row.status == "Submitted" and row.version == inquiry["version"]
        assert db.query(EventProposalModel).filter_by(inquiry_id=row.id).count() == 0
        assert db.query(EventAllocationModel).filter_by(inquiry_id=row.id).count() == 0
        assert db.query(EventActivityModel).filter_by(inquiry_id=row.id).count() == len(inquiry["activities"])

    valid = client.post(path, json=_proposal_payload(event_date=target, end_time="19:00", seats_to_reserve=1), headers=partner)
    assert valid.status_code == 200
    assert valid.json()["allocations"] == []


def _open_days_ahead(client: TestClient, venue_id: str, start_days: int) -> int:
    for offset in range(14):
        candidate_days = start_days + offset
        avail = client.get(
            f"/api/venues/{venue_id}/availability?date={_future_date(candidate_days)}&party_size=2"
        )
        if avail.status_code == 200 and avail.json().get("slots"):
            return candidate_days
    return start_days


def _confirm_event_inquiry(
    client: TestClient,
    cust_headers: dict[str, str],
    partner_headers: dict[str, str],
    *,
    days_ahead: int,
    seats_to_reserve: int = 8,
) -> dict:
    open_days = _open_days_ahead(client, "v-hcmc-001", days_ahead)
    event_date = _future_date(open_days)
    inq_resp = _create_inquiry(client, cust_headers, days_ahead=open_days, party_size=seats_to_reserve)
    assert inq_resp.status_code == 201
    inq = inq_resp.json()

    prop_resp = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/proposals",
        json=_proposal_payload(
            event_date=event_date,
            start_time="18:00",
            end_time="19:00",
            seats_to_reserve=seats_to_reserve,
        ),
        headers=partner_headers,
    )
    assert prop_resp.status_code == 200
    proposal_id = prop_resp.json()["proposals"][0]["id"]

    acc_resp = client.post(
        f"/api/event-inquiries/{inq['id']}/accept",
        json={"proposal_id": proposal_id},
        headers=cust_headers,
    )
    assert acc_resp.status_code == 200

    conf_resp = client.post(
        f"/api/partner/event-inquiries/{inq['id']}/confirm",
        json={"proposal_id": proposal_id},
        headers=partner_headers,
    )
    assert conf_resp.status_code == 200
    confirmed = conf_resp.json()
    assert confirmed["status"] == "Event confirmed"
    return confirmed


def test_partner_cannot_self_approve_partner_initiated_cancellation_but_admin_can() -> None:
    client, cust_a, _cust_b, partner_1, _partner_2 = _setup_client()
    admin = bearer_headers("f6-admin-sod", "administrator")
    confirmed = _confirm_event_inquiry(client, cust_a, partner_1, days_ahead=28)
    inquiry_id = confirmed["id"]

    req_resp = client.post(
        f"/api/partner/event-inquiries/{inquiry_id}/cancellation-requests",
        json={"reason": "Nha hang bao tri dot xuat."},
        headers=partner_1,
    )
    assert req_resp.status_code == 200
    assert req_resp.json()["cancellation_pending"] is True

    # Partner self-approval is forbidden; status stays confirmed and active allocations remain intact
    self_decide = client.post(
        f"/api/partner/event-inquiries/{inquiry_id}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Tu phe duyet."},
        headers=partner_1,
    )
    assert self_decide.status_code == 403
    assert self_decide.json()["detail"]["code"] == "SELF_APPROVAL_FORBIDDEN"

    with SessionLocal() as db:
        inq_row = db.get(EventInquiryModel, inquiry_id)
        assert inq_row is not None
        assert inq_row.status == "Event confirmed"
        assert inq_row.cancellation_requested_at is not None
        allocs = (
            db.query(EventAllocationModel)
            .filter(EventAllocationModel.inquiry_id == inquiry_id)
            .all()
        )
        assert len(allocs) == 2
        assert all(a.status == "Active" for a in allocs)

    # Administrator approves the partner-initiated cancellation -> Cancelled and allocations released
    admin_decide = client.post(
        f"/api/admin/event-inquiries/{inquiry_id}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Quan tri vien phe duyet huy tiec."},
        headers=admin,
    )
    assert admin_decide.status_code == 200
    assert admin_decide.json()["status"] == "Cancelled"
    assert all(a["status"] == "Released" for a in admin_decide.json()["allocations"])

    with SessionLocal() as db:
        inq_row = db.get(EventInquiryModel, inquiry_id)
        assert inq_row is not None
        assert inq_row.status == "Cancelled"
        allocs = (
            db.query(EventAllocationModel)
            .filter(EventAllocationModel.inquiry_id == inquiry_id)
            .all()
        )
        assert len(allocs) == 2
        assert all(a.status == "Released" for a in allocs)


def test_partner_can_still_decide_customer_initiated_cancellation() -> None:
    client, cust_a, _cust_b, partner_1, _partner_2 = _setup_client()
    confirmed = _confirm_event_inquiry(client, cust_a, partner_1, days_ahead=29)
    inquiry_id = confirmed["id"]

    cust_req = client.post(
        f"/api/event-inquiries/{inquiry_id}/cancellation-requests",
        json={"reason": "Khach hang doi lich su kien."},
        headers=cust_a,
    )
    assert cust_req.status_code == 200
    assert cust_req.json()["cancellation_pending"] is True

    partner_decide = client.post(
        f"/api/partner/event-inquiries/{inquiry_id}/cancellation-requests/decide",
        json={"decision": "approve", "reason": "Nha hang dong y huy theo yeu cau khach."},
        headers=partner_1,
    )
    assert partner_decide.status_code == 200
    assert partner_decide.json()["status"] == "Cancelled"
    assert all(a["status"] == "Released" for a in partner_decide.json()["allocations"])
