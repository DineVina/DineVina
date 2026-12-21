# Điều hướng thanh header giữa các cổng (Navigation Bar)

## Hành vi hiện tại

Thành phần điều hướng dùng chung nằm tại `packages/shared/src/components/SiteChrome.tsx`:

- **Customer Web (`apps/web`, `SiteHeader` — desktop & mobile):**
  - Chỉ hiển thị các mục điều hướng dành cho thực khách: `Khám phá`, `Ưu đãi`, `Đặt tiệc`, `Giới thiệu`.
  - Đã bỏ liên kết `Dành cho nhà hàng` khỏi thanh điều hướng chính và `.mobile-subnav` (không hiển thị link chuyển sang cổng đối tác hay cổng quản trị trên navbar của khách hàng).
- **Partner Portal (`apps/partner`, `PortalHeader` với `portal="partner"`):**
  - Hiển thị `Trang thực khách` và `Cổng đối tác`.
  - Đã bỏ liên kết `Cổng quản trị` khỏi thanh điều hướng của cổng đối tác.
- **Admin Portal (`apps/admin`, `PortalHeader` với `portal="admin"`):**
  - Vẫn hiển thị đầy đủ `Trang thực khách`, `Cổng đối tác` và `Cổng quản trị` (trạng thái `active`).

## Cách kiểm tra

```bash
./scripts/frontend.sh check:files
./scripts/frontend.sh build
```

Kiểm tra thủ công trên trình duyệt (hoặc qua `./scripts/frontend.sh dev:web`, `dev:partner`, `dev:admin`):

1. Mở Customer Web (`http://127.0.0.1:5173`): thanh điều hướng trên desktop và mobile chỉ có `Khám phá`, `Ưu đãi`, `Đặt tiệc`, `Giới thiệu`.
2. Mở Partner Portal (`http://127.0.0.1:5174`): thanh điều hướng chỉ có `Trang thực khách` và `Cổng đối tác`, không có `Cổng quản trị`.
3. Mở Admin Portal (`http://127.0.0.1:5175`): thanh điều hướng hiển thị `Trang thực khách`, `Cổng đối tác` và `Cổng quản trị`.
