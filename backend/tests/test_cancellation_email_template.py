from app.cancellation_email import build_message
from app.models import CancellationEmailModel, ReservationModel, VenueModel


def test_cancellation_email_identifies_the_scheduled_meal(monkeypatch):
    monkeypatch.setenv("DINEVINA_PUBLIC_URL", "https://dinevina.example")
    monkeypatch.setenv("SMTP_FROM", "sender@example.test")
    reservation = ReservationModel(
        id="booking-1", reservation_code="DV-EXAMPLE", customer_name="Khách thử",
        reserved_date="2026-12-26", reserved_time="15:00", party_size=3,
        venue=VenueModel(name="Việt Xưa Sài Gòn"),
    )
    item = CancellationEmailModel(
        recipient="customer@example.test", partner_name="Đối tác", message="Xin lỗi",
    )

    content = build_message(item, reservation).get_content()
    assert (
        "Nhà hàng Việt Xưa Sài Gòn đã hủy đặt bàn mã DV-EXAMPLE: "
        "3 người đến ăn lúc 15:00 ngày 2026-12-26."
    ) in content
    assert "Thời gian hủy:" not in content
