# F8 — Khuyến mãi & Kiểm duyệt nội dung nhà hàng

Tài liệu mô tả kiến trúc, hợp đồng API, quy tắc kiểm duyệt theo revision và cách kiểm thử nhóm chức năng **F8** (Issue `#107`, Spec `src/specs/010-f8-promotions-content/`).

## 1. Mô hình dữ liệu & Luồng trạng thái

F8 lưu trữ theo 3 bảng trong PostgreSQL (`backend/app/models.py`):

- `promotions` (`PromotionModel`): đại diện khuyến mãi/nội dung gắn với một `venue_id`, giữ `lifecycle_status` (`draft`, `pending`, `approved`, `rejected`, `withdrawn`, `suspended`), `latest_revision_id` và `published_revision_id`.
- `promotion_revisions` (`PromotionRevisionModel`): mỗi lần tạo mới hoặc chỉnh sửa sau khi đã gửi/duyệt sẽ tạo một phiên bản (`revision_number = 1, 2, ...`) bất biến lịch sử, lưu `title`, `description`, `discount_type` (`percent` | `amount_vnd` | `none`), `discount_value`, `conditions`, `image_url`, `starts_at`, `ends_at`, `status` và `decision_reason`.
- `promotion_moderation_audits` (`PromotionModerationAuditModel`): nhật ký kiểm duyệt bất biến theo thứ tự thời gian (`created_draft`, `edited_draft`, `submitted`, `approved`, `rejected`, `withdrawn`, `suspended`).

### Quy tắc chuyển trạng thái & Bảo toàn phiên bản đang chạy

1. **Tạo mới → `draft` → `submit` (`pending`):** Đối tác tạo khuyến mãi ở trạng thái `draft`, sau đó bấm **Gửi duyệt** (`POST .../submit`) để chuyển sang `pending`.
2. **Sửa khuyến mãi đã duyệt:** Khi đối tác sửa khuyến mãi đã có `published_revision_id`, hệ thống tạo `draft` revision mới (`revision_number + 1`). Phiên bản `published_revision` cũ **vẫn tiếp tục hiển thị** cho khách hàng cho tới khi phiên bản mới được Admin duyệt thay thế, hết hạn, bị đối tác rút (`withdraw`) hoặc bị Admin tạm ngưng (`suspend`).
3. **Từ chối & Tạm ngưng:** Admin bắt buộc nhập `reason` không rỗng (`422` nếu rỗng). Lý do hiển thị trực tiếp cho đối tác để chỉnh sửa và gửi lại bản mới.
4. **Chống ghi đè đồng thời:** Các thao tác sửa, gửi duyệt và kiểm duyệt hỗ trợ `revision_id` / `expected_revision` (kèm khóa hàng `FOR UPDATE` trên PostgreSQL) và trả `409 REVISION_CONFLICT` nếu phiên bản đã cũ hoặc vừa được xử lý.

## 2. Quy tắc hiệu lực công khai (`[starts_at, ends_at)`)

Khuyến mãi chỉ xuất hiện trên `GET /api/promotions`, `GET /api/venues` (`active_promotions`), `GET /api/venues/{venue_id}` và giao diện khách (`apps/web`) khi thỏa mãn đồng thời:

- `VenueModel.status == "approved"` (nhà hàng đã được duyệt công khai; nhà hàng `pending`/`returned`/`rejected`/`suspended` không bao giờ lộ ưu đãi),
- `PromotionModel.lifecycle_status` không thuộc `withdrawn` / `suspended`,
- `published_revision_id` trỏ tới revision có `status == "approved"`,
- Thời điểm hiện tại nằm trong khoảng `starts_at <= now < ends_at` theo múi giờ `Asia/Ho_Chi_Minh` (`+07:00`).

Bộ lọc tìm nhà hàng có hai lựa chọn: **Ưu đãi** (`offer=any`) tìm nhà hàng có ít nhất một khuyến mãi công khai đang hiệu lực; **Giá gốc** (`offer=none`) tìm nhà hàng không có khuyến mãi công khai đang hiệu lực. Khi chưa chọn bộ lọc, cả hai nhóm đều xuất hiện. Mức giảm và phạm vi áp dụng phụ thuộc điều kiện của từng chương trình, không mặc định áp dụng cho mọi món; xem tab Ưu đãi của nhà hàng để biết chi tiết. Giá thực đơn vẫn là giá niêm yết.

## 3. API Endpoints theo 3 Portal

- **Public (`apps/web`):**
  - `GET /api/promotions?venue_id=&kind=&page=&page_size=`
  - `GET /api/venues` & `GET /api/venues/{venue_id}` (kèm `active_promotions[]`)
- **Partner (`apps/partner`, yêu cầu `partner_staff` sở hữu `venue_id`):**
  - `GET /api/partner/venues/{venue_id}/promotions?status=`
  - `POST /api/partner/venues/{venue_id}/promotions` (tạo `draft`)
  - `PUT /api/partner/venues/{venue_id}/promotions/{promotion_id}` (sửa `draft` hoặc tạo `draft` revision kế tiếp)
  - `POST /api/partner/venues/{venue_id}/promotions/{promotion_id}/submit`
  - `POST /api/partner/venues/{venue_id}/promotions/{promotion_id}/withdraw`
- **Admin (`apps/admin`, yêu cầu `administrator`):**
  - `GET /api/admin/promotions?status=&venue_id=&kind=&q=&page=&page_size=`
  - `GET /api/admin/promotions/{promotion_id}`
  - `POST /api/admin/promotions/{promotion_id}/approve`
  - `POST /api/admin/promotions/{promotion_id}/reject`
  - `POST /api/admin/promotions/{promotion_id}/suspend`

## 4. Migration & Dữ liệu mẫu

- Migration forward-only: `backend/migrations/versions/0002_f8_promotions_moderation.sql` (tạo 3 bảng và các index với `IF NOT EXISTS`).
- `backend/app/migrate.py` bổ sung `create_baseline_schema()` từ `backend/app/migration_baseline.json` để `test_migration_runner.py` và CI Compose smoke test khởi tạo đúng baseline trước khi chạy `python -m app.migrate`.
- Fixture mẫu có nhãn minh bạch (`Sample Data — PA5 F8 Fixture`): `backend/app/fixtures/f8_promotions_fixture.json`, được seed idempotent qua `seed_f8_promotions()`.

## 5. Lệnh kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
./scripts/frontend.sh check:files
./scripts/frontend.sh typecheck
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```
