# F4 — Quản lý menu đối tác & xem menu cập nhật

Tài liệu mô tả hành vi, API contract và migration của nhóm chức năng **F4** (Issue `#105`, Spec `src/specs/008-f4-menu-management/`).

## 1. API Endpoints (Partner CRUD)

Yêu cầu actor role `partner_staff` và `venue_id` thuộc danh sách nhà hàng sở hữu (`401 AUTH_REQUIRED`, `403 FORBIDDEN_ROLE` cho `customer`/`administrator`, `403 VENUE_ACCESS_DENIED` nếu không sở hữu `venue_id`):

- `GET /api/partner/venues/{venue_id}/dishes` — Trả toàn bộ món chưa xóa (`deleted_at IS NULL`) của nhà hàng, nhóm theo `menu_categories`, kèm `available_categories`.
- `POST /api/partner/venues/{venue_id}/dishes` — Tạo món mới (`201`, `revision = 1`). Kiểm tra:
  - `name`: chuỗi không rỗng sau trim (`1..200` ký tự).
  - `price_vnd`: số nguyên không âm (`>= 0`); từ chối số âm, số thập phân, boolean (`422`).
  - `category_name`: thuộc danh mục tiếng Việt chuẩn (`Khai vị`, `Món chính`, `Món lẩu`, `Món nướng`, `Hải sản`, `Món chay`, `Món ăn kèm`, `Tráng miệng`, `Đồ uống`, `Set menu / Combo`) hoặc các danh mục sẵn có từ dữ liệu seed (`f3_venues_fixture.json`).
  - `image_url`: rỗng hoặc `http://`, `https://`, `/...`.
- `PUT /api/partner/venues/{venue_id}/dishes/{dish_id}` — Cập nhật thông tin món, `is_signature`, `is_available`; nếu gửi `expected_revision` khác `dish.revision` hiện tại sẽ trả `409 REVISION_CONFLICT`.
- `DELETE /api/partner/venues/{venue_id}/dishes/{dish_id}?expected_revision=...` — Soft-delete (`deleted_at` được gán timestamp, `revision` tăng 1). Món bị xóa ẩn khỏi danh sách partner, F3 detail, F3 search và `signature_dishes_preview`, nhưng vẫn giữ bản ghi audit trong PostgreSQL.

## 2. Hiển thị khách hàng (F3)

- `GET /api/venues` và `GET /api/venues/{venue_id}` lọc `DishModel.deleted_at IS NULL` và vẫn giữ chặt điều kiện `VenueModel.status == "approved"`.
- `apps/web/src/VenueDetailModal.tsx` (nay là `VenueDetailPanels.tsx`, xem `docs/customer-ui-v2.md`) bỏ hoàn toàn `fallbackMenu` cứng, nhóm món theo `menu_categories`, hiển thị badge `Món đặc trưng`, `dietary_tags`, làm mờ và gắn nhãn `Hết món` khi `!is_available`, và hiển thị empty state khi thực đơn trống.
- `apps/partner/src/PartnerMenu.tsx` cung cấp tab `Quản lý menu` trên Cổng đối tác (`apps/partner`), dùng `@dinevina/shared` (`partnerMenuApi`).

## 3. Database Migration & CI Baseline

- Migration mới: `backend/migrations/versions/0001_f4_menu_audit_soft_delete.sql` (thêm `revision`, `deleted_at`, `created_at`, `updated_at`, `updated_by` và index `ix_dishes_deleted_at` với `IF NOT EXISTS`).
- `backend/app/migrate.py` bổ sung `create_baseline_schema()` để `backend/tests/test_migration_runner.py` và job `containers` trong `.github/workflows/ci.yml` dựng đúng schema baseline ngày `2026-12-18` từ `backend/app/migration_baseline.json` trước khi chạy `apply_migrations()`, tránh lệch với `Base.metadata.create_all()` khi model đã tiến hóa.

## 4. Lệnh kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
./scripts/frontend.sh check:files
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```
