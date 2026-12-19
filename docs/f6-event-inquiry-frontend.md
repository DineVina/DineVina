# F6 — Đặt tiệc: frontend & hợp đồng API cho backend

Tài liệu cho Issue `#106` (Spec `src/specs/009-f6-event-inquiries/`). Frontend (Ngọc) được làm trước, backend (Kiên) tích hợp sau theo hợp đồng dưới đây. Giao diện theo Figma "UI-UX DineVina": trang Customer frame C4/C5 (`C-event-request`, `C-event-success`, `C-my-events`, `C-event-accept-confirm`, `C-my-events-accepted`), trang Partner frame B7/B8/B9.

## 1. Chế độ chạy: dữ liệu mẫu ↔ API thật

Mọi màn hình F6 chỉ gọi `packages/shared/src/api/eventInquiryApi.ts`. Module này có hai chế độ:

| `VITE_EVENT_INQUIRY_API` | Hành vi |
| --- | --- |
| không đặt (mặc định) | Adapter giả `eventInquiryMock.ts`, lưu trong `localStorage` (`dinevina:f6-mock:v1`). Áp dụng cùng máy trạng thái và mã lỗi như API thật, để demo trọn luồng khi chưa có backend. |
| `live` | Gọi các endpoint FastAPI ở mục 3 (`apiFetch`, header actor như F5/F7). |

Lưu ý: mỗi portal chạy trên một origin riêng, nên ở chế độ mẫu dữ liệu khách (`apps/web`) và đối tác (`apps/partner`) **không dùng chung**. Phía khách có sẵn một yêu cầu mẫu `EV-1040` đã nhận đề xuất để thử chấp nhận, xin chỉnh sửa hoặc từ chối. Phía đối tác có các yêu cầu `EV-1032`, `EV-1035`, `EV-1029`, `EV-1021` theo Figma. Muốn xóa dữ liệu mẫu thì xóa hai key `dinevina:f6-mock:*` trong `localStorage`.

Khi backend sẵn sàng: đặt `VITE_EVENT_INQUIRY_API=live` cho `apps/web` và `apps/partner`, sau đó có thể xóa `eventInquiryMock.ts` và `eventInquirySeed.ts`.

## 2. Mô hình dữ liệu (TypeScript ↔ Pydantic)

Kiểu đầy đủ nằm ở `packages/shared/src/types/eventInquiry.ts`. Backend trả đúng các field sau (snake_case):

- `EventInquiry`: `id`, `inquiry_code` (`EV-xxxx`), `venue_id`, `venue_name`, `customer_id`, `customer_name`, `customer_phone`, `customer_email`, `contact_preference` (`email` | `phone`), `occasion`, `preferred_date` (`YYYY-MM-DD`), `preferred_time` (`HH:MM`), `party_size`, `budget_min_vnd`, `budget_max_vnd` (`0` = không giới hạn trên), `special_needs`, `status`, `proposals[]`, `history[]`, `created_at`, `updated_at` (ISO UTC).
- `EventProposal` (bất biến, mỗi lần gửi là một phiên bản mới): `version`, `status` (`sent` | `revision_requested` | `accepted` | `declined` | `superseded`), `menu_summary`, `area`, `pricing_mode` (`per_guest` | `package`), `price_vnd`, `total_vnd`, `terms`, `valid_until`, `event_date`, `start_time`, `end_time` (mốc 30 phút), `seats_reserved`, `created_at`, `responded_at?`, `customer_note?`.
- `EventHistoryEntry` (bất biến, theo thời gian): `id`, `kind` (`status` | `message`), `actor_role`, `actor_name`, `from_status?`, `to_status?`, `body`, `created_at`.

### Trạng thái

`submitted → under_review → clarification_requested → under_review`; `under_review → proposal_sent → revision_requested → under_review`; `proposal_sent → proposal_accepted → confirmed`; `proposal_sent → declined`. Đóng với lý do (`closed_unavailable`) được từ `submitted`, `under_review`, `clarification_requested`, `revision_requested`, và từ `proposal_accepted` khi không còn đủ sức chứa. Hủy sau khi xác nhận (`cancelled`) thuộc phần mở rộng F6-T08, frontend chưa làm.

## 3. Endpoint frontend đang gọi (chế độ `live`)

Khách (header `X-User-Id`, `X-User-Role: customer`, `Authorization` nếu có):

| Method & path | Body | Trả về |
| --- | --- | --- |
| `GET /api/event-inquiries` | | `{ items: EventInquiry[] }`, chỉ của chính khách |
| `POST /api/event-inquiries` (header `Idempotency-Key`) | `EventInquiryCreate` | `EventInquiry`; gửi lại cùng key không tạo bản trùng |
| `POST /api/event-inquiries/{id}/messages` | `{ body }` | `EventInquiry`; trả lời làm rõ → `under_review` |
| `POST /api/event-inquiries/{id}/proposals/{version}/respond` | `{ action: accept \| decline \| request_revision, note }` | `EventInquiry` |

