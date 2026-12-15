# ADR 0001: Database tự quản lý trên GCP

- Ngày: 2026-12-15
- Trạng thái: Đang chuẩn bị; đã sao chép và thử nghiệm, chưa chuyển ứng dụng

## Bối cảnh

Backend DineVina hiện chạy trên AWS EC2 theo thông tin của nhóm. Dữ liệu ứng dụng đang có trong Supabase Cloud; máy GCP từng chạy backend và vẫn có Nginx. Nhóm muốn chuyển database sang tự quản lý trên GCP, đồng thời xem xét Auth, Storage và chính sách truy cập hiện dùng.

## Quyết định

Mục tiêu là đặt PostgreSQL tự quản lý trên GCP và kết nối backend EC2 với database đó. Đã sao chép Supabase và database EC2 vào các database thử nghiệm riêng; bản gộp giữ bản ghi EC2 khi trùng ID và bổ sung bản ghi Supabase còn thiếu. Ứng dụng đang chạy và Supabase Cloud chưa chuyển đổi. Chưa chọn cách triển khai cuối cùng cho Auth, Storage và các API phụ thuộc Supabase; cần kiểm kê và bảo đảm các hành vi cần thiết trước khi chuyển đổi.

## Hệ quả

- Nhóm chịu trách nhiệm vận hành PostgreSQL, bao gồm cập nhật, kiểm soát truy cập, giám sát, backup và kiểm thử khôi phục.
- Kết nối giữa AWS và GCP cần có thiết kế mạng và mã hóa phù hợp; không mặc định mở database ra Internet.
- PostgreSQL đơn thuần không cung cấp đầy đủ dịch vụ Supabase. Quyết định thành phần và cấu hình thay thế phải dựa trên kiểm kê và kiểm thử, không dựa vào số tài khoản hay bucket hiện có.
- Máy GCP hiện tại chỉ có khoảng 1 GB RAM; chưa đủ mức tối thiểu 4 GB RAM theo hướng dẫn Supabase cho bộ self-hosted đầy đủ. Cần nâng tài nguyên hoặc chọn máy khác nếu triển khai bộ đó.
- Chưa thay đổi cấu hình ứng dụng hoặc pipeline; cấu hình Compose trên EC2 hiện vẫn được tài liệu hóa riêng.

Chi tiết trạng thái, SSH và các bước tiếp theo: [gcp-database.md](../gcp-database.md).
