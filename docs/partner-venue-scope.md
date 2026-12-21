# Phạm vi nhà hàng trong cổng đối tác

Liên quan: issue #172.

## Hành vi

- Đối tác chỉ thấy và thao tác trên các nhà hàng mình sở hữu. Danh sách này lấy từ `owned_venue_ids` của phiên đăng nhập, tức bảng `user_venue_memberships` trong DB (`backend/app/auth.py`, `_resolve_actor_from_db`).
- Tab "Xử lý đặt bàn" hiển thị "Nhà hàng bạn quản lý" ở dạng chỉ đọc. Đã bỏ ô "Mã nhân viên" và các nút "+ <tên quán>" còn sót lại từ demo F5 (thời client tự gửi header `X-Partner-Venues`).
- "Lọc theo nhà hàng" chỉ liệt kê nhà hàng của tài khoản.
- Mục "Kiểm tra phân quyền nâng cao" vẫn giữ để chứng minh backend chặn đúng (403 `FORBIDDEN_ROLE`, `FORBIDDEN_VENUE`).

## Cấp quyền nhà hàng

- Đối tác đăng ký hoặc tạo nhà hàng ở tab "Hồ sơ nhà hàng"; backend tự tạo membership `owner`.
- Không thêm membership bằng tay trên DB prod nếu không có thống nhất của nhóm. Kiểm tra membership bằng câu SQL trong hướng dẫn vận hành VPS.

## Kiểm tra

- `tests-e2e/partner-portal.spec.ts`: đăng nhập `partner2@dinevina.vn` (chỉ sở hữu `v-hcmc-002`), kiểm tra chỉ có 1 chip, không có nút thêm quán và bộ lọc không có `v-hcmc-001`.
