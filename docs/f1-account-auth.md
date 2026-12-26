# F1 — Xác thực tài khoản, hồ sơ người dùng & quyền sở hữu nhà hàng (#103)

Tài liệu kỹ thuật cho hệ thống authentication thật của DineVina (xem quyết định kiến trúc tại [ADR 0005](./adr/0005-f1-real-authentication-and-venue-memberships.md) và đặc tả tại [Spec Kit 006](../src/specs/006-f1-accounts-profiles/spec.md)).

## 1. Kiến trúc & thay đổi chính

- **Gỡ bỏ hoàn toàn chế độ demo:**
  - Xóa `AUTH_ALLOW_DEMO_HEADERS`, `AUTH_ALLOW_DEMO_LOGIN`, endpoint `POST /api/auth/session`, và mọi logic đọc `X-User-Id`, `X-User-Role`, `X-Partner-Venues` khỏi `backend/app/auth.py`, `backend/app/main.py` CORS headers, `.env.example`, `deployment/compose.prod.yaml`, và frontend API clients (`@dinevina/shared`).
  - Xóa `demoCustomerId` và dữ liệu đặt bàn giả `confirmedSample()` (`DV-MAU01`) trên `apps/web`.
- **Database schema (`backend/migrations/versions/0005_f1_accounts_auth.sql`):**
  - `users`: lưu `email` (unique, lowercase), `phone` (unique, chuẩn hóa `0xxxxxxxxx`), `full_name`, `password_hash` (`scrypt` + salt ngẫu nhiên 16 byte), `role` (`customer` | `partner_staff` | `administrator`), `status`, `preferences` (JSON), `failed_login_attempts`, `locked_until`, `token_version`.
  - `user_venue_memberships`: ánh xạ `(user_id, venue_id)` (FK → `users.id`, `venues.id`, `ON DELETE CASCADE`) là nguồn sự thật duy nhất cho phạm vi nhà hàng của đối tác (`owned_venue_ids`).
  - `password_reset_tokens`: lưu SHA-256 `token_hash`, hạn 30 phút (`expires_at`), dùng một lần (`used_at`).
- **Xác thực request (`get_current_actor`):**
  - Chỉ chấp nhận `Authorization: Bearer <token>` hoặc `HttpOnly` cookie `dinevina_session`.
  - Kiểm tra chữ ký HMAC-SHA256, thời hạn `exp`, trạng thái tài khoản `active`, khớp `token_version` (đổi mật khẩu sẽ thu hồi ngay mọi phiên cũ), và nạp `owned_venue_ids` trực tiếp từ `user_venue_memberships`.
  - Giữ nguyên kiểm tra ranh giới portal origin (`FORBIDDEN_PORTAL_ORIGIN`) từ ADR 0003.

## 2. Danh sách API

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Đăng ký khách hàng (`role = customer`), yêu cầu xác minh email trước khi đăng nhập. Trả `409 EMAIL_TAKEN` / `PHONE_TAKEN` khi trùng. |
| `POST` | `/api/auth/partner/register` | Public | Đăng ký đối tác (`role = partner_staff`), tạo hồ sơ nhà hàng ở trạng thái `draft`, gắn membership và yêu cầu xác minh email. |
| `POST` | `/api/auth/login` | Public | Đăng nhập bằng email hoặc SĐT Việt Nam + mật khẩu. Khóa tạm 15 phút sau 5 lần sai (`423 ACCOUNT_LOCKED`). Kiểm tra đúng cổng (`403 WRONG_PORTAL` ở web/partner; `401 INVALID_CREDENTIALS` chung ở admin). |
| `GET` | `/api/auth/session` | Đã đăng nhập | Trả thông tin phiên hiện tại từ DB (`user_id`, `role`, `owned_venue_ids`, `email`, `full_name`, `phone`, `preferences`). |
| `DELETE` | `/api/auth/session` | Public | Đăng xuất, xóa cookie `dinevina_session`. |
| `POST` | `/api/auth/forgot-password` | Public | Luôn trả `200` (không lộ email có tồn tại hay không). Gửi email SMTP khi `PASSWORD_RESET_EMAIL_ENABLED=true`, còn khi tắt chỉ ghi thông báo đã tắt gửi email. |
| `POST` | `/api/auth/reset-password` | Public | Đặt mật khẩu mới từ token dùng 1 lần, tăng `token_version` để thu hồi phiên cũ và mở khóa `locked_until`. |
| `GET` | `/api/me` | Đã đăng nhập | Lấy hồ sơ người dùng đang đăng nhập. |
| `PUT` | `/api/me` | Đã đăng nhập | Cập nhật `full_name`, `phone`, `preferences` (không cho phép sửa `role`, `status`, hay `owned_venue_ids`). |

