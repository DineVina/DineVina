# Hướng dẫn F6 — Đặt tiệc, báo giá đa phiên bản và giữ chỗ đa khung

Tài liệu tóm tắt API, vòng đời trạng thái và cách kiểm thử cho nhóm chức năng **F6** (issue #106, đặc tả `src/specs/009-f6-event-inquiries/spec.md`, kiến trúc [ADR 0006](adr/0006-f6-event-inquiries-and-slot-allocations.md)).

## Vòng đời trạng thái

- `Submitted` (tương thích dữ liệu seed F7 `New`) → `Under review` (`In discussion`)
- `Submitted` / `Under review` / `Revision requested` → `Clarification requested` → (khách phản hồi) → `Under review`
- `Submitted` / `Under review` / `Clarification requested` / `Revision requested` → (đối tác đóng kèm lý do) → `Closed`
- `Submitted` / `Under review` / `Revision requested` (hoặc `Proposal sent` **khi báo giá hiện tại đã hết hạn**) → `Proposal sent`
- `Proposal sent` → khách **xin chỉnh sửa** → `Revision requested`
- `Proposal sent` → khách **từ chối** → `Closed`
- `Proposal sent` → khách **chấp nhận** (bản mới nhất còn hiệu lực, chưa giữ chỗ) → `Proposal accepted`
- `Proposal accepted` → đối tác **xác nhận** (kiểm tra & giữ chỗ nguyên tử trên `event_allocations`) → `Event confirmed`
- `Event confirmed` → yêu cầu hủy (khách hoặc đối tác) → đối tác hoặc admin duyệt → `Cancelled` (nhả toàn bộ slot) hoặc từ chối → giữ nguyên `Event confirmed`

## API chính

- **Khách (`customer`):**
  - `POST /api/event-inquiries` (hỗ trợ `idempotency_key` hoặc header `Idempotency-Key`)
  - `GET /api/event-inquiries`, `GET /api/event-inquiries/{inquiry_id}`
  - `POST /api/event-inquiries/{inquiry_id}/{reply|revise|decline|accept|cancellation-requests}`
- **Đối tác (`partner_staff`, chỉ nhà hàng thuộc membership DB):**
  - `GET /api/partner/event-inquiries` (`venue_id`, `status`, `q`), `GET /api/partner/event-inquiries/{inquiry_id}`
  - `POST /api/partner/event-inquiries/{inquiry_id}/{review|clarify|close|proposals|confirm|cancellation-requests|cancellation-requests/decide}`
- **Quản trị (`administrator`):**
  - `GET /api/admin/event-inquiries` (`venue_id`, `status`, `q`), `GET /api/admin/event-inquiries/{inquiry_id}`
  - `POST /api/admin/event-inquiries/{inquiry_id}/cancellation-requests/decide`

Mã lỗi xung đột chính (HTTP `409`): `INVALID_TRANSITION`, `STALE_VERSION`, `PROPOSAL_EXPIRED`, `CAPACITY_CONFLICT`, `CANCELLATION_PENDING`, `NO_CANCELLATION_REQUEST`.

## Thay đổi ở giao diện

- **Customer Web (`apps/web`):** `EventBookingModal.tsx` gửi API thật kèm `idempotency_key` và hiện mã `EV-...`; tab **Lịch của tôi → Sự kiện** (`CustomerEvents.tsx`) hiển thị báo giá, cảnh báo khi `seats_to_reserve !== party_size`, nút phản hồi/chấp nhận/xin chỉnh sửa/từ chối/yêu cầu hủy và lịch sử.
- **Partner Portal (`apps/partner`):** tab **Yêu cầu tiệc** (`PartnerEvents.tsx`, `PartnerEventDetail.tsx`) xử lý hàng đợi thật, soạn báo giá `start–end` 30 phút và `seats_to_reserve`, xác nhận giữ chỗ F7, yêu cầu/duyệt hủy. Dashboard F7 hiển thị nhãn trạng thái tiếng Việt và cộng thêm ghế tiệc hôm nay.
- **Admin Portal (`apps/admin`):** tab **Yêu cầu tiệc** (`AdminEvents.tsx`) tra cứu kiểm toán toàn nền tảng và duyệt/từ chối yêu cầu hủy.

### Hoàn thiện giao diện (#194)

- Form **Soạn báo giá** bên đối tác, ô làm rõ và ô lý do hủy dùng chung style F6 cho nhãn và trường nhập.
- Chi tiết yêu cầu phía khách chỉ hiện mã `EV-...`. Lịch sử F6 của cả ba cổng hiển thị tên vai trò tiếng Việt.
- Bấm **Chấp nhận báo giá v1** để xem lại tổng giá, ngày, khung giờ và số ghế. Chọn **Quay lại** hoặc nhấn Esc để đóng xác nhận và tiếp tục xem báo giá. Chỉ **Xác nhận chấp nhận** mới gửi thao tác chấp nhận.
- Kiểm tra bằng `npx playwright test tests-e2e/f6-event-inquiries.spec.ts` (hoặc `bunx playwright test ...`), gồm cả việc quay lại, dùng Esc và xác nhận giữ chỗ trong luồng F6.

## Lệnh kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f6_event_inquiries.py -q
bun run typecheck
bun run build
./scripts/frontend.sh check:files
bun run test:e2e
```

Trên PostgreSQL, yêu cầu và báo giá được ghi trước bản ghi lịch sử tham chiếu đến chúng trong cùng transaction; nếu thao tác thất bại, toàn bộ thay đổi vẫn được rollback. Các kiểm thử F6 và migration nên chạy với PostgreSQL để kiểm tra ràng buộc khóa ngoại và nâng cấp từ dữ liệu cũ.

## Kiểm tra sức chứa khi gửi báo giá (#189)

- Khách xem số ghế còn trống tại giờ mong muốn, nhưng vẫn có thể gửi yêu cầu để thỏa thuận thời gian và số ghế khác.
- Đối tác chọn ngày và khoảng `[start_time, end_time)`. Form hiển thị số ghế còn lại nhỏ nhất của tất cả các khung 30 phút, tính cả đặt bàn F5, tiệc F6 đã xác nhận và khung bị khóa F7.
- API gửi báo giá kiểm tra lại theo từng khung trong cùng transaction. Nếu khung không đủ chỗ, đã qua, đóng cửa hoặc bị khóa, trả HTTP `409 CAPACITY_CONFLICT` với `detail.conflict.slot` và `reason`; không lưu báo giá hoặc đổi trạng thái yêu cầu. Đối tác có thể điều chỉnh và gửi lại.
- Báo giá chỉ phản ánh chỗ trống lúc kiểm tra. Chỗ được giữ khi đối tác xác nhận tiệc, với kiểm tra lại và phân bổ nguyên tử như trước.
