# Luồng tích hợp PA4

## Quyền và phiên

Với partner, mỗi request hợp nhất các nhà hàng có `owner_user_id` trùng user đã xác thực với scope hiện có. Sau khi tạo hồ sơ F2, portal tải lại scope từ phiên hiện tại; không cần đăng nhập lại. Tài khoản demo và scope do client nhập chỉ dành cho môi trường demo. Customer Web khôi phục phiên hợp lệ sau reload; nếu API đăng nhập không truy cập được thì hiển thị lỗi, không tự tạo trạng thái đăng nhập giả.

## Khám phá

Danh sách hiển thị theo trang, backend áp dụng khu vực, món ăn, giá, tiện ích, phòng riêng, số khách và ưu đãi trước khi phân trang. Khu vực và một số loại ẩm thực Việt/Anh có mapping tương thích. Các bộ lọc chưa có ngữ nghĩa dữ liệu đáng tin cậy được ẩn. Sắp xếp hỗ trợ đánh giá hoặc giá tăng; không giả lập thứ tự “phù hợp nhất”. Chọn giờ mong muốn hiển thị giờ đầy đủ `HH:mm`.

## Yêu cầu tiệc F6

Customer đăng nhập, chọn **Gửi yêu cầu đặt tiệc**, điền nhà hàng, liên hệ, ngày giờ, số khách và ngân sách. Theo dõi, phản hồi hoặc chấp nhận đề xuất tại **Lịch của tôi → Sự kiện**. Partner mở **Yêu cầu tiệc**, chọn yêu cầu, có thể yêu cầu làm rõ, đóng kèm lý do hoặc gửi phiên bản đề xuất. Khi khách chấp nhận, partner xác nhận sau kiểm tra sức chứa. Đề xuất/hội thoại và trạng thái được lưu trong database. Xem [ADR 0005](adr/0005-event-inquiry-lifecycle.md) về transaction, migration và các giới hạn.

Kiểm thử: `PYTHONPATH=backend .venv/bin/pytest backend/tests -q`, `bun run typecheck`, `bun run build`, `bun run test:e2e`, `./scripts/frontend.sh check:files`. Chạy test với PostgreSQL test hoặc SQLite mới riêng biệt; không xóa database local hiện có.
