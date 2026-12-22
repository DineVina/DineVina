# Giao diện khách theo Figma "Customer v2"

Issue: #202. Thiết kế: Figma "UI-UX DineVina", page **7. Customer v2**.

## Phạm vi

Thay đổi này chỉ chỉnh giao diện phía khách (`apps/web`). Luồng, dữ liệu, API và cách điều
hướng vẫn như cũ:

- Chi tiết nhà hàng, đặt bàn, đăng nhập/đăng ký, Lịch của tôi và đặt tiệc vẫn mở dạng popup như
  trước. Figma vẽ một số màn thành trang riêng (`/nha-hang/:id`, `/lich-cua-toi`), nhưng web
  giữ dạng popup để không đổi luồng. Giao diện của các màn đó được áp vào bên trong popup.
- Nội dung chữ, nút và thông tin hiển thị giữ như cũ. Chỗ Figma chưa vẽ thì làm theo cùng
  phong cách.
- Cổng đối tác và cổng quản trị không bị ảnh hưởng, vì CSS mới chỉ được import trong `apps/web`.

## Thay đổi chính

| Khu vực | Thay đổi |
| --- | --- |
| Token | Màu, font (Be Vietnam Pro, Phudu cho tiêu đề in hoa, Playfair Display cho dòng nhấn ở hero), bo góc, đổ bóng theo biến của Figma. Nằm ở đầu `apps/web/src/customer-v2.css`. |
| Header | Gạch đỏ dưới mục đang chọn, nút Trợ lý AI dạng chữ. Khi đã đăng nhập, nút tài khoản thành dạng thẻ trắng. |
| Hero | Bộ lọc ("Lọc nhanh") gắn liền dưới thanh tìm kiếm, trong cùng một thẻ. `DiscoveryFilters` được truyền vào `HeroSection` qua `children`. |
| Banner | Banner ưu đãi và Dine AI có ảnh, tiêu đề in hoa. |
| Thẻ nhà hàng | Ảnh bo góc lớn, điểm đánh giá trên ảnh, tên in hoa, hàng giá, tiện ích, lý do phù hợp và hai nút ở cuối thẻ. |
| Ưu đãi đang có hiệu lực | Thẻ chỉ còn ảnh, mức giảm, quán, tiêu đề (tối đa 2 dòng) và hạn dùng. Mô tả và điều kiện xem trong popup nhà hàng: bấm "Xem nhà hàng" mở thẳng tab Ưu đãi. |
| Đặt tiệc / Đối tác / Footer | Bố cục ảnh + nội dung, ba bước có số lớn, thẻ đối tác màu đỏ, footer nền tối. |
| Popup chi tiết nhà hàng | Tiêu đề, ảnh, tab gạch chân, thẻ thông tin (thêm thẻ sức chứa), tiện ích dạng danh sách đánh dấu, thẻ "Đặt bàn" bên phải. |
| Popup đặt bàn | Thanh tiến trình 3 bước, ô khung giờ 4 cột (giờ đã qua hoặc hết chỗ có gạch ngang). |
| Popup tài khoản | Tab Đăng nhập/Đăng ký dạng nút bo tròn ở đầu popup. |
| Lịch của tôi | Menu bên trái (Đặt bàn, Sự kiện), danh sách đặt bàn dạng thẻ, nhãn trạng thái có chấm màu. |
| Form đặt tiệc | Ô nhập trắng 44px, nhóm trường trong khung bo góc. |

Ảnh minh hoạ của banner, khối đặt tiệc và khối đối tác lấy từ Figma, lưu ở
`apps/web/src/assets/home/` dạng WebP.

## Kiểm tra

1. `npm run build`
2. `npm run test:e2e`
3. Mở `bun run dev:web` hoặc `npm run dev:web`, so từng màn với frame tương ứng trên page 7:
   trang chủ, chi tiết nhà hàng, đặt bàn, đăng nhập, Lịch của tôi, đặt tiệc. Kiểm tra cả bề
   rộng 375px.
