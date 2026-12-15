# ADR 0001: Database tự quản lý trên GCP

- Ngày: 2026-12-15
- Trạng thái: Backend đã chuyển sang PostgreSQL GCP; các dịch vụ Supabase khác chưa chuyển

## Bối cảnh

Backend DineVina hiện chạy trên AWS EC2 theo thông tin của nhóm. Dữ liệu ứng dụng đang có trong Supabase Cloud; máy GCP từng chạy backend và vẫn có Nginx. Nhóm muốn chuyển database sang tự quản lý trên GCP, đồng thời xem xét Auth, Storage và chính sách truy cập hiện dùng.

## Quyết định

Backend EC2 sử dụng PostgreSQL tự quản lý trên GCP qua SSH tunnel giới hạn trong mạng Docker. Bản gộp giữ bản ghi EC2 khi trùng ID và bổ sung bản ghi Supabase còn thiếu. Supabase Cloud vẫn hoạt động; chưa chọn cách triển khai cuối cùng cho Auth, Storage và các API phụ thuộc Supabase.

## Hệ quả

- Nhóm chịu trách nhiệm vận hành PostgreSQL, bao gồm cập nhật, kiểm soát truy cập, giám sát, backup và kiểm thử khôi phục.
- Kết nối giữa AWS và GCP dùng SSH với host key được xác minh; PostgreSQL không mở ra Internet.
- PostgreSQL đơn thuần không cung cấp đầy đủ dịch vụ Supabase. Quyết định thành phần và cấu hình thay thế phải dựa trên kiểm kê và kiểm thử, không dựa vào số tài khoản hay bucket hiện có.
- Máy GCP hiện tại chỉ có khoảng 1 GB RAM; chưa đủ mức tối thiểu 4 GB RAM theo hướng dẫn Supabase cho bộ self-hosted đầy đủ. Cần nâng tài nguyên hoặc chọn máy khác nếu triển khai bộ đó.
- Cấu hình runtime trên EC2 đã đổi `DATABASE_URL`; Compose vẫn duy trì database EC2 cũ. Tunnel là container độc lập và phải được vận hành cùng deployment.

Chi tiết trạng thái, SSH và các bước tiếp theo: [gcp-database.md](../gcp-database.md).
