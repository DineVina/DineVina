# Giảm round trip truy vấn backend

Backend chạy trên EC2 tại `ap-southeast-2` trong khi PostgreSQL nằm trên GCP và
được truy cập qua SSH tunnel. Với dữ liệu nhỏ, thời gian truy vấn không phải
nút cổ chai; độ trễ đến từ số round trip client/server trên đường truyền giữa
hai cloud.

## Thay đổi

- Engine SQLAlchemy không còn bật `pool_pre_ping` (bớt một `SELECT 1` mỗi
  request). Connection được tái tạo sau 300 giây và dùng TCP keepalive. Đánh
  đổi: sau khi database/tunnel khởi động lại, request đầu tiên dùng lại
  connection chết trong pool có thể lỗi một lần trước khi pool loại bỏ nó.
- `GET /api/venues`: trang kết quả dùng một truy vấn `JOIN` để lấy kèm món thay
  vì hai truy vấn `selectinload`.
- `GET /api/venues/{venue_id}`: lấy kèm danh sách món trong cùng một truy vấn.
- `get_or_create_settings`: khi không khóa dòng (`lock_row=False`), đọc kèm
  operating hours và blocked slots trong một truy vấn thay vì lazy-load từng
  quan hệ. Các thao tác ghi có `FOR UPDATE` giữ nguyên hành vi để tránh khóa
  trên outer join.

Không cache dữ liệu đặt chỗ, lịch trống hay cấu hình vận hành. Các thay đổi
trên chỉ giảm round trip, không xóa khoảng cách địa lý giữa hai cloud.

## Kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```

Để loại trừ việc đo trên máy chủ thật, so sánh thời gian phản hồi của
`/api/health` (không truy vấn DB sau khởi tạo), `/api/venues/filters` (một truy
vấn) và `/api/venues` từ trình duyệt, từ EC2, và từ `psql "$DATABASE_URL" -c
'\timing on' -c 'SELECT 1;'` chạy trên EC2.

Quyết định liên quan: [ADR 0015](adr/0015-backend-query-round-trips.md).
