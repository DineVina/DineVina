"""Issue #225: expired reservation requests notify the customer and the restaurant once."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

import pytest
from app.auth import ActorContext
from app.availability_service import expire_due_reservations
from app.database import SessionLocal, engine
from app.email_verification import issue_verification, verify_email
from app.main import ensure_db_seeded
from app.models import (
    ReservationExpiryEmailModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    UserModel,
    UserVenueMembershipModel,
)
from app.reservation_expiry_email import process_one_expiry_email
from app.reservations_service import (
    VN_TZ,
    cancel_by_customer,
    create_reservation,
    get_venue_availability,
    list_customer_reservations,
    list_partner_reservations,
    partner_confirm,
    partner_decline,
)
from app.schemas import ReservationCreateIn
from auth_helpers import ensure_test_user

VENUE = "v-hcmc-001"
CUSTOMER = ActorContext("test-exp-cust", "customer", frozenset())
PARTNER = ActorContext("test-exp-owner", "partner_staff", frozenset({VENUE}))
CUSTOMER_EMAIL = "test-exp-cust@test.dinevina.local"
OWNER_EMAIL = "test-exp-owner@test.dinevina.local"


def _delete_test_rows() -> None:
    with SessionLocal() as db:
        # SQLite does not enforce ON DELETE CASCADE, so remove child rows explicitly.
        ids = [
            row.id
            for row in db.query(ReservationModel.id).filter(
                ReservationModel.customer_id == CUSTOMER.user_id
            )
        ]
        db.query(ReservationExpiryEmailModel).delete()
        db.query(ReservationStatusHistoryModel).filter(
            ReservationStatusHistoryModel.reservation_id.in_(ids)
        ).delete()
        db.query(ReservationModel).filter(ReservationModel.id.in_(ids)).delete()
        db.query(UserVenueMembershipModel).filter(
            UserVenueMembershipModel.user_id.like("test-exp-%")
        ).delete(synchronize_session=False)
        db.commit()


@pytest.fixture(autouse=True)
def accounts(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    ensure_db_seeded()
    _delete_test_rows()
    ensure_test_user("test-exp-cust", "customer")
    ensure_test_user("test-exp-owner", "partner_staff", [VENUE])
    ensure_test_user("test-exp-foreign", "partner_staff", ["v-hcmc-002"])
    ensure_test_user("test-exp-unverified", "partner_staff", [VENUE])
    for user_id in ("test-exp-cust", "test-exp-owner", "test-exp-foreign"):
        _verify(user_id, monkeypatch)
    yield
    _delete_test_rows()


def _verify(user_id: str, monkeypatch: pytest.MonkeyPatch) -> None:
    tokens: list[str] = []
    monkeypatch.setattr(
        "app.email_verification._send_verification_email",
        lambda _user, token: tokens.append(token),
    )
    with SessionLocal() as db:
        user = db.get(UserModel, user_id)
        user.status = "pending_verification"
        issue_verification(db, user)
        verify_email(db, tokens[0])


def _book(contact: str | None = CUSTOMER_EMAIL, days: int = 40) -> tuple[str, datetime]:
    target = datetime.now(VN_TZ).date() + timedelta(days=days)
    if target.weekday() == 0:
        target += timedelta(days=1)
    with SessionLocal() as db:
        booking, _ = create_reservation(
            db,
            CUSTOMER,
            ReservationCreateIn(
                venue_id=VENUE,
                reserved_date=target.isoformat(),
                reserved_time="19:00",
                party_size=3,
                customer_name="Khách Test",
                customer_phone="0909888777",
                customer_email=contact,
            ),
        )
    return booking.id, datetime.fromisoformat(str(booking.response_deadline))


def _queued(reservation_id: str) -> list[tuple[str, str]]:
    with SessionLocal() as db:
        rows = db.query(ReservationExpiryEmailModel).filter_by(reservation_id=reservation_id)
        return sorted((row.audience, row.recipient) for row in rows)


def _status_and_history(reservation_id: str) -> tuple[str, list[str]]:
    with SessionLocal() as db:
        row = db.get(ReservationModel, reservation_id)
        return row.status, [entry.to_state for entry in row.status_history]


BOTH_SIDES = [("customer", CUSTOMER_EMAIL), ("partner", OWNER_EMAIL)]


def test_new_request_has_a_one_hour_response_window() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        reservation = db.get(ReservationModel, reservation_id)
        created = reservation.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=UTC)
        assert deadline - created == timedelta(hours=1)
        expire_due_reservations(db, VENUE, now=created + timedelta(minutes=30))
    assert _status_and_history(reservation_id)[0] == "Pending confirmation"
    assert _queued(reservation_id) == []


@pytest.mark.parametrize(
    "offset, status, queued",
    [(-1, "Pending confirmation", []), (0, "Expired", BOTH_SIDES), (1, "Expired", BOTH_SIDES)],
)
def test_deadline_boundary_queues_one_email_per_side(
    offset: int, status: str, queued: list[tuple[str, str]]
) -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        expire_due_reservations(db, VENUE, now=deadline + timedelta(microseconds=offset))
    assert _status_and_history(reservation_id)[0] == status
    assert _queued(reservation_id) == queued


def test_expiry_releases_held_seats() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        row = db.get(ReservationModel, reservation_id)
        date_iso, time = row.reserved_date, row.reserved_time

        def remaining(now: datetime) -> int:
            slots = get_venue_availability(db, VENUE, date_iso, 1, now=now).slots
            return next(slot.remaining_capacity for slot in slots if slot.time == time)

        held = remaining(deadline - timedelta(seconds=1))
        assert remaining(deadline) == held + 3


def test_repeated_processing_does_not_duplicate_notifications() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        expire_due_reservations(db, VENUE, now=deadline)
        expire_due_reservations(db, VENUE, now=deadline + timedelta(minutes=1))
        list_customer_reservations(db, CUSTOMER, now=deadline + timedelta(minutes=2))
        list_partner_reservations(db, PARTNER, now=deadline + timedelta(minutes=3))
    assert _status_and_history(reservation_id) == ("Expired", ["Pending confirmation", "Expired"])
    assert _queued(reservation_id) == BOTH_SIDES


def test_reading_an_overdue_request_queues_notifications() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        list_customer_reservations(db, CUSTOMER, now=deadline)
    assert _queued(reservation_id) == BOTH_SIDES


@pytest.mark.parametrize("decision", ["confirm", "decline", "withdraw"])
def test_decided_request_never_queues_expiry_notifications(decision: str) -> None:
    reservation_id, deadline = _book()
    in_time = deadline - timedelta(seconds=1)
    with SessionLocal() as db:
        if decision == "confirm":
            partner_confirm(db, PARTNER, reservation_id, now=in_time)
        elif decision == "decline":
            partner_decline(db, PARTNER, reservation_id, "Hết bàn", now=in_time)
        else:
            cancel_by_customer(
                db, CUSTOMER, reservation_id, "Đổi lịch", now=in_time,
                expected_status="Pending confirmation",
            )
        expire_due_reservations(db, VENUE, now=deadline + timedelta(hours=1))
    assert _status_and_history(reservation_id)[0] != "Expired"
    assert _queued(reservation_id) == []


@pytest.mark.parametrize("contact", [None, "other@example.test"])
def test_expiry_uses_verified_account_even_without_matching_contact(contact: str | None) -> None:
    reservation_id, deadline = _book(contact)
    with SessionLocal() as db:
        expire_due_reservations(db, VENUE, now=deadline)
    assert _queued(reservation_id) == BOTH_SIDES


def test_all_verified_managers_of_the_venue_receive_email(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ensure_test_user("test-exp-manager-two", "partner_staff", [VENUE])
    _verify("test-exp-manager-two", monkeypatch)
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        manager_email = db.get(UserModel, "test-exp-manager-two").email
        expire_due_reservations(db, VENUE, now=deadline)
    assert _queued(reservation_id) == sorted(BOTH_SIDES + [("partner", manager_email)])


def test_unverified_customer_does_not_receive_email() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        db.get(UserModel, CUSTOMER.user_id).status = "pending_verification"
        db.commit()
        expire_due_reservations(db, VENUE, now=deadline)
    assert _queued(reservation_id) == [("partner", OWNER_EMAIL)]


def test_rolled_back_expiry_leaves_no_notification() -> None:
    reservation_id, deadline = _book()
    with SessionLocal() as db:
        expire_due_reservations(db, VENUE, commit=False, now=deadline)
        db.rollback()
    assert _status_and_history(reservation_id)[0] == "Pending confirmation"
    assert _queued(reservation_id) == []


# --- background expiry -------------------------------------------------------


def test_sweep_expires_without_any_page_view() -> None:
    from app.reservation_expiry_sweeper import sweep_expired_reservations

    reservation_id, deadline = _book()
    assert sweep_expired_reservations(now=deadline) >= 1
    assert _status_and_history(reservation_id) == ("Expired", ["Pending confirmation", "Expired"])
    assert _queued(reservation_id) == BOTH_SIDES
    assert sweep_expired_reservations(now=deadline) == 0


def test_sweep_continues_after_one_request_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import reservation_expiry_sweeper as sweeper

    first, _ = _book()
    second, deadline = _book()
    broken = min(first, second)
    real = sweeper.expire_reservation_if_due

    def flaky(db, reservation, now):
        if reservation.id == broken:
            raise RuntimeError("database hiccup")
        return real(db, reservation, now)

    monkeypatch.setattr(sweeper, "expire_reservation_if_due", flaky)
    sweeper.sweep_expired_reservations(now=deadline)
    assert _status_and_history(broken)[0] == "Pending confirmation"
    assert _status_and_history(max(first, second))[0] == "Expired"


def test_api_lifespan_runs_the_sweep(monkeypatch: pytest.MonkeyPatch) -> None:
    from threading import Event

    from app.main import app
    from fastapi.testclient import TestClient

    swept_twice = Event()
    calls: list[int] = []

    def sweep() -> int:
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("database unavailable")
        swept_twice.set()
        return 0

    monkeypatch.setattr("app.reservation_expiry_sweeper.sweep_expired_reservations", sweep)
    monkeypatch.setattr(
        "app.reservation_expiry_sweeper.RESERVATION_EXPIRY_SWEEP_SECONDS", 0.01
    )
    with TestClient(app):
        assert swept_twice.wait(timeout=5)


def test_concurrent_sweeps_notify_once_postgres() -> None:
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from app.reservation_expiry_sweeper import sweep_expired_reservations

    if engine.dialect.name != "postgresql":
        pytest.skip("PostgreSQL row locking required")
    reservation_id, deadline = _book()
    barrier = Barrier(4)

    def sweep(_: int) -> int:
        barrier.wait(timeout=10)
        return sweep_expired_reservations(now=deadline)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(sweep, range(4)))
    assert _status_and_history(reservation_id) == ("Expired", ["Pending confirmation", "Expired"])
    assert _queued(reservation_id) == BOTH_SIDES


# --- delivery ----------------------------------------------------------------


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[EmailMessage]:
    monkeypatch.setenv("CANCELLATION_EMAIL_ENABLED", "true")
    monkeypatch.setenv("DINEVINA_PUBLIC_URL", "https://dinevina.example")
    monkeypatch.setenv("SMTP_FROM", "DineVina <sender@example.test>")
    messages: list[EmailMessage] = []
    monkeypatch.setattr("app.reservation_expiry_email.send_message", messages.append)
    return messages


def _expire_now(contact: str | None = CUSTOMER_EMAIL) -> str:
    """Expire a request whose deadline has just passed on the real clock."""
    reservation_id, _ = _book(contact)
    now = datetime.now(UTC)
    with SessionLocal() as db:
        db.get(ReservationModel, reservation_id).response_deadline = now - timedelta(seconds=1)
        db.commit()
        expire_due_reservations(db, VENUE, now=now)
    return reservation_id


def _drain() -> None:
    for _ in range(20):
        if not process_one_expiry_email():
            return
    raise AssertionError("queue did not drain")


def _delivery(reservation_id: str) -> dict[str, tuple[str, int]]:
    with SessionLocal() as db:
        rows = db.query(ReservationExpiryEmailModel).filter_by(reservation_id=reservation_id)
        return {row.audience: (row.status, row.attempts) for row in rows}


def test_worker_sends_each_side_its_own_message_once(outbox: list[EmailMessage]) -> None:
    reservation_id = _expire_now()
    _drain()
    _drain()
    assert _delivery(reservation_id) == {"customer": ("sent", 1), "partner": ("sent", 1)}
    by_recipient = {message["To"]: message for message in outbox}
    assert len(outbox) == 2
    with SessionLocal() as db:
        row = db.get(ReservationModel, reservation_id)
        code, venue_name = row.reservation_code, row.venue.name
    for message in outbox:
        assert code in message["Subject"]
        assert "hết hạn" in message["Subject"]
        assert venue_name in message.get_content()
        assert "0909888777" not in message.get_content()
    assert "https://dinevina.example/" in by_recipient[CUSTOMER_EMAIL].get_content()
    assert by_recipient[CUSTOMER_EMAIL]["Message-ID"] != by_recipient[OWNER_EMAIL]["Message-ID"]


def test_failed_delivery_retries_only_the_failed_side(
    outbox: list[EmailMessage], monkeypatch: pytest.MonkeyPatch
) -> None:
    def partner_mailbox_down(message: EmailMessage) -> None:
        if message["To"] == OWNER_EMAIL:
            raise OSError("SMTP unavailable")
        outbox.append(message)

    monkeypatch.setattr("app.reservation_expiry_email.send_message", partner_mailbox_down)
    reservation_id = _expire_now()
    _drain()
    assert _delivery(reservation_id) == {"customer": ("sent", 1), "partner": ("pending", 1)}
    monkeypatch.setattr("app.reservation_expiry_email.send_message", outbox.append)
    with SessionLocal() as db:
        db.query(ReservationExpiryEmailModel).update(
            {"next_attempt_at": datetime.now(UTC) - timedelta(seconds=1)}
        )
        db.commit()
    _drain()
    assert _delivery(reservation_id) == {"customer": ("sent", 1), "partner": ("sent", 2)}
    assert [message["To"] for message in outbox] == [CUSTOMER_EMAIL, OWNER_EMAIL]


def test_worker_drops_staff_who_lost_access(outbox: list[EmailMessage]) -> None:
    reservation_id = _expire_now()
    with SessionLocal() as db:
        db.query(UserVenueMembershipModel).filter_by(user_id=PARTNER.user_id).delete()
        db.commit()
    _drain()
    assert _delivery(reservation_id) == {"customer": ("sent", 1), "partner": ("failed", 0)}
    assert [message["To"] for message in outbox] == [CUSTOMER_EMAIL]


def test_worker_delivers_pending_notifications_after_a_day(outbox: list[EmailMessage]) -> None:
    reservation_id = _expire_now()
    with SessionLocal() as db:
        db.get(ReservationModel, reservation_id).response_deadline = datetime.now(
            UTC
        ) - timedelta(hours=25)
        db.commit()
    _drain()
    assert _delivery(reservation_id) == {"customer": ("sent", 1), "partner": ("sent", 1)}
    assert len(outbox) == 2


def test_worker_is_disabled_by_default(
    outbox: list[EmailMessage], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("CANCELLATION_EMAIL_ENABLED")
    reservation_id = _expire_now()
    assert not process_one_expiry_email()
    assert _delivery(reservation_id)["customer"] == ("pending", 0)


def test_mail_worker_serves_both_queues(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import cancellation_email

    calls: list[str] = []
    monkeypatch.setattr(cancellation_email, "process_one", lambda: calls.append("cancel") or True)
    monkeypatch.setattr(
        cancellation_email, "process_one_expiry_email", lambda: calls.append("expiry") or False
    )
    # A busy cancellation queue must not starve expiry notifications.
    assert cancellation_email.process_queues()
    assert calls == ["cancel", "expiry"]
