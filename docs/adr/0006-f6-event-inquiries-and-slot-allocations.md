# ADR 0006: Vòng đời yêu cầu đặt tiệc F6 và sổ cái giữ chỗ đa khung `event_allocations`

- **Trạng thái:** Đã triển khai trên nhánh `feature/f6-event-inquiry` (đề xuất cho PR đóng #106)
- **Ngày:** 2026-12-20
- **Liên quan:** `src/specs/009-f6-event-inquiries/{spec,plan,tasks}.md`, issue #106, [ADR 0005](0005-f1-real-authentication-and-venue-memberships.md), `backend/migrations/versions/0007_f6_event_inquiries.sql`.

## Bối cảnh

Trước đây:
- `apps/web/src/EventBookingModal.tsx` chỉ lưu yêu cầu tiệc vào React state (không persist vào database).
- Dashboard F7 chỉ hiển thị dữ liệu seed từ `event_inquiries` mà chưa có quy trình trao đổi, báo giá nhiều phiên bản, xác nhận giữ chỗ theo khoảng thời gian, hay hủy tiệc sau xác nhận.
- Đặc tả `src/specs/009-f6-event-inquiries/spec.md` chốt ngày 2026-12-18 yêu cầu: đối tác chọn khoảng `[start_time, end_time)` căn bội số 30 phút và số ghế giữ chỗ `seats_to_reserve` (có thể khác `party_size`), hiển thị rõ cho khách trước khi chấp nhận; giữ chỗ nguyên tử trên mọi slot giao nhau; hỗ trợ yêu cầu hủy sau xác nhận và chỉ nhả chỗ khi được duyệt.

## Nghiên cứu tham khảo trên GitHub

Đã tham khảo các mẫu triển khai reservation/capacity locking trên PostgreSQL:
- `registrystack/registry-stack` (`crates/registry-scheduling/src/store.rs`): dùng một transaction anchor lock (`SELECT ... FOR UPDATE` trên tài nguyên cha theo thứ tự cố định), kiểm tra revision/expiry bên trong lock, và tính sức chứa dựa trên ledger claim thay vì cleanup ngầm.
- `ApparentlyTejas/RoomLock` và `Raghavtripathii/secureslot-backend`: kết hợp row lock ở tầng transaction với ràng buộc UNIQUE/constraint ở tầng DB để vừa tránh race vừa đảm bảo an toàn khi logic lock thay đổi sau này.

## Quyết định

1. **Mở rộng `event_inquiries` tương thích ngược** với các dòng fixture F7 (`New`, `In discussion`): bổ sung `preferred_time`, `idempotency_key` (unique theo `(customer_id, idempotency_key)`), `version` (optimistic concurrency), `accepted_proposal_id`, `confirmed_proposal_id`, `closed_reason`, và các trường `cancellation_*`.
2. **Bảng `event_proposals` bất biến theo phiên bản:** lưu `menu_summary`, `area`, `price_vnd` (`> 0`), `terms`, `event_date`, `start_time`, `end_time` (căn 30 phút), `seats_to_reserve`, `expires_at` (`TIMESTAMPTZ`), `created_by`, `created_at`. Ràng buộc `UNIQUE (inquiry_id, version)`.
3. **Bảng `event_allocations` riêng (capacity ledger dùng chung F5/F6/F7/F9):**
   - Mỗi slot 30 phút trong `[start_time, end_time)` là một dòng với `seats_reserved`, `status` (`Active` | `Released`).
   - Ràng buộc `UNIQUE (inquiry_id, slot_date, slot_time)` chống chèn trùng.
   - Các phép tính sức chứa của F5 (`reservations_service._occupied_seats`), F7 (`calculate_public_availability`, `save_availability_settings`, `create_blocked_slot`, `get_partner_dashboard`), và F9 (`batch_venue_availability`) đều cộng thêm các dòng `event_allocations` có `status = 'Active'`.
4. **Thứ tự khóa thống nhất chống deadlock:** Mọi transaction thay đổi sức chứa (F5 tạo/xác nhận, F6 xác nhận/duyệt hủy, F7 đổi capacity/khóa slot) đều khóa `venues` trước, sau đó đến `event_inquiries` (nếu có), rồi đến `venue_availability_settings` hoặc `event_allocations`.
5. **Chính sách hủy tiệc sau xác nhận:** Khách sở hữu hoặc đối tác của nhà hàng gửi yêu cầu kèm lý do; tiệc giữ nguyên `Event confirmed` và slot giữ nguyên `Active` trong lúc chờ duyệt. Đối tác của nhà hàng hoặc Admin duyệt (`approve` → `Cancelled`, chuyển toàn bộ `Active` sang `Released` atomically) hoặc từ chối (`reject` → giữ nguyên `Event confirmed`). Không cho phép duyệt trùng/nhả chỗ hai lần.
6. **Ghi lịch sử kiểm toán `event_activities`:** Mọi bước chuyển trạng thái, hỏi/đáp làm rõ, báo giá, xin chỉnh sửa, chấp nhận/từ chối, xác nhận, yêu cầu hủy và quyết định hủy đều lưu bản ghi bất biến theo thời gian.

## Các phương án chính đã cân nhắc

- **Phương án 1 — Tạo một bản ghi `ReservationModel` F5 khi chốt tiệc:** gọn và tái sử dụng bảng cũ, nhưng chỉ đại diện một slot `preferred_time` với đúng `party_size`, không đáp ứng được khoảng `start–end` đa slot và `seats_to_reserve` khác `party_size` theo spec.
- **Phương án 2 (được chọn) — Bảng `event_allocations` riêng theo slot 30 phút:** khớp 100% spec `009-f6-event-inquiries`, dễ kiểm toán từng slot đã giữ/đã nhả, dễ rollback nguyên tử và không làm nhiễu danh sách đặt bàn lẻ F5.

## Hệ quả và giới hạn

- Phải áp dụng migration idempotent `0007_f6_event_inquiries.sql` trên PostgreSQL trước khi triển khai code mới.
- Sức chứa được tính ở cấp khung giờ toàn nhà hàng (trường `area` trên báo giá là thông tin mô tả, chưa có bảng inventory riêng từng phòng).
- Kênh gửi thông báo/email cho F6 và thanh toán/đặt cọc nằm ngoài phạm vi ADR này.
- Cơ chế `SELECT ... FOR UPDATE` phát huy hiệu lực đồng thời thực sự trên PostgreSQL; SQLite chỉ dùng cho dev/unit test đơn tiến trình.

## Bổ sung kiểm tra trước báo giá (#189)

`partner_send_proposal` dùng cùng kiểm tra sức chứa từng slot như `partner_confirm_event`, khóa theo thứ tự `venues` → `event_inquiries` → `venue_availability_settings`. Báo giá bị từ chối khi slot không phục vụ hoặc số ghế vượt phần còn lại sau F5/F6. Không tạo allocation khi báo giá thành công; xác nhận vẫn kiểm tra lại để xử lý thay đổi chỗ trống sau thời điểm gửi báo giá. Giao diện đối tác lấy số ghế trống qua API availability có sẵn, dùng giá trị nhỏ nhất của các slot được chọn. Không cần migration.