## 3. Tài khoản seed cho môi trường local/dev

Hàm `seed_f1_accounts()` chạy idempotent trong `ensure_db_seeded()`:

| Vai trò | Email | ID | Nhà hàng sở hữu (`user_venue_memberships`) | Biến env override mật khẩu |
| --- | --- | --- | --- | --- |
| `customer` | `minhanh@dinevina.vn` | `cust-demo-01` | — | `SEED_CUSTOMER_PASSWORD` |
| `partner_staff` | `partner@dinevina.vn` | `seed-partner-001` | `v-hcmc-001`, `v-hcmc-002` | `SEED_PARTNER_PASSWORD` |
| `partner_staff` | `partner2@dinevina.vn` | `seed-partner-002` | `v-hcmc-003` | `SEED_PARTNER2_PASSWORD` |
| `administrator` | `admin@dinevina.vn` | `seed-admin-001` | — | `SEED_ADMIN_PASSWORD` |

- Ở môi trường local/dev/test (không đặt `DINEVINA_ENV=production`), mật khẩu seed mặc định dùng giá trị dev khai báo trong `seed_f1_accounts()` (không dùng cho production). Hãy override bằng biến môi trường `SEED_*_PASSWORD` khi cần.
- Khi `DINEVINA_ENV=production` hoặc `ENVIRONMENT=production`: bắt buộc phải đặt `AUTH_SECRET_KEY`, và seed sẽ **bỏ qua** các tài khoản không được cấp biến `SEED_*_PASSWORD`.

## 4. Biến môi trường liên quan

```dotenv
DINEVINA_ENV=production
AUTH_SECRET_KEY=<chuỗi ngẫu nhiên >= 32 byte>
ENFORCE_PORTAL_ORIGIN_BOUNDARY=true
PASSWORD_RESET_EMAIL_ENABLED=false
DINEVINA_PUBLIC_URL=https://dinevina.duckdns.org
```

## Khôi phục tên hiển thị trong phiên đối tác và quản trị (#193)

Khi đăng nhập và khi tải lại trang, hai cổng lấy tên từ `full_name` trong phản hồi xác thực, với `user_id` làm giá trị dự phòng nếu không có tên. Header và dòng **Nhân viên phụ trách** (đối tác) hoặc **Quản trị viên** (quản trị) hiển thị cùng tên trước và sau khi tải lại. Quyền và phạm vi nhà hàng vẫn dựa trên phiên xác thực từ API.

Hai E2E `partner-portal.spec.ts` và `admin-portal.spec.ts` kiểm tra tên ở cả hai vị trí trước và sau khi tải lại, rồi tiếp tục kiểm tra RBAC và đăng xuất.

