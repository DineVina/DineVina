from datetime import UTC, datetime, timedelta
from uuid import uuid4

from app.main import app, ensure_db_seeded
from fastapi.testclient import TestClient

client = TestClient(app)


def test_event_proposal_ownership_versions_and_capacity_hold() -> None:
    ensure_db_seeded()
    suffix = uuid4().hex[:8]
    customer = {"X-User-Id": f"event-customer-{suffix}", "X-User-Role": "customer"}
    partner = {"X-User-Id": f"event-partner-{suffix}", "X-User-Role": "partner_staff", "X-Partner-Venues": "v-hcmc-001"}
    other = {"X-User-Id": f"event-other-{suffix}", "X-User-Role": "customer"}
    event_date = (datetime.now(UTC) + timedelta(days=4)).date().isoformat()
    response = client.post('/api/event-inquiries', headers=customer, json={"venue_id": "v-hcmc-001", "customer_name": "Khách", "customer_phone": "0900000000", "occasion": "Sinh nhật", "preferred_date": event_date, "party_size": 3, "budget_min_vnd": 1000000, "budget_max_vnd": 2000000})
    assert response.status_code == 201, response.text
    event = response.json()
    event_id = event['id']
    assert event_id not in [item['id'] for item in client.get('/api/event-inquiries', headers=other).json()]
    proposal = {"menu": "Set 5 món", "room": "Phòng Sen", "price_vnd": 1500000, "terms": "Cọc 30%", "preferred_time": "19:00", "expires_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()}
    first = client.post(f'/api/partner/event-inquiries/{event_id}/proposal', headers=partner, json=proposal)
    assert first.status_code == 200, first.text
    first_id = first.json()['proposals'][-1]['id']
    revise = client.post(f'/api/event-inquiries/{event_id}/actions/revise', headers=customer, json={"message": "Xin thêm món chay"})
    assert revise.status_code == 200
    second = client.post(f'/api/partner/event-inquiries/{event_id}/proposal', headers=partner, json=proposal)
    assert second.status_code == 200
    assert len(second.json()['proposals']) == 2
    stale = client.post(f'/api/event-inquiries/{event_id}/accept', headers=customer, json={"proposal_id": first_id})
    assert stale.status_code == 409
    accepted = client.post(f'/api/event-inquiries/{event_id}/accept', headers=customer, json={"proposal_id": second.json()['proposals'][-1]['id']})
    assert accepted.status_code == 200
    forbidden = client.post(f'/api/event-inquiries/{event_id}/accept', headers=other, json={"proposal_id": second.json()['proposals'][-1]['id']})
    assert forbidden.status_code == 403
    confirmed = client.post(f'/api/partner/event-inquiries/{event_id}/confirm', headers=partner)
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()['status'] == 'Confirmed'
    reservation_id = confirmed.json()['activities'][-1]['message']
    cancel = client.post(f'/api/reservations/{reservation_id}/cancel', headers=customer, json={"reason": "Thay đổi"})
    assert cancel.status_code == 409
    assert cancel.json()['detail']['code'] == 'EVENT_RESERVATION_LOCKED'
    assert client.post(f'/api/partner/event-inquiries/{event_id}/confirm', headers=partner).status_code == 409


def test_event_confirmation_refuses_full_capacity_without_changing_status() -> None:
    ensure_db_seeded()
    suffix = uuid4().hex[:8]
    customer = {"X-User-Id": f"f6-cap-{suffix}", "X-User-Role": "customer"}
    partner = {"X-User-Id": f"f6-partner-{suffix}", "X-User-Role": "partner_staff", "X-Partner-Venues": "v-hcmc-001"}
    event_date = (datetime.now(UTC) + timedelta(days=5)).date().isoformat()
    create = client.post('/api/event-inquiries', headers=customer, json={"venue_id": "v-hcmc-001", "customer_name": "Khách", "customer_phone": "0900000000", "occasion": "Tiệc", "preferred_date": event_date, "party_size": 100, "budget_min_vnd": 0, "budget_max_vnd": 1000})
    assert create.status_code == 201, create.text
    event_id = create.json()['id']
    proposal = {"menu": "Món", "room": "Phòng", "price_vnd": 1, "terms": "Cọc", "preferred_time": "19:00", "expires_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()}
    proposed = client.post(f'/api/partner/event-inquiries/{event_id}/proposal', headers=partner, json=proposal)
    assert proposed.status_code == 200
    accepted = client.post(f'/api/event-inquiries/{event_id}/accept', headers=customer, json={"proposal_id": proposed.json()['proposals'][-1]['id']})
    assert accepted.status_code == 200
    confirmed = client.post(f'/api/partner/event-inquiries/{event_id}/confirm', headers=partner)
    assert confirmed.status_code == 409
    assert confirmed.json()['detail']['code'] == 'EVENT_CAPACITY_CONFLICT'
    current = next(item for item in client.get('/api/event-inquiries', headers=customer).json() if item['id'] == event_id)
    assert current['status'] == 'Customer accepted'
