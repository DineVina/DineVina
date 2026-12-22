# Phạm vi nhà hàng trong cổng đối tác

Liên quan: issue #172.

## Hành vi

- Đối tác chỉ thấy và thao tác trên các nhà hàng mình sở hữu. Danh sách này lấy từ `owned_venue_ids` của phiên đăng nhập, tức bảng `user_venue_memberships` trong DB (`backend/app/auth.py`, `_resolve_actor_from_db`).
- Tab "Xử lý đặt bàn" hiển thị "Nhà hàng bạn quản lý" ở dạng chỉ đọc. Đã bỏ ô "Mã nhân viên" và các nút "+ <tên quán>" còn sót lại từ demo F5 (thời client tự gửi header `X-Partner-Venues`).
- "Lọc theo nhà hàng" chỉ liệt kê nhà hàng của tài khoản.
- Mục "Kiểm tra phân quyền nâng cao" (403 `FORBIDDEN_ROLE`, `FORBIDDEN_VENUE`) chỉ hiện khi chạy dev hoặc mở URL kèm `?debug=rbac`. Xem [rbac-debug-panel.md](rbac-debug-panel.md).

## Cấp quyền nhà hàng

- Đối tác đăng ký hoặc tạo nhà hàng ở tab "Hồ sơ nhà hàng"; backend tự tạo membership `owner`.
- Không thêm membership bằng tay trên DB prod nếu không có thống nhất của nhóm. Kiểm tra membership bằng câu SQL trong hướng dẫn vận hành VPS.

## Tài khoản seed

- Mỗi quán seed chỉ có một partner seed sở hữu: `partner@dinevina.vn` có `v-hcmc-001`, `v-hcmc-002`; `partner2@dinevina.vn` có `v-hcmc-003`.
- Database đã seed bởi bản cũ (partner2 dùng chung `v-hcmc-002`) được dọn tự động khi backend khởi động: `seed_f1_accounts()` chỉ xóa đúng cặp `seed-partner-002` / `v-hcmc-002` trong `_RETIRED_SEED_MEMBERSHIPS`, không đụng membership của tài khoản thật.
- Trên prod, tài khoản seed chỉ tồn tại khi đặt `SEED_*_PASSWORD`; membership thêm tay cho tài khoản khác không bị seed thay đổi.

## Kiểm tra

- `backend/tests/test_f1_auth.py::test_seeded_partners_do_not_share_venues`: giả lập DB cũ có membership dùng chung, chạy lại seed và kiểm tra partner2 chỉ còn `v-hcmc-003`, mỗi quán seed chỉ có một partner seed.

- `tests-e2e/partner-portal.spec.ts`: đăng nhập `partner2@dinevina.vn` (chỉ sở hữu `v-hcmc-003`), kiểm tra chỉ có 1 chip, không có nút thêm quán và bộ lọc không có `v-hcmc-001`, `v-hcmc-002`.
