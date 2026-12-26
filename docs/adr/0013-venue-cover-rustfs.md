# ADR 0013: Ảnh bìa nhà hàng trong RustFS

- Trạng thái: đề xuất; đã thử RustFS đơn nút trên VM GCP DineVina.
- Ngày: 2026-12-26

## Bối cảnh

Đối tác phải tự host ảnh và dán URL khi tạo hồ sơ. Backend chạy EC2, PostgreSQL và proxy chạy trên GCP; ảnh cần hiển thị trên cả ba cổng. VM hiện chỉ khoảng 1 GB RAM và dùng chung với PostgreSQL. Các bản hồ sơ đã công khai phải giữ ảnh cũ khi bản mới chờ duyệt.

## Quyết định

Form gửi file ảnh trực tiếp tới API đã xác thực vai trò đối tác. API giới hạn 5 MiB/20 megapixel, giải mã JPG/PNG/WebP, bỏ metadata, giới hạn kích thước và lưu WebP bằng khóa ngẫu nhiên vào bucket RustFS riêng; API phục vụ ảnh qua URL không cần đăng nhập. Giữ `cover_image` là URL để không thay đổi schema và tương thích URL ảnh cũ. Bucket và S3 API không công khai; kết nối EC2–GCP qua SSH tunnel chỉ cho phép chuyển tiếp cổng RustFS. Mỗi ảnh là object mới, không ghi đè ảnh cũ.

RustFS 1.0.7 được thử nghiệm trên VM hiện tại, bind loopback và giới hạn 256 MiB, theo lựa chọn của nhóm. Đây là triển khai thử nghiệm một nút, không có dự phòng hay backup tự động; không xem là sẵn sàng lưu ảnh quan trọng trước khi có giám sát, backup/khôi phục được kiểm thử, tài khoản S3 giới hạn quyền và đánh giá tải. RustFS công bố tối thiểu 1 GB RAM cho môi trường thử nghiệm, cao hơn RAM còn trống trên VM. [Tài liệu phần cứng RustFS](https://docs.rustfs.com/en/installation/requirement/checklists/hardware-selection).

## Phương án

- URL bên ngoài: không cần hạ tầng nhưng buộc đối tác tự host ảnh.
- Supabase Storage hoặc dịch vụ object storage quản lý: giảm vận hành nhưng không đáp ứng lựa chọn RustFS tự quản lý trên GCP.
- Lưu ảnh trên filesystem API: dễ triển khai nhưng không chia sẻ an toàn giữa hai phiên bản API và có thể mất khi thay container.

## Hệ quả

Cần vận hành kết nối riêng, credential, giám sát dung lượng/RAM và backup bucket. Ảnh được tải lên trước khi lưu hồ sơ, vì vậy ảnh bỏ dở hoặc thay thế có thể trở thành object không còn tham chiếu; chưa tự động xóa để tránh xóa ảnh của revision cũ. Trình duyệt có URL ảnh có thể xem ảnh kể cả trước khi hồ sơ duyệt; không dùng luồng này cho tài liệu riêng tư. Nếu kho ảnh hoặc tunnel lỗi, upload trả lỗi và hồ sơ cũ không đổi. Xem [runbook](../../deployment/rustfs/README.md).
