# Trang Giới thiệu (`/gioi-thieu`)

Issue: [#161](https://github.com/DineVina/DineVina/issues/161)

## Nội dung

- **Giới thiệu dự án:** sứ mệnh DineVina, hai nút hành động (khám phá nhà hàng, liên hệ) và thẻ tóm tắt (3 cổng người dùng, 5 thành viên, 1 hệ gợi ý AI).
- **Dự án** (`#du-an`): bốn trụ cột chính gồm khách hàng, đối tác nhà hàng, quản trị viên và gợi ý thông minh.
- **Đội ngũ** (`#doi-ngu`): 5 thành viên với ảnh, họ tên, vai trò Scrum/kỹ thuật và MSSV. Không hiển thị email cá nhân.
- **Liên hệ** (`#lien-he`): một email chung duy nhất `hoangcaophong.work@gmail.com` (link `mailto:`).

## File liên quan

| File | Vai trò |
| --- | --- |
| `apps/web/src/AboutContent.tsx` | Nội dung và cấu trúc trang |
| `apps/web/src/about.css` | Style riêng của trang (prefix `ab-`), responsive 1050 / 760 / 340 px |
| `apps/web/src/assets/team/*.webp` | Ảnh thành viên, 480×480 WebP (~5–37 KB mỗi ảnh) |
| `packages/shared/src/types/venue.ts` | `teamMembers`: họ tên, vai trò, MSSV, cờ `leader` |

## Cập nhật thành viên hoặc ảnh

1. Sửa `teamMembers` trong `packages/shared/src/types/venue.ts`.
2. Thay ảnh trong `apps/web/src/assets/team/` (khuyến nghị vuông, WebP ≤ 480 px), ví dụ:
   `magick input.jpg -strip -resize 480x480^ -gravity center -extent 480x480 -quality 80 ten.webp`
3. Cập nhật `memberPhotos` trong `AboutContent.tsx` (theo MSSV); `focus` là `object-position` để căn khuôn mặt.

## Kiểm tra

```bash
./scripts/frontend.sh check:files
bun run build   # fallback: npm run build
bun run dev:web # mở http://127.0.0.1:5173/gioi-thieu
```

Chuyển động (reveal, hover) tự tắt khi người dùng bật `prefers-reduced-motion`.

## Lưu ý về hiệu ứng reveal

Các khối có `data-reveal` bắt đầu ở `opacity: 0` và chỉ hiện khi được gắn class `is-visible`. `App` hiển thị trạng thái "Đang kiểm tra phiên đăng nhập…" trước khi render trang này, nên observer của `App` chạy khi trang chưa có trong DOM. Vì vậy `AboutContent` tự gọi `useRevealOnScroll` khi mount. Regression test: `tests-e2e/about-page.spec.ts`.
