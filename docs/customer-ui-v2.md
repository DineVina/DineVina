# Giao diện khách theo Figma "Customer v2"

Issue: #202. Thiết kế: Figma "UI-UX DineVina", page **7. Customer v2**.

## Phạm vi

Thay đổi này chỉnh giao diện phía khách (`apps/web`). Luồng nghiệp vụ, dữ liệu và API vẫn như cũ;
riêng chi tiết nhà hàng đổi từ popup sang trang riêng cho đúng Figma:

- Chi tiết nhà hàng là trang riêng `/nha-hang/:id` như Figma (frame C-venue v2), các popup khác
  giữ nguyên: đặt bàn, đăng nhập/đăng ký, Lịch của tôi, đặt tiệc. Web không có router; trang chi
  tiết dùng `history.pushState` (`apps/web/src/venueRoute.ts`), nên nút Back quay về trang chủ đúng
  vị trí cuộn cũ và vẫn giữ bộ lọc. `?tab=uu-dai` mở thẳng tab Ưu đãi. Mở trực tiếp đường dẫn
  (tải lại trang) cũng chạy được; nhà hàng không tồn tại thì hiện trang 404 (frame C-venue-404 v2).
  Nginx đã có `try_files … /index.html`; `apps/web/vercel.json` thêm rewrite cho `/nha-hang/:id`.
- Nội dung chữ, nút và thông tin hiển thị giữ như cũ. Chỗ Figma chưa vẽ thì làm theo cùng
  phong cách.
- Cổng đối tác và cổng quản trị không bị ảnh hưởng, vì CSS mới chỉ được import trong `apps/web`.

## Thay đổi chính

| Khu vực | Thay đổi |
| --- | --- |
| Token | Màu, font (Be Vietnam Pro, Phudu cho tiêu đề in hoa, Playfair Display cho dòng nhấn ở hero), bo góc, đổ bóng theo biến của Figma. Nằm ở đầu `apps/web/src/customer-v2.css`. |
| Header | Gạch đỏ dưới mục đang chọn, nút Trợ lý AI dạng chữ. Khi đã đăng nhập, nút tài khoản thành dạng thẻ trắng. |
| Hero | Bộ lọc ("Lọc nhanh") gắn liền dưới thanh tìm kiếm, gồm giá, ưu đãi, tiện ích và sắp xếp. Giờ mong muốn sau khi bấm "Tìm bàn" được dùng để ưu tiên các khung giờ gần nhất tại nhà hàng; danh sách chưa được lọc theo giờ còn chỗ. |
| Banner | Banner ưu đãi và Dine AI có ảnh, tiêu đề in hoa. |
| Thẻ nhà hàng | Ảnh bo góc lớn, điểm đánh giá trên ảnh, tên in hoa, hàng giá, tiện ích, lý do phù hợp và hai nút ở cuối thẻ. |
| Phân trang danh sách nhà hàng | Nút "Trang trước"/"Trang sau" dạng viên thuốc trắng có mũi tên, số trang ở giữa, căn giữa dưới lưới quán. Màn ≤ 520px: số trang lên một hàng, hai nút chia đôi bề ngang. |
| Ưu đãi đang có hiệu lực | Thẻ chỉ còn ảnh, mức giảm, quán, tiêu đề (tối đa 2 dòng) và hạn dùng. Mô tả và điều kiện xem trong trang nhà hàng: bấm "Xem nhà hàng" mở thẳng tab Ưu đãi. |
| Đặt tiệc / Đối tác / Footer | Bố cục ảnh + nội dung, ba bước có số lớn, thẻ đối tác nền kem với nút đỏ. Footer xem mục dưới. |
| Trang chi tiết nhà hàng | Breadcrumb, tiêu đề 40px, dòng đánh giá/ẩm thực/địa chỉ/giá, ảnh lớn kèm tối đa 4 ảnh món (nếu có), tab Tổng quan/Ưu đãi/Thực đơn/Đánh giá, thẻ thông tin có icon, tiện ích, món đặc trưng, chính sách đặt bàn (từ hằng số dùng chung) và thẻ "Đặt bàn" dính bên phải. Bấm "Đặt bàn" mở popup đặt bàn như trước. |
| Popup đặt bàn | Thanh tiến trình 2 bước: chọn ngày, số khách và giờ còn chỗ, sau đó nhập thông tin đặt bàn; ô khung giờ 4 cột (giờ đã qua hoặc hết chỗ có gạch ngang). |
| Popup tài khoản | Tab Đăng nhập/Đăng ký dạng nút bo tròn ở đầu popup. |
| Lịch của tôi | Menu bên trái (Đặt bàn, Sự kiện), danh sách đặt bàn dạng thẻ, nhãn trạng thái có chấm màu. |
| Form đặt tiệc | Ô nhập trắng 44px, nhóm trường trong khung bo góc. |

