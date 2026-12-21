# Ẩn công cụ kiểm tra phân quyền trên bản triển khai

Liên quan: issue #58, #53.

## Hành vi

- Bản build triển khai (cổng Đối tác, cổng Quản trị) không còn hiện công cụ dành cho dev:
  - Đối tác: mục "Kiểm tra phân quyền nâng cao" với nút "Thử gọi Admin API (403)", "Thử xem quán ngoài quyền (403)".
  - Quản trị: ô "Mã quản trị viên" sửa tay và mục "Kiểm tra phân quyền nâng cao" (403/401).
- Các công cụ này vẫn hiện khi:
  - chạy dev server (`bun run dev:partner`, `bun run dev:admin`, E2E), hoặc
  - mở URL kèm `?debug=rbac`, ví dụ `https://dinevina-partner.duckdns.org/?debug=rbac`. Dùng cách này khi demo phân quyền trên web thật.
- Ô "Nhà hàng" ở trang Tra cứu hỗ trợ (Quản trị) chỉ hiện tên quán, bỏ mã `v-hcmc-xxx`.
- Nhật ký trạng thái trên thẻ đặt bàn của Đối tác chỉ hiện vai trò người thao tác, bỏ ID nội bộ. Trang chi tiết của Quản trị vẫn giữ ID để tra cứu hỗ trợ.

Điều kiện bật nằm ở `isRbacDebugEnabled()` trong `packages/shared/src/utils/debugFlags.ts`.

## Kiểm tra

- `tests-e2e/partner-portal.spec.ts`, `tests-e2e/admin-portal.spec.ts` chạy trên dev server nên vẫn bấm được các nút probe.
- Kiểm tra tay bản build: `bun run build`, chạy `vite preview` cho `apps/partner` và `apps/admin`, đăng nhập. Không thấy mục "Kiểm tra phân quyền nâng cao"; thêm `?debug=rbac` vào URL thì thấy lại và probe trả đúng 403/401.
