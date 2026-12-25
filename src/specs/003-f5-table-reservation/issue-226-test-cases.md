# Test cases — #226: rút yêu cầu đặt bàn đang chờ

## Phạm vi và dữ liệu

Dùng cơ sở dữ liệu thử nghiệm riêng, khách A sở hữu một yêu cầu `Pending confirmation` chưa quá `response_deadline`, khách B là tài khoản khác, và nhân viên nhà hàng có quyền trên venue tương ứng. Yêu cầu có `party_size = 3` để đối chiếu sức chứa. Endpoint rút là `POST /api/reservations/{id}/cancel`, body gồm `reason` và `expected_status: "Pending confirmation"`. Một request cũ không gửi `expected_status` tiếp tục có nghĩa là hủy bàn `Confirmed`.

| Mã | Điều kiện và thao tác | Kết quả mong đợi | Kiểm thử tự động |
| --- | --- | --- | --- |
| TC-226-01 | Khách A rút yêu cầu trước hạn bằng portal, nhập lý do hợp lệ. | Portal khách hiển thị lịch sử; trạng thái `Cancelled by customer`, không còn nút rút. Partner nhìn thấy thông báo rút, lý do và lịch sử sau khi tải hàng chờ; không có nút xác nhận/từ chối. | Playwright `customer withdraws a pending request and the partner sees the withdrawal` |
| TC-226-02 | Trong form rút nhập lý do chỉ có khoảng trắng và gửi. | Hiện lỗi yêu cầu nhập lý do; yêu cầu vẫn đang chờ và form cho phép sửa. | Playwright TC-226-01 |
| TC-226-03 | Khách B gọi API rút yêu cầu của khách A. | HTTP 403; trạng thái và lịch sử không đổi. | Pytest `test_withdraw_pending_ownership_capacity_history_and_partner_actions` |
| TC-226-04 | Khách A rút thành công rồi gửi lại cùng yêu cầu; partner thử xác nhận và từ chối. | Rút lại và hai quyết định partner đều HTTP 409; lịch sử chỉ có một chuyển trạng thái rút. | Pytest `test_withdraw_pending_ownership_capacity_history_and_partner_actions` |
| TC-226-05 | Rút yêu cầu đang giữ 3 chỗ. | Sức chứa còn lại của slot tăng đúng 3; trạng thái không còn giữ chỗ. | Pytest `test_withdraw_pending_ownership_capacity_history_and_partner_actions` |
| TC-226-06 | Gửi rút tại các mốc ngay trước, đúng và ngay sau hạn phản hồi. | Trước hạn rút thành công; đúng hoặc sau hạn trả HTTP 409, trạng thái `Expired` và lịch sử ghi hết hạn một lần. | Pytest `test_withdraw_deadline_boundary` |
| TC-226-07 | Khách mở form rút; partner xác nhận trước khi khách gửi. | Gửi form trả HTTP 409, portal cập nhật thành `Confirmed`, đóng form rút và xóa lý do; không tự động hủy bàn đã xác nhận. Muốn hủy, khách phải mở lại form hủy. | Playwright `stale withdrawal cannot cancel a booking confirmed by the partner`, `refreshing an open withdrawal form after the partner confirms closes the form`; pytest `test_withdraw_rejects_if_partner_confirmed_first` |
| TC-226-08 | Trên PostgreSQL, gửi đồng thời rút và partner xác nhận. | Một quyết định thắng và một trả HTTP 409; trạng thái cuối khớp quyết định thắng; lịch sử có một chuyển trạng thái. | Pytest `test_withdraw_and_confirm_concurrent_postgres` |
| TC-226-09 | Trên PostgreSQL, chạy đồng thời rút và xử lý hết hạn. | Kết quả cuối là rút hoặc hết hạn, không ghi đè trạng thái thắng; lịch sử chỉ có một chuyển trạng thái. | Pytest `test_withdraw_and_expiry_concurrent_postgres` |
| TC-226-10 | Dùng API cũ không gửi `expected_status` để hủy yêu cầu đang chờ; thử hủy bàn `Confirmed` trong và ngoài hạn 2 giờ. | Pending trả HTTP 409; bàn confirmed vẫn áp dụng cutoff và hotline như trước. | Pytest `test_withdraw_pending_ownership_capacity_history_and_partner_actions`, `test_customer_cancel_2h_cutoff_and_hotline_fallback`; Playwright `a confirmed reservation past the online cutoff shows the venue hotline` |

## Cách chạy

Với `DATABASE_URL` trỏ tới PostgreSQL thử nghiệm có thể xóa dữ liệu, chạy `PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f5_reservations.py -k 'withdraw or customer_cancel_2h' -q`. Các test cạnh tranh tự skip trên SQLite; không dùng cơ sở dữ liệu thật. Chạy E2E bằng `bun run test:e2e -- tests-e2e/f5-uc-p06.spec.ts tests-e2e/f5-reservations.spec.ts` (fallback `npm run test:e2e -- ...`), với `DATABASE_URL` trỏ tới SQLite thử nghiệm mới và các cổng trong `playwright.config.ts` còn trống.

Thông báo partner trong TC-226-01 là nội dung hiển thị trong hàng chờ sau khi tải hoặc cập nhật, không phải push notification hay email. Kiểm thử gửi thông báo hết hạn thuộc #225.
