# Giao diện Cổng đối tác theo Figma

Issue: #204. Thiết kế: Figma "UI-UX DineVina", page **3. Business Dashboard (Partner)**.

## Phạm vi

Thay đổi này chỉnh giao diện Cổng đối tác (`apps/partner`). Luồng nghiệp vụ, dữ liệu và API giữ nguyên.
CSS mới nằm trong `apps/partner/src/partner-v2.css` và chỉ được import trong `apps/partner/src/main.tsx`
(sau CSS dùng chung), nên phía khách và cổng quản trị không bị ảnh hưởng.

## Thay đổi chính

| Khu vực | Thay đổi |
| --- | --- |
| Khung trang | Bỏ header ngang, khối giới thiệu và footer. Thay bằng thanh bên trái (`PartnerSidebar.tsx`): logo, nhãn "Cổng đối tác", ô nhà hàng, hai nhóm menu "Vận hành" / "Quản lý nhà hàng" có icon, ô người dùng và nút đăng xuất. Nút ‹ thu gọn thanh bên còn icon. Dưới 900px thanh bên mở dạng sheet từ nút ☰. Thanh trên cùng ghi "Điều phối vận hành nhà hàng" và tên tab đang mở. |
| Token | Font Be Vietnam Pro, màu, bo góc, đổ bóng theo biến của Figma; nút chính màu mực, nút Check-in màu xanh, nhãn trạng thái dạng pill có chấm. |
| Xử lý đặt bàn | Bảng Mã / Khách hàng / Ngày · giờ / Trạng thái / Thao tác. Nút "Xem" mở ngăn chi tiết bên phải (hạn phản hồi, thông tin khách, yêu cầu đặc biệt, lịch sử trạng thái, đủ các nút thao tác). Từ chối / hủy / khách không đến mở hộp thoại nhập lý do ở giữa màn hình. Phím Esc đóng hộp thoại và ngăn chi tiết. Dòng bảng chỉ giữ thao tác chính; "Khách không đến" nằm trong ngăn chi tiết. Thao tác ở dòng bảng không tự mở ngăn chi tiết. |
| Hồ sơ nhà hàng, Khuyến mãi | Hai cột: danh sách gọn bên trái, chi tiết mục đang chọn bên phải (`PartnerSideDetails.tsx`). Bấm Tạo hoặc Sửa thì cột phải chuyển thành form. |
| Quản lý menu | Một bảng, dải tiêu đề theo danh mục; mỗi món có ảnh, nhãn, giá, công tắc "Còn bán / Hết món", Sửa, Xóa (`PartnerDishRow.tsx`). Form thêm món chọn danh mục bằng chip, mặc định "Món chính" (không bắt buộc đổi). |
| Lịch mở cửa & Tổng quan | Thẻ chỉ số trắng; bảng yêu cầu đặt bàn bên trái, yêu cầu tiệc ở cột phải. Tab "Giờ & sức chứa" dùng thẻ trắng. |
| Yêu cầu tiệc | Bộ lọc dạng pill; chi tiết có bảng thông tin kẻ ô, khối báo giá và làm rõ nền trắng. |
| Đăng nhập | Nút chính màu mực như Figma. |

Phần Figma chưa vẽ thì làm theo cùng phong cách.

## Chưa làm

- Số đếm cạnh mục trên thanh bên (cần thêm dữ liệu ở khung trang).
- Danh mục món tự đặt (nút "+"): backend chỉ nhận danh mục trong danh sách cố định, cần issue riêng.

## Kiểm tra

- `npm run build:partner`, `node scripts/hooks/check-frontend-file.mjs apps/partner/src packages/shared/src`.
- E2E liên quan cổng đối tác (cần database mới):
  `DATABASE_URL=sqlite:///<thư mục tạm>/e2e.db npx playwright test tests-e2e/partner-portal.spec.ts tests-e2e/f5-uc-p06.spec.ts tests-e2e/f5-reservations.spec.ts tests-e2e/f2-onboarding.spec.ts tests-e2e/f4-menu-management.spec.ts tests-e2e/f7-partner-dashboard.spec.ts tests-e2e/f8-promotions.spec.ts tests-e2e/f6-event-inquiries.spec.ts`.
  Hai test được cập nhật theo giao diện mới: `partner-portal.spec.ts` đọc tên người dùng ở thanh bên,
  `f5-uc-p06.spec.ts` bấm "Xem" trước khi kiểm tra lịch sử; `f4-menu-management.spec.ts` chọn danh mục bằng chip.
