# Ghi chú sửa lỗi Frontend trên các cổng Web, Partner & Admin

Tài liệu tóm tắt các lỗi UI, state và đồng bộ API đã được khắc phục trên ba ứng dụng frontend (`apps/web`, `apps/partner`, `apps/admin`) và gói dùng chung (`packages/shared`).

## 1. Cổng Khách hàng (`apps/web`)

- **Bộ lọc F3 & Fallback từ F9 (`backend/app/schemas.py`, `backend/app/main.py`, `packages/shared/src/types/venue.ts`, `App.tsx`, `venueFilters.ts`, `DiscoveryFilters.tsx`, `HeroSection.tsx`, `recommenderFallback.ts`, `base.css`):**
  - Đồng bộ contract `VenueSummaryOut` với dữ liệu khuyến mãi F8 đang có hiệu lực (`has_deal`, `deal_label`, `max_discount_percent`), bổ sung `offer`/`private_room` vào `AppliedFiltersOut`, dùng `amenity_matches(..., "private_room")` thay cho kiểm tra chuỗi thủ công, tránh truy vấn khuyến mãi 2 lần khi lọc `offer`, và thêm cờ `exclude_demo` cho `_compute_filter_options` / `GET /api/venues/filters` (mặc định `false`).
  - Loại bỏ trùng lặp bộ lọc trên trang chủ: giữ duy nhất một dropdown `Khu vực` trong `HeroSection`, bỏ dropdown `Phòng riêng` trùng lặp, bỏ dải `.category-section` và ngăn kéo `.advanced-filter-panel`, đồng thời gom 5 bộ lọc được backend hỗ trợ (`Giá trung bình`, `Ẩm thực`, `Ưu đãi`, `Tiện ích`, `Sắp xếp` đủ 5 chế độ `rating`, `price_asc`, `price_desc`, `capacity`, `name`) vào `.pasgo-filter-bar`.
  - Đọc trực tiếp tùy chọn `Khu vực`, `Ẩm thực`, `Tiện ích` từ `available_filters` của `/api/venues` (giữ `ensureOptionIncluded` để bảo toàn giá trị đang chọn khi tải) và map fallback từ F9 qua `district_options` / `cuisine_options` / `amenity_options` thay vì map cứng nhãn cũ.
  - Sửa `mapSummaryToVenue` ưu tiên `deal_label` và bỏ qua `editorial_content` khi hiển thị badge ưu đãi trên thẻ nhà hàng.
  - Dùng khóa duy nhất `{ key, label }` cho các chip bộ lọc đang bật (`activeFilters`), bao gồm cả `Khu vực` từ Hero, và giữ nguyên handoff F5 (`bookingDiscovery`).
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

## Rà soát UI/UX & bàn phím (#53)

- **Header khách đã đăng nhập:** không còn tràn ngang ở màn 320–414px; nút "Đăng nhập" hiện đủ chữ.
- **Trang quản trị trên điện thoại:** tên và địa chỉ (hoặc tên ưu đãi và nhà hàng) nằm trên hai dòng riêng, không đè nhau.
- **Lớp phủ:** `useModalFocus` (`packages/shared/src/hooks/useModalFocus.ts`) giữ phím Tab trong ngăn chi tiết đơn, hộp nhập lý do và menu trên điện thoại; Escape đóng lớp trên cùng và trả focus về nút đã mở. Popup dùng `<dialog>` vẫn dùng `ReservationDialog`. Khi thêm lớp phủ mới, chọn một trong hai cách này.
- **Menu ẩn trên điện thoại** không còn nhận phím Tab.
- **Khi API lỗi** và chưa có dữ liệu, danh sách chỉ hiện thông báo lỗi kèm nút thử lại, không hiện thêm "không có đơn" hoặc "hàng chờ trống".
- **Màu chữ:** `accent` đổi từ `#8a6a3b` sang `#7a5c30`, `amber` từ `#a8650f` sang `#955809`, chữ đỏ trên nền đỏ nhạt dùng `red-dark`, để đạt tương phản 4,5:1.
- **Vùng chạm** của các nút chính trên màn hẹp tối thiểu 40px.

- **Trang khách khi đang kiểm tra phiên:** trang hiện ngay, không chờ `/api/auth/session`. Nút tài khoản tạm khóa; thao tác cần đăng nhập bấm trong lúc này được giữ lại và chạy khi biết kết quả.
- **Font Google:** ba cổng dùng `preconnect` trong `index.html`.

Kiểm tra: `npx playwright test ui-a11y`.

### Đợt rà soát cuối (#53)

- **Kích thước component:** `App.tsx`, `BookingModal.tsx`, `PartnerMenu.tsx`, `PartnerEventDetail.tsx`, `PartnerF7Panel.tsx` đều dưới 350 dòng; `check:files` không còn cảnh báo. Trang khách tách tìm kiếm sang `useVenueSearch`, phiên đăng nhập sang `useCustomerSession` và danh sách kết quả sang `RestaurantResults`.
- **Chữ hiển thị:** không để mã phân hệ (F3, F7…), mã use case, mã HTTP, khóa vai trò (`partner_staff`) hoặc ID tài khoản trong giao diện. Dùng `getActorRoleLabel`, `getVenueStatusMeta`, `getPromotionStatusMeta` để đổi khóa thành nhãn.
- **Mất kết nối:** dùng `requestErrorMessage(error, câu dự phòng)` (`packages/shared/src/api/errorMessage.ts`) thay cho `error.message`, vì trình duyệt trả câu tiếng Anh "Failed to fetch". Danh sách tiệc và ưu đãi có nút thử lại; danh sách tiệc của khách không còn báo nhầm "chưa gửi yêu cầu" khi API lỗi.
- **Vùng chạm và tương phản:** các nút còn lại trên header, panel thông báo và form menu đạt 40px trên điện thoại; chữ "Vina" cỡ nhỏ dùng đỏ đậm.
- **Nhật ký kiểm duyệt:** dùng `getVenueAuditActionLabel` và `getPromotionAuditActionLabel` để hiện hành động bằng tiếng Việt. Cổng đối tác không hiện ID người thao tác; cổng quản trị vẫn hiện để kiểm toán.
- **Popup "Hành trình của tôi":** nút "Làm mới" không còn chạm nút đóng ở màn rộng.
- **Favicon:** mỗi cổng có `public/favicon.svg`.
- **API lịch trống:** hai khách cùng mở lịch của một nhà hàng chưa có cấu hình từng làm một yêu cầu trả 500. `get_or_create_settings` nay tạo cấu hình trong savepoint và đọc lại bản đã có nếu bị trùng.

Kiểm tra: `npx playwright test ui-standards ui-a11y`.