## 5. Kiểm tra nhanh

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
./scripts/frontend.sh check:files
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```

## Xác minh email cho tài khoản mới

Đăng ký khách hoặc đối tác tạo tài khoản chờ xác minh, không cấp session. Mở liên kết gửi đến email (hiệu lực 24 giờ), xác nhận và đăng nhập. Có thể gửi lại liên kết từ trang xác minh; yêu cầu gửi lại giới hạn một lần mỗi phút cho mỗi tài khoản. Nếu SMTP lỗi khi đăng ký, đăng ký được hoàn tác và người dùng có thể thử lại. Tài khoản đã tồn tại trước migration không bị thay đổi và chưa được coi là đã xác minh. Chi tiết: [ADR 0006](adr/0006-f1-email-ownership-verification.md).

VPS cần cấu hình `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` và `DINEVINA_PUBLIC_URL` HTTPS; Compose chuyển các giá trị này vào API. Thiếu SMTP thì đăng ký mới trả lỗi thay vì tạo tài khoản không xác minh. Test tự động dùng hộp thư giả trong ứng dụng E2E riêng, không gửi email thật.

### Gửi email đặt lại mật khẩu, ghi log lỗi SMTP và xử lý lỗi frontend (#235)

- **Bật gửi Gmail đặt lại mật khẩu trên EC2:** Mặc định trong `deployment/compose.prod.yaml` và `deployment/traffic/compose.slot.yaml` vẫn giữ `PASSWORD_RESET_EMAIL_ENABLED=false` để tránh vô tình gửi mail ở môi trường chưa cấu hình. Trên EC2 cần đặt `PASSWORD_RESET_EMAIL_ENABLED=true` trong `~/.dinevina/.env` cùng với `SMTP_*`, sau đó recreate container API của slot đang hoạt động (`dinevina-blue` hoặc `dinevina-green`).
- **Ghi log lỗi SMTP an toàn:** Khi gửi email xác minh (`issue_verification`) hoặc email đặt lại mật khẩu (`_send_password_reset_email`) thất bại, backend ghi `logger.warning` chỉ gồm loại ngoại lệ và thông tin chẩn đoán an toàn (`smtp_code`, `missing_env`, hoặc `errno` qua helper `describe_email_delivery_error`). Khi `resend_verification` phải rollback do `HTTPException`, backend ghi cảnh báo kèm mã trạng thái. Không bao giờ ghi email người nhận, token, liên kết đặt lại mật khẩu hoặc mật khẩu SMTP. `_send_password_reset_email` cũng bọc cả bước đọc `SMTP_FROM` trong `try/except` để tránh lỗi 500 chưa xử lý khi thiếu cấu hình.
- **Hiển thị lỗi và tự khôi phục ở frontend:**
  - `apps/web` và `apps/partner` tách riêng `EMAIL_TAKEN` (gắn lỗi dưới ô Email), `PHONE_TAKEN` (gắn lỗi dưới ô Số điện thoại / SĐT doanh nghiệp; hồ sơ khách trong `ProfileModal.tsx` cũng gắn lỗi trùng SĐT đúng trường), và `VERIFICATION_DELIVERY_FAILED` (`503`, hiển thị thông báo không gửi được email xác minh ở alert cấp form/banner thay vì gắn vào ô nhập lại mật khẩu hoặc báo lỗi lưu trữ).
  - `apps/web/src/auth/VerifyEmailPage.tsx` lưu tạm token từ `#token=...` trong bộ nhớ module trước khi xóa hash khỏi URL để không mất token khi `React.StrictMode` remount ở chế độ dev; khi mở trực tiếp `/xac-minh-email` không có token, trang hiển thị biểu mẫu gửi lại liên kết thay vì cảnh báo liên kết không hợp lệ.
  - Màn hình đăng nhập khách hàng (`CustomerLoginPage.tsx`, `PassportForms.tsx`) và đối tác (`PartnerAuthPage.tsx`) đều có liên kết **Gửi lại email xác minh** dẫn tới `/xac-minh-email`.

### Phản hồi yêu cầu đặt lại mật khẩu (#255)

`POST /api/auth/forgot-password` luôn trả cùng một phản hồi, nhưng xử lý theo trạng thái tài khoản:

| Tài khoản | Xử lý | Log (mức WARNING, không kèm email) |
| --- | --- | --- |
| `active` | Gửi liên kết đặt lại mật khẩu | Chỉ có log khi gửi lỗi hoặc cờ gửi email đang tắt |
| `pending_verification` | Gửi lại email xác minh, tối đa một lần mỗi phút | `Password reset skipped (reason=pending_verification).` |
| Không có hoặc trạng thái khác | Không gửi gì | `Password reset skipped (reason=no_active_account).` |

Người dùng chưa xác minh cần mở liên kết xác minh rồi bấm **Quên mật khẩu?** lại. Giao diện khách và đối tác nói rõ điều này thay vì khẳng định đã gửi thư, và không cho biết email nào có tài khoản.

Khi điều tra lỗi gửi thật: xác định slot API đang phục vụ, đối chiếu log ở bảng trên, rồi kiểm tra `PASSWORD_RESET_EMAIL_ENABLED` và các biến `SMTP_*` trong container (chỉ xem có giá trị hay không). Thử bằng tài khoản đã xác minh có hộp thư thật.
