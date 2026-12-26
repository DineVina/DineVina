# F2 — Onboarding nhà hàng: Đối tác gửi hồ sơ & Admin duyệt

Tài liệu mô tả kiến trúc dữ liệu, luồng trạng thái, API contract và cách kiểm thử nhóm chức năng **F2** (Issue `#104`, Spec `src/specs/007-f2-venue-onboarding/`).

## 1. Mô hình dữ liệu & Lịch sử kiểm duyệt

F2 mở rộng `venues` và bổ sung 2 bảng lịch sử trong PostgreSQL (`backend/app/models.py`):

- `venues` (`VenueModel`): bổ sung `owner_user_id`, `published_revision_id`, `latest_revision_id`, `created_by`, `updated_by`, `created_at`, `updated_at`. Khi nhà hàng ở trạng thái `approved`, `venues` giữ snapshot công khai để F3/F4/F5/F7/F8 đọc trực tiếp.
- `venue_revisions` (`VenueRevisionModel`): mỗi phiên bản hồ sơ (`revision_number = 1, 2, ...`) lưu đầy đủ 10+ trường thông tin (`name`, `description`, `address`, `district`, `cuisine`, `price_range`, `min_budget_vnd`, `max_budget_vnd`, `max_capacity`, `opening_hours`, `contact_phone`, `cover_image`, `amenities`, `tagline`), trạng thái phiên bản (`draft`, `pending`, `returned`, `approved`, `rejected`, `superseded`) và `decision_reason`.
- `venue_moderation_audits` (`VenueModerationAuditModel`): nhật ký bất biến theo thời gian (`created_draft`, `edited_draft`, `submitted`, `approved`, `returned`, `suspended`), ghi rõ `actor_id`, `actor_role`, `from_status`, `to_status`, `reason` và `created_at`.

### Luồng trạng thái & Quy tắc

1. **Bản nháp (`draft`) → Gửi duyệt (`pending`):** Đối tác tạo hồ sơ (`POST /api/partner/venues`) ở trạng thái `draft`. Khi `min_budget_vnd` và `max_budget_vnd` đều bằng `0` nhưng có `price_range` hợp lệ (VD: `350.000đ - 480.000đ`, `200K – 400K`, `1,5tr - 2tr`), `VenueWriteIn` tự suy ra cặp ngân sách VNĐ bằng `parse_price_range()`. Khi bấm **Gửi duyệt** (`POST /api/partner/venues/{id}/submit`), backend kiểm tra bắt buộc đủ 10 trường: tên, mô tả, địa chỉ, quận, loại ẩm thực, khoảng giá (`min_budget_vnd > 0`, `max_budget_vnd >= min_budget_vnd`), sức chứa (`> 0`), giờ mở cửa, số điện thoại hợp lệ và ảnh bìa (`http(s)://` hoặc `/...`). Thiếu trường bắt buộc trả `422 INCOMPLETE_VENUE_PROFILE` kèm danh sách `missing_fields` và giữ nguyên trạng thái `draft`. Migration `backend/migrations/versions/0008_backfill_venue_budgets.sql` backfill dữ liệu `0/0` cho 3 quán chi nhánh `v1`, `v2`, `v3` (`#149`).
2. **Admin duyệt (`approved`) hoặc Trả sửa (`returned`):**
   - **Duyệt:** Atomically đánh dấu revision đang `pending` là `approved`, cập nhật snapshot lên `venues` (`status = "approved"`, `published_revision_id`). Ngay lập tức nhà hàng xuất hiện trong tìm kiếm và trang chi tiết F3.
   - **Trả sửa:** Bắt buộc nhập `reason` không rỗng (`422` nếu rỗng). Hồ sơ chuyển `returned`, đối tác thấy lý do trực tiếp trên giao diện, chỉnh sửa (tạo bản nháp mới `rev #n+1`) và gửi duyệt lại.
3. **Bảo toàn bản đang công khai & Chống xung đột đồng thời:**
   - Khi đối tác sửa một nhà hàng đã `approved`, bản nháp mới (`rev #n+1`) không làm mất dữ liệu đang hiển thị trên F3 cho tới khi Admin duyệt bản mới.
   - Các thao tác `PUT`, `submit`, `approve`, `return` kiểm tra `expected_revision` / `revision_id` (kèm `SELECT ... FOR UPDATE` trên PostgreSQL) và trả `409 REVISION_CONFLICT` nếu phiên bản đã cũ.

