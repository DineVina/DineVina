# Test cases — #225: thông báo yêu cầu đặt bàn hết hạn

## Quy tắc đã chốt

- Hạn phản hồi là 60 phút kể từ lúc gửi. Trước hạn yêu cầu còn hiệu lực; đúng hạn hoặc sau hạn thì hết hạn.
- Kênh thông báo là email. Khách nhận qua email tài khoản đã xác minh, kể cả khi bỏ trống hoặc nhập email liên hệ khác. Phía nhà hàng là mọi tài khoản đối tác đang hoạt động, còn quyền trên nhà hàng đó và đã xác minh email.

Test tự động nằm trong `backend/tests/test_reservation_expiry_email.py`. SMTP được giả lập, không gửi email thật.

| Mã | Điều kiện và thao tác | Kết quả mong đợi | Kiểm thử tự động |
| --- | --- | --- | --- |
| TC-225-01 | Xử lý hết hạn ngay trước, đúng và ngay sau hạn. | Trước hạn: vẫn chờ, không có thông báo. Đúng và sau hạn: `Expired`, mỗi bên một thông báo. | `test_deadline_boundary_queues_one_email_per_side` |
| TC-225-02 | Yêu cầu giữ 3 chỗ hết hạn. | Sức chứa còn lại của khung giờ tăng đúng 3. | `test_expiry_releases_held_seats` |
| TC-225-03 | Xử lý hết hạn nhiều lần, rồi khách và đối tác tải lại danh sách. | Một dòng lịch sử hết hạn, mỗi bên một thông báo. | `test_repeated_processing_does_not_duplicate_notifications` |
| TC-225-04 | Yêu cầu được xác nhận, từ chối hoặc rút trước hạn; sau đó hạn trôi qua. | Trạng thái giữ nguyên, không có thông báo hết hạn. | `test_decided_request_never_queues_expiry_notifications` |
| TC-225-05 | Khách để trống email hoặc nhập email liên hệ khác tài khoản. | Thông báo gửi email tài khoản đã xác minh; nhà hàng vẫn được báo. | `test_expiry_uses_verified_account_even_without_matching_contact` |
| TC-225-06 | Có nhiều đối tác đã xác minh thuộc nhà hàng, đối tác của nhà hàng khác và đối tác chưa xác minh. | Mọi đối tác đủ điều kiện của nhà hàng nhận thông báo; đối tác khác và chưa xác minh không nhận. | `test_all_verified_managers_of_the_venue_receive_email`, `test_deadline_boundary_queues_one_email_per_side` |
| TC-225-07 | Không ai mở trang sau khi quá hạn. | Lượt quét nền tự chuyển trạng thái và xếp thông báo. | `test_sweep_expires_without_any_page_view`, `test_api_lifespan_runs_the_sweep` |
| TC-225-08 | Bốn lượt quét chạy đồng thời trên PostgreSQL. | Một lần chuyển trạng thái, không trùng thông báo. | `test_concurrent_sweeps_notify_once_postgres` |
| TC-225-09 | Gửi email cho nhà hàng lỗi, sau đó thử lại. | Chỉ gửi lại cho nhà hàng, khách không nhận lần hai. | `test_failed_delivery_retries_only_the_failed_side` |
| TC-225-10 | Đối tác bị thu hồi quyền trước khi email được gửi. | Không gửi cho người đó; khách vẫn nhận. | `test_worker_drops_staff_who_lost_access` |
| TC-225-11 | Email còn trong hàng đợi hơn 24 giờ sau hạn. | Worker vẫn gửi khi hoạt động trở lại. | `test_worker_delivers_pending_notifications_after_a_day` |

## Cách chạy

`PYTHONPATH=backend .venv/bin/pytest backend/tests/test_reservation_expiry_email.py -q`. TC-225-08 cần `DATABASE_URL` trỏ tới PostgreSQL thử nghiệm và tự bỏ qua trên SQLite.
