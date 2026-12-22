# Giao diện Trang quản trị theo Figma

Issue: #207. Thiết kế: Figma "UI-UX DineVina", page **4. 🛡️ Admin Dashboard** (section A0–A5, AS).

## Phạm vi

Thay đổi này chỉnh giao diện Trang quản trị (`apps/admin`). Luồng nghiệp vụ, dữ liệu và API giữ nguyên.
CSS mới nằm trong `apps/admin/src/admin-v2.css` (tiền tố `av2-`) và chỉ được import trong `apps/admin/src/main.tsx`
(sau CSS dùng chung), nên phía khách và cổng đối tác không bị ảnh hưởng. Không sửa `packages/shared`.

## Thay đổi chính

| Khu vực | Thay đổi |
| --- | --- |
| Khung trang | Bỏ header ngang, khối giới thiệu và footer. Thay bằng thanh bên trái (`AdminSidebar.tsx`): logo, nhãn "Admin Console", hai nhóm "Hỗ trợ" / "Kiểm duyệt" có icon, số hồ sơ và ưu đãi đang chờ duyệt cạnh mục, ô người dùng và nút đăng xuất. Nút ‹ thu gọn thanh bên còn icon. Dưới 900px thanh bên mở dạng sheet từ nút ☰. Thanh trên cùng ghi đường dẫn và tên tab đang mở. |
| Token | Font Be Vietnam Pro, màu, bo góc theo biến của Figma; nhãn trạng thái dạng pill có chấm; nút Duyệt màu xanh, Trả sửa / Từ chối viền đỏ, Tạm ngưng màu mực. |
| Duyệt nhà hàng (A1, A2) | Dạng **danh sách → chi tiết**. Danh sách: hàng tab trạng thái (Chờ duyệt mặc định, có số đếm), ô tìm kiếm, lọc quận, bảng Nhà hàng / Quận · địa chỉ / Chủ sở hữu / Gửi lúc (Duyệt lúc ở tab Đã duyệt) / Phiên bản / Trạng thái. Bấm một dòng mở chi tiết (`AdminVenueDetail.tsx`): bảng thông tin, ảnh bìa, danh sách kiểm tra (quận thuộc TP.HCM, trường còn thiếu), lịch sử kiểm duyệt, thanh nút Tạm ngưng / Trả sửa / Duyệt dính đáy. Thanh "← Quay lại danh sách" có vị trí hồ sơ và nút ‹ › sang hồ sơ trước/sau. Sau thao tác, màn chi tiết giữ hồ sơ đó với trạng thái mới. |
| Duyệt khuyến mãi (A3) | Cùng cấu trúc danh sách → chi tiết (`AdminPromotionDetail.tsx`): bảng Ưu đãi / Nhà hàng / Loại / Hiệu lực / Trạng thái; chi tiết có khối "Nội dung ưu đãi", điều kiện, thời gian, nhà hàng liên kết, lịch sử kiểm duyệt; nút Từ chối / Tạm ngưng / Duyệt. |
| Hỗ trợ đặt bàn (A4) | Thẻ "Tìm đặt bàn" có nhãn "Chỉ đọc", bảng kết quả, cột "Lịch sử trạng thái" dạng dòng thời gian. |
| Yêu cầu tiệc (A5) | Danh sách bên trái, chi tiết bên phải (`AdminEventDetail.tsx`): bảng thông tin, lịch sử báo giá, slot giữ chỗ F7, khối duyệt hủy tiệc, nhật ký kiểm toán. |
| Lý do bắt buộc | Trả sửa / Từ chối / Tạm ngưng nhập lý do trong khối `AdminReasonForm.tsx` ngay trên thanh nút. |
| Đăng nhập, 404, đang tải | Nhãn "Admin Console", nút chính màu mực; trang 404 dạng thẻ giữa màn hình; màn "Đang kiểm tra phiên quản trị". |

Danh sách dưới 1280px ẩn cột phụ (Chủ sở hữu, Phiên bản, Loại); dưới 900px mỗi dòng xếp thành thẻ.

## Chưa làm

- Tab trạng thái Tạm ngưng / Từ chối / Đã rút chưa có số đếm (API danh sách chưa trả các số này).
- Ô "Sắp xếp" trong Figma chưa làm vì API chưa hỗ trợ sắp xếp.

## Kiểm tra

- `npm run build:admin` (hoặc `cd apps/admin && npx tsc --noEmit && npx vite build`),
  `node scripts/hooks/check-frontend-file.mjs apps/admin/src`.
- E2E liên quan trang quản trị (cần database mới):
  `DATABASE_URL=sqlite:///<thư mục tạm>/e2e.db npx playwright test tests-e2e/admin-portal.spec.ts tests-e2e/admin-support.spec.ts tests-e2e/f2-onboarding.spec.ts tests-e2e/f8-promotions.spec.ts tests-e2e/f6-event-inquiries.spec.ts`.
  Các bước admin trong `admin-portal`, `admin-support`, `f2-onboarding`, `f8-promotions` được cập nhật:
  đọc tên người dùng ở thanh bên, bấm dòng trong bảng để mở chi tiết, tìm thẻ chi tiết theo `article` có nhãn.