Trong form hồ sơ, đối tác chọn giờ bắt đầu và kết thúc bằng các danh sách cuộn riêng cho giờ và phút theo hệ 24 giờ, từ `00:00` đến `23:59`. Chỉ chọn được giờ kết thúc sau giờ bắt đầu trong cùng ngày; nếu đổi giờ bắt đầu sang bằng hoặc sau giờ kết thúc, cần chọn lại giờ kết thúc. Giờ được lưu theo định dạng `HH:MM - HH:MM`. Giá hiển thị tự tạo từ giá tối thiểu và tối đa mỗi khi lưu hồ sơ; không cần nhập nhãn giá. Nếu hồ sơ cũ có giờ ở định dạng khác, cần chọn lại giờ trước khi lưu.

Form hồ sơ hỗ trợ chọn ảnh bìa JPG/PNG/WebP tối đa 5 MiB từ thiết bị; ảnh được tải lên kho RustFS qua backend, xem trước và giữ nguyên nếu upload thất bại. Xem [runbook ảnh bìa](../deployment/rustfs/README.md) về cấu hình và trạng thái triển khai.

## 2. API Endpoints theo 3 Portal

- **Partner (`apps/partner`, yêu cầu `partner_staff` sở hữu nhà hàng):**
  - `GET /api/partner/venues?status=`
  - `POST /api/partner/venues` (tạo bản nháp, gán `owner_user_id = actor.user_id`)
  - `GET /api/partner/venues/{venue_id}`
  - `PUT /api/partner/venues/{venue_id}`
  - `POST /api/partner/venues/{venue_id}/submit`
- **Admin (`apps/admin`, yêu cầu `administrator`):**
  - `GET /api/admin/venues?status=&district=&q=&page=&page_size=`
  - `GET /api/admin/venues/{venue_id}`
  - `POST /api/admin/venues/{venue_id}/approve`
  - `POST /api/admin/venues/{venue_id}/return`
  - `POST /api/admin/venues/{venue_id}/suspend`
- **Public (`apps/web`, F3):**
  - `GET /api/venues`, `GET /api/venues/filters`, `GET /api/venues/{venue_id}` chỉ trả nhà hàng có `VenueModel.status == "approved"`.

## 3. Migration & Seed tương thích

- Migration forward-only: `backend/migrations/versions/0004_f2_venue_onboarding.sql` (thêm cột mới trên `venues` và tạo `venue_revisions`, `venue_moderation_audits` với `IF NOT EXISTS`).
- `seed_f2_onboarding()` trong `backend/app/seed.py` backfill revision #1 và audit lịch sử idempotent cho các nhà hàng fixture F3 (giữ nguyên số lượng 26 bản ghi / 20 bản ghi `approved`). Hàm chỉ query các venue còn thiếu `latest_revision_id` (`WHERE latest_revision_id IS NULL`) và commit theo batch 500 bản ghi, nên startup không còn load/insert toàn bộ bảng venues mỗi lần deploy — chi tiết xem [ADR 0008](adr/0008-startup-seed-backfill-batching.md). Regression test: `backend/tests/test_seed_backfill.py`.

## 4. Lệnh kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
./scripts/frontend.sh check:files
./scripts/frontend.sh typecheck
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```

Tiện ích được chọn nhiều mục từ `GET /api/venues/filters`, dựa trên các tiện ích đã chuẩn hóa của nhà hàng được duyệt; hồ sơ mới không tự chọn tiện ích. Khi sửa hồ sơ cũ, tiện ích ngoài danh sách vẫn hiển thị và được giữ lại cho đến khi đối tác bỏ chọn. Nếu không tải được danh sách, đối tác có thể thử tải lại; form không cho nhập tiện ích tự do.

Các tên Wi-Fi cũ, bao gồm `Wi-Fi miễn phí` và `free_wifi`, được gộp thành `Wi-Fi` khi lưu và khi tìm kiếm. Migration `0011_normalize_wifi_amenities.sql` gộp dữ liệu hiện có trong nhà hàng và các phiên bản hồ sơ, giữ thứ tự và những tiện ích khác. Triển khai migration theo [hướng dẫn migration](../backend/migrations/README.md) trước khi kiểm tra dữ liệu PostgreSQL.
