from datetime import UTC, datetime, timedelta, timezone

import pytest
from app.cancellation_email import build_message
from app.models import (
    CancellationEmailModel,
    ReservationModel,
    ReservationStatusHistoryModel,
    VenueModel,
)


@pytest.mark.parametrize(
    "timestamp",
    [
        datetime(2026, 12, 26, 4, 41, tzinfo=UTC),
        datetime(2026, 12, 26, 4, 41),  # SQLite returns UTC without tzinfo.
        datetime(2026, 12, 26, 11, 41, tzinfo=timezone(timedelta(hours=7))),
    ],
)
def test_cancellation_email_separates_booking_and_cancellation_times(monkeypatch, timestamp):
    monkeypatch.setenv("DINEVINA_PUBLIC_URL", "https://dinevina.example")
    monkeypatch.setenv("SMTP_FROM", "sender@example.test")
    reservation = ReservationModel(
        id="booking-1", reservation_code="DV-EXAMPLE", customer_name="Khách thử",
        reserved_date="2026-12-26", reserved_time="15:00",
        venue=VenueModel(name="Nhà hàng thử"),
        status_history=[ReservationStatusHistoryModel(
            to_state="Cancelled by restaurant", created_at=timestamp,
        )],
    )
    item = CancellationEmailModel(
        recipient="customer@example.test", partner_name="Đối tác", message="Xin lỗi",
    )

    content = build_message(item, reservation).get_content()
    assert "Giờ đặt bàn: 15:00 ngày 2026-12-26." in content
    assert "Thời gian hủy: 11:41 ngày 26/12/2026 (giờ Việt Nam)." in content


def test_cancellation_email_omits_unknown_cancellation_time(monkeypatch):
    monkeypatch.setenv("DINEVINA_PUBLIC_URL", "https://dinevina.example")
    monkeypatch.setenv("SMTP_FROM", "sender@example.test")
    reservation = ReservationModel(
        id="booking-1", reservation_code="DV-EXAMPLE", customer_name="Khách thử",
        reserved_date="2026-12-26", reserved_time="15:00", venue=VenueModel(name="Nhà hàng thử"),
    )
    item = CancellationEmailModel(
        recipient="customer@example.test", partner_name="Đối tác", message="Xin lỗi",
    )

    content = build_message(item, reservation).get_content()
    assert "Giờ đặt bàn: 15:00 ngày 2026-12-26." in content
    assert "Thời gian hủy:" not in content
