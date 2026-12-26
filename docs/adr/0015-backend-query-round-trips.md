# ADR 0015: Giảm round trip truy vấn backend thay vì thêm cache

- Ngày: 2026-12-26
- Trạng thái: Đã chấp nhận

## Bối cảnh

Backend EC2 ở `ap-southeast-2` truy vấn PostgreSQL trên GCP qua SSH tunnel.
Người dùng báo web chậm dù database chỉ có khoảng 2000 bản ghi. Chi phí thực
thi truy vấn rất nhỏ; thời gian chủ yếu nằm ở các round trip qua đường truyền
giữa hai cloud và số truy vấn tuần tự trong mỗi request.

Các phương án được xem xét:

1. Dựng Valkey/Redis trên EC2 để cache kết quả.
2. Mở PostgreSQL GCP trực tiếp ra Internet cho EC2 thay vì SSH tunnel.
3. Giảm round trip ngay trong code backend, giữ nguyên hạ tầng hiện có.

## Quyết định

Thực hiện phương án 3: tắt `pool_pre_ping`, dùng `joinedload` cho các quan hệ
nhỏ cần trả về ngay trong `/api/venues`, chi tiết nhà hàng và cấu hình vận
hành, đồng thời giữ connection pool với `pool_recycle` và TCP keepalive.

Chưa thêm Valkey ở giai đoạn này. Không cache reservation, availability hay cấu
hình vận hành.

## Lý do

- Với khoảng 2000 bản ghi, truy vấn PostgreSQL không phải nút cổ chai; cache
  không giúp các request ghi hoặc lần đọc đầu tiên và tạo thêm rủi ro dữ liệu
  cũ.
- Mở trực tiếp PostgreSQL ra Internet không giảm khoảng cách địa lý giữa hai
  cloud và làm tăng bề mặt tấn công.
- `joinedload` chỉ gộp các bảng quan hệ nhỏ, tránh N+1 round trip mà không đổi
  API contract.

## Hệ quả

- Giảm số round trip cho các endpoint đọc nhiều, nhưng độ trễ cơ bản vẫn là
  RTT giữa AWS và GCP. Giải pháp bền vững là đưa PostgreSQL về cùng EC2/VPC
  hoặc cùng region với backend.
- Bỏ `pool_pre_ping` chấp nhận khả năng một request lỗi hiếm gặp sau khi
  database hoặc tunnel khởi động lại, trước khi pool loại bỏ connection chết.
- Nếu sau này cần cache dùng chung nhiều worker, Valkey đặt cùng VPC, chỉ cho
  phép truy cập nội bộ, có TTL ngắn và chỉ dùng cho dữ liệu khám phá ít đổi.
- Chi tiết thay đổi và cách đo: [backend-query-round-trips.md](../backend-query-round-trips.md).
