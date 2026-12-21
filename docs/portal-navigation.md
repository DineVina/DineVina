# Điều hướng thanh header giữa các cổng (Navigation Bar)

## Hành vi hiện tại

Thành phần điều hướng dùng chung nằm tại `packages/shared/src/components/SiteChrome.tsx`:

- **Customer Web (`apps/web`, `SiteHeader` — desktop & mobile):**
  - Chỉ hiển thị các mục điều hướng dành cho thực khách: `Khám phá`, `Ưu đãi`, `Đặt tiệc`, `Giới thiệu`.
  - Đã bỏ liên kết `Dành cho nhà hàng` khỏi thanh điều hướng chính và `.mobile-subnav` (không hiển thị link chuyển sang cổng đối tác hay cổng quản trị trên navbar của khách hàng).
- **Partner Portal (`apps/partner`, `PortalHeader` với `portal="partner"`):**
  - Hiển thị `Trang thực khách` và `Cổng đối tác`.
  - Đã bỏ liên kết `Cổng quản trị` khỏi thanh điều hướng của cổng đối tác.
- **Admin Portal (`apps/admin`, `PortalHeader` với `portal="admin"` & `SiteFooter` với `portal="admin"`):**
  - `PortalHeader` chỉ hiển thị `Trang thực khách` và `Cổng quản trị` (trạng thái `active`). Đã ẩn liên kết `Cổng đối tác`.
  - `SiteFooter` khi truyền `portal="admin"` sẽ ẩn liên kết `Đối tác`.

## Cách ly backend và reverse proxy cho Admin Portal

- `backend/app/security.py` (`is_path_allowed_for_portal`): origin của Admin Portal (`portal == "admin"`) bị chặn gọi cả `/api/partner` và `/api/reservations` với HTTP `403 FORBIDDEN_PORTAL_ORIGIN`.
- `deployment/gcp-frontend/nginx-sites.conf` (server block `dinevina-admin.duckdns.org`): trả `403 FORBIDDEN_PORTAL_ORIGIN` cho `/api/partner/` và `/api/reservations`.
- `backend/app/main.py` (`_PARTNER_DEPENDENCY`) và `backend/app/availability_service.py` (`ensure_partner_access`): chỉ cho phép vai trò `partner_staff` truy cập các endpoint `/api/partner/*` (bao gồm 3 endpoint F7: `availability-settings`, `blocked-slots`, `dashboard`). Tài khoản `administrator` bị từ chối với HTTP `403 FORBIDDEN_ROLE`.

## Cách kiểm tra

```bash
./scripts/frontend.sh check:files
./scripts/frontend.sh build
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_auth_cross_origin.py backend/tests/test_rbac_roles.py backend/tests/test_f7_availability_dashboard.py -q
```

Kiểm tra thủ công trên trình duyệt (hoặc qua `./scripts/frontend.sh dev:web`, `dev:partner`, `dev:admin`):

1. Mở Customer Web (`http://127.0.0.1:5173`): thanh điều hướng trên desktop và mobile chỉ có `Khám phá`, `Ưu đãi`, `Đặt tiệc`, `Giới thiệu`.
2. Mở Partner Portal (`http://127.0.0.1:5174`): thanh điều hướng chỉ có `Trang thực khách` và `Cổng đối tác`, không có `Cổng quản trị`.
3. Mở Admin Portal (`http://127.0.0.1:5175`): thanh điều hướng chỉ có `Trang thực khách` và `Cổng quản trị` (không có `Cổng đối tác`), footer không có liên kết `Đối tác`.
