# Luồng tích hợp PA4 sau đồng bộ `dev`

## Đăng nhập và quyền đối tác

Ba cổng dùng tài khoản F1, mật khẩu được băm bằng scrypt và phiên có chữ ký; backend kiểm tra người dùng, trạng thái và membership trong database. Customer khôi phục phiên còn hợp lệ sau reload. Không tạo phiên khi đăng nhập lỗi mạng. Khi partner tạo hồ sơ F2, hệ thống tạo membership owner trong cùng transaction; portal làm mới scope để có thể chọn nhà hàng ngay. Thu hồi membership chặn cả F2/F4/F5/F7/F8 kể cả khi `owner_user_id` vẫn ghi chủ cũ. Dữ liệu owner cũ thiếu membership cần được quản trị viên rà soát, không tự cấp lại quyền đã thu hồi.

Tham khảo [FastAPI security tutorial](https://github.com/fastapi/fastapi/blob/master/docs/en/docs/tutorial/security/oauth2-jwt.md) và [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html). Đây là auth cho ứng dụng môn học; chưa bổ sung IdP hay framework mới. Logout hiện xóa cookie và token phía trình duyệt, không thu hồi một bearer token đã sao chép; đổi mật khẩu thu hồi các phiên qua token version. Email xác minh/đặt lại mật khẩu cần cấu hình SMTP; khi tắt gửi email, token reset không được ghi vào log.

## Khám phá và đặt tiệc

F3 lọc sức chứa nhóm, ưu đãi, phòng riêng, khu vực, món ăn, giá và tiện ích trước phân trang. Nhãn khu vực và một số loại ẩm thực Việt/Anh được ánh xạ tương đương; ẩn các bộ lọc chưa có dữ liệu đáng tin cậy. Sort mặc định là đánh giá; không gắn nhãn “phù hợp nhất” cho cùng một thứ tự. Bước chọn giờ hiển thị đầy đủ `HH:mm`.

F6 dùng implementation đã có trên `dev`: yêu cầu và báo giá nhiều phiên bản ở Customer/Partner, kiểm toán Admin và ledger sức chứa nhiều khung giờ dùng chung F5/F7/F9. Chọn nhà hàng trong popup tiệc tải các trang danh sách thay vì chỉ lấy trang F3 đang xem. Không áp dụng migration hoặc service F6 từ nhánh cũ.

Kiểm tra: `PYTHONPATH=backend .venv/bin/pytest backend/tests -q`, `bun run typecheck`, `bun run build`, `bun run test:e2e`, `./scripts/frontend.sh check:files`. Test migration PostgreSQL chỉ chạy trên database dùng một lần theo hướng dẫn `backend/migrations/README.md`.
