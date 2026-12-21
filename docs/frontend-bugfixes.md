# Ghi chú sửa lỗi Frontend trên các cổng Web, Partner & Admin

Tài liệu tóm tắt các lỗi UI, state và đồng bộ API đã được khắc phục trên ba ứng dụng frontend (`apps/web`, `apps/partner`, `apps/admin`) và gói dùng chung (`packages/shared`).

## 1. Cổng Khách hàng (`apps/web`)

- **Bộ lọc F3 & Fallback từ F9 (`App.tsx`, `venueFilters.ts`, `DiscoveryFilters.tsx`, `HeroSection.tsx`, `recommenderFallback.ts`):**
  - Tách logic lọc client-side sang `apps/web/src/venueFilters.ts` để giữ `App.tsx` gọn dưới ngưỡng 20 KB / 350 dòng.
  - Sửa logic lọc bữa ăn (`Bữa trưa`, `Bữa tối`, `Ăn khuya`) theo khoảng giờ mở cửa thực tế thay vì chỉ kiểm tra tiền tố `17`.
  - Sửa lọc loại hình `Sân vườn` để khớp cả `sân vườn` và `ngoài trời`.
  - Bổ sung đủ các quận (`Quận 5`, `Tân Bình`) và danh mục ẩm thực (`Lẩu`, `Gia đình`, `Ẩm thực Âu`, `Dimsum & Hoa`) vào `<select>` để đồng bộ với category icon và F9 fallback (`Chỗ đậu ô tô` → `Bãi đỗ xe`, `Bàn ngoài trời` → `Sân vườn`).
  - Dùng khóa duy nhất `{ key, label }` cho các chip bộ lọc đang bật (`activeFilters`), sửa số đếm kết quả hiển thị theo `bookingVenues.length`.
- **Trang `/gioi-thieu`, phím `Escape` & Đăng xuất (`App.tsx`):**
  - Bật đầy đủ `onWorkspace`, `onNotifications`, `NotificationPanel` và `WorkspaceModal` khi ở `/gioi-thieu`.
  - Đóng `notificationsOpen` và `eventOpen` khi đăng xuất; không đóng `RecommenderModal` bằng listener `Escape` ngoài khi modal đang bận (`busy`).
- **Thứ tự section trang chủ (`App.tsx`, `PromoAndCtaSections.tsx`):**
  - Tách `PromoCardsSection` (hai thẻ `ƯU ĐÃI ĐẶT BÀN` và `GỢI Ý BỞI DINE AI`) khỏi `DealsPromoSection` và render lên trên `DiscoveryFilters`; `LivePromotionsSection` vẫn nằm dưới bộ lọc, trước danh sách kết quả.
- **Đặt bàn F5 (`BookingModal.tsx`, `CustomerReservations.tsx`):**
  - Clamp `partySize` khởi tạo theo sức chứa tối đa của nhà hàng, xóa lỗi chéo giữa tên/SĐT, và tải lại availability khi gặp `INVALID_SLOT` / `PAST_DATETIME`.
  - Bỏ lọc cứng mã `DV-FB5CC7` trong `CustomerReservations.tsx` và giữ dữ liệu hiển thị khi bấm `Cập nhật` chi tiết.
- **Gợi ý AI F9, Đặt tiệc, Chi tiết & Tài khoản (`RecommenderModal.tsx`, `RecommenderResults.tsx`, `EventBookingModal.tsx`, `VenueDetailModal.tsx`, `AccountModal.tsx`):**
  - Thêm `AbortController` và khóa nút giờ gợi ý khi đang gọi API F9 để tránh race condition.
  - Đặt `min` và `defaultValue` cho ngày đặt tiệc theo `todayInVietnam()`, gắn `name="contactMethod"` cho phương thức liên hệ ưu tiên.
  - Bổ sung ảnh dự phòng cho `promoToVenue` và ẩn ảnh lỗi trên `VenueDetailModal`.
  - Chuyển `AccountModal` sang luồng xác thực thật F1 (`PassportModal` / `ProfileModal`).

