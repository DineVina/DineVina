# Hằng số dùng chung trong DineVina (#195)

Các giá trị nghiệp vụ, mặc định API và cấu hình SMTP dùng lặp lại được khai báo có tên. Refactor này giữ nguyên giá trị, thuật toán, thông báo và hợp đồng API hiện hành; không cần migration.

## Backend

Định nghĩa dùng chung tại [`backend/app/constants.py`](../backend/app/constants.py):

| Hằng số | Giá trị | Phạm vi |
|---|---:|---|
| `SLOT_GRANULARITY_MINUTES`, `SLOT_STEP`, `SLOT_TIME_PATTERN`, `SLOT_END_TIME_PATTERN` | 30 phút | Khung F5/F6/F7/F9, kiểm tra biên, sinh slot và schema F6 |
| `RESERVATION_RESPONSE_MINUTES` | 30 phút | Hạn phản hồi đối tác F5 |
| `RESERVATION_EXPIRY_SWEEP_SECONDS` | 60 giây | Chu kỳ API tự quét yêu cầu đặt bàn quá hạn |
| `EXPIRY_EMAIL_MAX_AGE_HOURS` | 24 giờ | Bỏ qua email báo hết hạn đã quá cũ |
| `EMAIL_MAX_ATTEMPTS` | 5 lần | Số lần gửi tối đa của mỗi email trong hàng đợi |
| `RESERVATION_ARRIVAL_GRACE_MINUTES` | 30 phút | Ân hạn sau giờ đặt cho hủy vận hành và no-show |
| `RESERVATION_CHECKIN_WINDOW_MINUTES` | 30 phút | Cửa sổ check-in đối xứng quanh giờ đặt |
| `RESERVATION_CANCELLATION_HOURS` | 2 giờ | Hạn hủy trực tuyến của khách |
| `DEFAULT_PAGE_SIZE`, `MAX_PAGE_SIZE` | 20, 50 | Mặc định và giới hạn phân trang API |
| `DEFAULT_VENUE_CAPACITY`, `DEFAULT_SLOT_CAPACITY_LIMIT` | 20, 40 | Mặc định sức chứa venue và giới hạn khi khởi tạo capacity mỗi slot |
| `MAX_RESERVATION_PARTY_SIZE` | 50 | Số khách tối đa cho đặt bàn F5, availability và gợi ý F9 |
| `DEFAULT_OPERATING_HOURS` | 10:00–22:00 | Giờ mở cửa dự phòng khi không đọc được giờ venue |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_TIMEOUT_SECONDS` | smtp.gmail.com, 587, 20 giây | Email reset mật khẩu, xác minh và hủy đặt bàn |

Các quy tắc thời gian F5 có tên riêng dù hiện cùng bằng 30 phút. Các trọng số điểm F9 chỉ dùng trong [`backend/app/recommendation_service.py`](../backend/app/recommendation_service.py), được đặt tên cạnh thuật toán. TTL reset mật khẩu F1 giữ tại `backend/app/auth_service.py`.

## Frontend

[`packages/shared/src/constants.ts`](../packages/shared/src/constants.ts) xuất các giá trị dùng chung cho cả ba portal. Các hằng số API và quy tắc hiển thị phản chiếu giá trị backend; khi thay chính sách, cập nhật đồng bộ hai module và kiểm thử cả API lẫn giao diện. `SERVICE_TIME_SLOTS` tạo danh sách slot dùng chung cho F6/F7. Các portal tiếp tục sử dụng thời gian, sức chứa và trạng thái thực tế trả về từ API đối với từng nhà hàng.

Form F6 vẫn dùng `EVENT_VENUE_CAPACITY_FALLBACK = 200` khi dữ liệu sức chứa venue chưa có; đây là giá trị hiển thị dự phòng, khác với giới hạn API của F5.

Các kích thước trang dành riêng cho giao diện giữ nguyên: mặc định 20, tối đa 50, danh sách đặt bàn nhân viên 15, dashboard F7 8 và ưu đãi trang chủ 6. Cùng một hằng số được dùng cho request, điều hướng và nhãn phân trang tương ứng.

Ví dụ dữ liệu, nội dung điều khoản tự do của báo giá F6 (bao gồm thời gian hẹn do đối tác nhập), giờ gợi ý cụ thể F9, fixture, migration và giá trị kỳ vọng trong test phản ánh dữ liệu hoặc hợp đồng lịch sử, nên vẫn giữ nguyên.

## Kiểm chứng

Chạy `ruff check backend/app backend/tests`, `pytest backend/tests -q`, build ba portal, kiểm tra frontend hook và toàn bộ Playwright E2E với database thử nghiệm riêng. Các test hiện có kiểm tra slot, deadline, check-in/no-show, phân trang, sức chứa, nội dung email, xếp hạng F9 và luồng giao diện.