Đối tác (header `partner_staff` + `X-Partner-Venues` như F5/F7):

| Method & path | Body | Trả về |
| --- | --- | --- |
| `GET /api/partner/event-inquiries?venue_id=&page_size=` | | `{ items: EventInquiry[] }` |
| `POST /api/partner/event-inquiries/{id}/review` | `{}` | `submitted`/`revision_requested` → `under_review` |
| `POST /api/partner/event-inquiries/{id}/clarification` | `{ question }` | → `clarification_requested` |
| `POST /api/partner/event-inquiries/{id}/close` | `{ reason_code: date_full \| over_capacity \| budget_mismatch \| other, explanation }` | → `closed_unavailable` |
| `POST /api/partner/event-inquiries/{id}/proposals` | `EventProposalDraft` | phiên bản mới, → `proposal_sent` |
| `POST /api/partner/event-inquiries/{id}/confirm` | `{ version }` | → `confirmed`, giữ chỗ F7 trong cùng transaction |
| `GET /api/partner/event-inquiries/{id}/capacity-check` | | `{ capacity, available }` cho khung giờ của đề xuất mới nhất |

### Lỗi

Body lỗi theo dạng `{ "detail": { "code", "message", ... } }`. Frontend hiển thị theo `code` (`eventInquiryError.ts`):

| HTTP | `code` | Khi nào |
| --- | --- | --- |
| 422 | `VALIDATION_ERROR` (+ `field`) | ngày không ở tương lai, `party_size <= 0` hoặc vượt sức chứa, ngân sách min > max, giá không phải số nguyên dương, giờ kết thúc ≤ giờ bắt đầu, lý do/câu hỏi rỗng |
| 403 / 404 | `FORBIDDEN` / `NOT_FOUND` | khách khác hoặc nhà hàng khác truy cập |
| 409 | `INVALID_TRANSITION` | chuyển trạng thái sai thứ tự |
| 409 | `STALE_VERSION` | phản hồi hoặc xác nhận một phiên bản không còn mới nhất |
| 409 | `PROPOSAL_EXPIRED` | chấp nhận đề xuất quá `valid_until` |
| 409 | `CAPACITY_CONFLICT` (+ `available_seats`, `conflict_slot`) | xác nhận khi không còn đủ chỗ |

## 4. Màn hình

- **Khách (`apps/web`):** `EventBookingModal.tsx` (form và kiểm tra dữ liệu: ngày từ mai trở đi, số khách 1…sức chứa, SĐT VN nếu chọn liên hệ qua điện thoại; màn gửi thành công), `CustomerEventRequests.tsx` + `CustomerEventCard.tsx` (tab **Sự kiện** trong "Lịch của tôi": lịch sử trao đổi, đề xuất mới nhất, chấp nhận có hộp thoại xác nhận, xin chỉnh sửa, từ chối, trả lời làm rõ, đề xuất hết hạn).
- **Đối tác (`apps/partner`, tab "Yêu cầu tiệc"):** `PartnerEvents.tsx` (hộp yêu cầu Đang mở / Đã chốt / Đã đóng, tự mở xem xét khi chọn yêu cầu mới), `PartnerEventDetail.tsx` (B7/B9: thông tin, dòng thời gian, kiểm tra sức chứa, xác nhận tiệc), `PartnerEventComposer.tsx` (B8: soạn đề xuất v1/v2, ghi chú chỉnh sửa của khách, xem trước như khách), `PartnerEventDialogs.tsx` (yêu cầu làm rõ, đóng kèm lý do).
- CSS dùng chung: `packages/shared/src/styles/eventInquiries.css`.

## 5. Kiểm tra thủ công (chế độ mẫu)

1. `apps/web`: đăng nhập demo → "Gửi yêu cầu đặt tiệc" → nhập số khách vượt sức chứa để thấy lỗi → sửa lại và gửi → "Xem yêu cầu của tôi".
2. Trong tab Sự kiện, yêu cầu `EV-1040` → "Chấp nhận đề xuất" → "Chấp nhận" → trạng thái "Chờ nhà hàng xác nhận".
3. `apps/partner`: đăng nhập demo → tab "Yêu cầu tiệc" → `EV-1029` → "Xác nhận tiệc" → nhóm "Đã chốt" hiện banner xác nhận.
4. `EV-1032` → tự chuyển "Đang xem xét" → "Soạn đề xuất" → bấm gửi khi trống để thấy lỗi → điền đủ và gửi → "Đã gửi đề xuất".
5. `EV-1035` → "Đóng · không phục vụ được" → bỏ trống lý do sẽ bị chặn.

Chưa làm trong lần này: màn admin chỉ đọc (UC-A04), hủy sau khi xác nhận (F6-T08), E2E Playwright cho F6 (sẽ thêm khi backend chạy thật).