## 2. Cổng Đối tác (`apps/partner`) & Cổng Quản trị (`apps/admin`)

- **Lịch mở cửa & Tổng quan F7 (`PartnerF7Panel.tsx`, `PartnerDashboardTab.tsx`, `PartnerAvailabilityTab.tsx`):**
  - Tách riêng tải `availability-settings` và `dashboard`, thêm debounce 200ms cho ô tìm kiếm và không unmount `.f7-body` khi lọc bảng, khắc phục lỗi mất focus sau mỗi ký tự.
  - Sửa điều kiện disable nút phân trang `Sau →` theo `page * 8 >= total` và disable khi đang tải.
  - Bổ sung `timeZone: 'Asia/Ho_Chi_Minh'` cho `response_deadline`, thêm khóa `saving` khi hủy slot khóa (kèm `finally { setSaving(false) }`), kiểm tra `blockEnd > blockStart`, giữ đầy đủ xử lý xung đột UC-P04 (`REVISION_CONFLICT`, `CAPACITY_REDUCTION_CONFLICT`, `CONFIRMED_RESERVATION_CONFLICT`), và chuẩn hóa thông báo lỗi tiếng Việt qua `formatStaffApiError`.
- **Đồng bộ phạm vi nhà hàng & danh sách (`PartnerReservations.tsx`, `AdminReservations.tsx`, `apps/partner/src/App.tsx`):**
  - Sử dụng phiên xác thực thật F1 từ backend (`PartnerAuthPage`, `AdminSignInPage`, `owned_venue_ids` theo DB membership) và đồng bộ lại `staffId`/`ownedVenues`/`adminId` local khi prop `initialActor`/`initialAdminId` thay đổi.
  - Bỏ giới hạn mặc định gán cứng quán khi tài khoản chưa có membership, tăng `page_size=50` và cập nhật lại danh sách quán khi onboarding thay đổi.
- **Onboarding F2, Menu F4, Khuyến mãi F8 & Admin (`PartnerOnboarding.tsx`, `PartnerMenu.tsx`, `PartnerPromotions.tsx`, `AdminVenues.tsx`, `AdminPromotions.tsx`, `staffReservationApi.ts`):**
  - Cập nhật `editingVenue` ngay sau khi tạo/cập nhật nháp trong `Lưu & Gửi duyệt` để tránh tạo bản nháp trùng nếu bước `submit` lỗi.
  - Đồng bộ lại `editingDish` (bao gồm `revision`) khi tải lại menu F4.
  - Reset state xác nhận/chỉnh sửa khi đổi nhà hàng hoặc bộ lọc ở `PartnerPromotions`.
  - Bổ sung phân trang cho `AdminVenues` và `AdminPromotions`; trích xuất đầy đủ thông điệp validation Pydantic 422 dạng mảng trong `staffRequest`.

## 3. Giao diện Responsive (`packages/shared/src/styles/base.css`, `reservations.css`)

- Giữ nút `Lịch của tôi` hiển thị ở khoảng độ rộng `901px – 980px`.
- Chuyển bố cục `.f7-two-column` sang `repeat(2, minmax(0, 1fr))` và nâng breakpoint xuống 1 cột ở `960px` để tránh tràn ngang ở `851px – 900px`.

## 4. Kiểm tra

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
./scripts/frontend.sh check:files
bun run typecheck
bun run build
bun run test:e2e
```

## Customer homepage typography

The homepage uses locally served Lora (Latin and Vietnamese) for “Một bữa ăn đáng nhớ.” The heading keeps the full Vietnamese copy and wraps on narrow screens. The search panel keeps its query, area and time inputs and displays the result status below the form.

Preview via `npm run dev:web` with the local backend running. Check the headline, keyboard focus in the search fields and the “Tìm bàn” action at desktop and phone widths.