Ảnh minh hoạ của banner, khối đặt tiệc và khối đối tác lấy từ Figma, lưu ở
`apps/web/src/assets/home/` dạng WebP.

### Ảnh quán chưa có ảnh bìa

Một số quán trên server (ví dụ các quán nhập từ Foody 2022) có `cover_image` rỗng. Trước đây web
dùng chung một ảnh mặc định (`DEFAULT_VENUE_COVER` trong `packages/shared`) nên danh sách bị trùng ảnh.
Giờ `apps/web/src/venueCover.ts` chọn ảnh minh hoạ (lấy từ Figma) theo loại ẩm thực của quán: lẩu,
nướng, Nhật/Hàn, chay, Âu/Fusion, hải sản; các quán còn lại dùng nhóm ảnh món Việt. Trong cùng một
nhóm, ảnh được chọn cố định theo mã quán. Áp dụng cho thẻ quán, trang chi tiết, popup đặt bàn, thẻ
ưu đãi và kết quả trợ lý AI. Đây chỉ là ảnh minh hoạ; quán có ảnh bìa thật vẫn hiện ảnh thật.

### Footer

Footer của web khách (`apps/web/src/CustomerFooter.tsx`) theo nội dung frame footer trên page 7 nhưng dùng
tone sáng (nền kem `--v2-cream`, chữ đậm, tiêu đề cột màu mực) thay cho nền tối của Figma. Gồm logo
và mô tả ngắn; ba cột link Thực khách / Nhà hàng / Về DineVina; cột Liên hệ (hotline, email, địa chỉ);
dòng bản quyền. "Trợ lý Dine AI" mở trợ lý, "Lịch của tôi" mở Lịch của tôi (yêu cầu đăng nhập),
"Đăng ký đối tác" và "Đăng nhập Cổng đối tác" mở cổng đối tác. "Quy tắc nội dung", "Điều khoản sử dụng"
và "Chính sách bảo mật" chưa có trang nên đang là chữ thường, chưa phải link. `SiteFooter` dùng chung
của cổng đối tác/quản trị không đổi.

## Kiểm tra

1. `npm run build`
2. `npm run test:e2e`
3. Mở `bun run dev:web` hoặc `npm run dev:web`, so từng màn với frame tương ứng trên page 7:
   trang chủ, trang `/nha-hang/:id`, đặt bàn, đăng nhập, Lịch của tôi, đặt tiệc. Kiểm tra cả bề
   rộng 375px.

## Chế độ sáng/tối (#230)

- Nút mặt trăng/mặt trời nằm trong `SiteHeader` (`packages/shared/src/components/ThemeToggle.tsx`), có trên mọi
  cỡ màn hình. Bấm là đổi ngay và lưu vào `localStorage` khoá `dinevina.theme`; chưa bấm thì theo cài đặt của thiết bị.
- `apps/web/index.html` đặt `data-theme` trên `<html>` trước khi vẽ trang để không chớp nền sáng.
- Màu tối khai báo ở `apps/web/src/theme-dark.css`. CSS dùng chung viết `var(--surface, white)`: chế độ sáng lấy màu
  dự phòng, nên cổng đối tác và quản trị không đổi. Thêm màu mới thì dùng lại các biến này
  (`--surface`, `--surface-soft`, `--text-soft`, `--tint-*`, `--border-*`, `--on-*`), không viết màu cứng.
- Trên màn ≤ 430px khi đã đăng nhập, logo chỉ còn biểu tượng để đủ chỗ cho nút.
- Kiểm tra: `npx playwright test tests-e2e/theme-toggle.spec.ts`.

## Cách dùng màu đỏ (#227)

Áp dụng cho trang chủ (`/`) và trang Giới thiệu (`/gioi-thieu`), cả chế độ sáng và tối.

- **Giữ đỏ:** logo, dòng nhấn ở hero, gạch dưới mục đang chọn, nút hành động chính (Đăng nhập, Tìm bàn, Gửi yêu cầu
  đặt tiệc, Trở thành đối tác), banner "Đi đông, vui hơn", nhãn giảm giá (chữ đỏ trên nền nhạt), cảnh báo và lỗi.
- **Màu trung tính:** nền khối lớn, nút lặp lại trên từng thẻ nhà hàng (chỉ đỏ khi rê chuột hoặc focus), icon trang trí,
  số thứ tự, tiêu đề chân trang, thẻ tầm nhìn và vai trò thành viên.
