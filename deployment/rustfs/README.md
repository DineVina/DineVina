# RustFS cho ảnh bìa nhà hàng

Tham khảo [ADR 0013](../../docs/adr/0013-venue-cover-rustfs.md). Backend xác thực đối tác, nhận file JPG/PNG/WebP tối đa 5 MiB và 20 MP, chuyển thành WebP không metadata, lưu object mới và trả URL `/api/venue-cover-images/<id>.webp`. Ảnh ở URL này có thể xem công khai. Form giữ ảnh cũ khi upload lỗi; file đã tải lên nhưng không lưu hồ sơ có thể bị bỏ mồ côi. Không xóa tự động khi đổi ảnh vì revision cũ còn tham chiếu.

## Trạng thái thử nghiệm GCP

Ngày 2026-12-26, trên VM DineVina `8.231.251.62` đã cài binary RustFS 1.0.7 (SHA-256 archive `c90a40ba8cdc1468c71029a4d65fdd13449720183d3a8e00bc61ab09fcd448a5`), service `dinevina-rustfs`, bucket `dinevina-venue-covers` và kiểm tra S3 put/get/delete cùng upload/đọc qua API thử nghiệm. Service chỉ bind `127.0.0.1:19000`, console tắt, dữ liệu tại `/var/lib/dinevina-rustfs`, giới hạn 256 MiB và 50% CPU. Credentials nằm trong `/etc/dinevina/rustfs.env` mode 0600, không đưa vào Git/log. Máy dưới mức tối thiểu RAM RustFS công bố; kiểm tra RSS, MemAvailable, swap, PostgreSQL và đĩa thường xuyên. Một nút/một đĩa không có redundancy; cần backup ngoài máy và diễn tập phục hồi trước khi dùng cho dữ liệu quan trọng. Không có backup tự động được thiết lập trong thay đổi này.

Trên máy mới, kiểm tra tài nguyên và PostgreSQL, tải archive 1.0.7 chính thức từ GitHub rồi chạy `bash deployment/rustfs/install-gcp.sh <archive>`; script kiểm SHA-256, từ chối ghi đè và dừng service nếu health check hoặc PostgreSQL thất bại. Tạo bucket riêng bằng S3 client đã xác thực. Không dùng default credentials. Không mở port 19000/console ra Internet.

## Kết nối backend và kích hoạt

**Đã cấu hình tunnel riêng `dinevina-rustfs-tunnel`, credential S3 giới hạn đọc/ghi prefix `venue-covers/` và biến môi trường trên EC2; tunnel PostgreSQL vẫn chạy. Proxy GCP và EC2 đã cho phép request 5 MiB. Kuma có monitor `DineVina RustFS` (HTTP qua tunnel). Code upload chưa được triển khai; cần PR được review/merge và deploy trước khi người dùng sử dụng.** Trước khi kích hoạt chức năng:

1. Với máy EC2 mới, tạo SSH key riêng, pin host key GCP đã xác minh và cấp public key với `restrict,port-forwarding,permitopen="127.0.0.1:19000"`; không thay đổi key tunnel PostgreSQL. Đặt key và `known_hosts` vào `~/.dinevina/rustfs-tunnel/`, rồi chạy `bash deployment/rustfs/tunnel-ec2.sh` bằng image tunnel hiện có. Xác minh tunnel từ mạng Docker; không publish port ra host.
2. Khi thiết lập lại, tạo credential S3 chỉ có quyền đọc/ghi prefix ảnh; không dùng root lâu dài. Cấu hình `VENUE_IMAGE_S3_ENDPOINT=http://dinevina-rustfs-tunnel:19000`, `VENUE_IMAGE_S3_BUCKET=dinevina-venue-covers`, `VENUE_IMAGE_S3_ACCESS_KEY`, `VENUE_IMAGE_S3_SECRET_KEY`, và `VENUE_IMAGE_PUBLIC_BASE_URL=https://dinevina.duckdns.org` trong môi trường backend. Không in credential. Giá trị trên EC2 chưa đồng bộ về Infisical vì phiên DineVina đã hết hạn; cần đăng nhập lại và xác nhận môi trường trước `sync-env.sh --push` theo quy định repo. Kiểm tra cả blue/green slot nhận cấu hình sau khi triển khai.
3. Nginx GCP và proxy EC2 phải cho phép request 5 MiB. Cấu hình đang chạy và template đã cập nhật, xác thực `nginx -t` và reload; bản sao trước thay đổi được giữ trên từng máy. Chạy smoke test API và cả ba cổng, gồm ảnh gần 5 MiB, trước khi thông báo tính năng sẵn sàng.
4. Thiết lập backup ngoài VM, kiểm tra khôi phục, giám sát RAM/đĩa và cảnh báo; có quy trình dừng `sudo systemctl stop dinevina-rustfs` nếu ảnh hưởng PostgreSQL. Không xóa dữ liệu bucket khi rollback. Chưa có chính sách dọn object mồ côi: đối chiếu tất cả revision trước khi thực hiện bất kỳ đợt dọn nào.

## Kiểm thử

`PYTHONPATH=backend .venv/bin/pytest backend/tests/test_venue_image_storage.py -q`. Tùy chọn test S3 thật với RustFS cục bộ dùng credentials test trong test và `TEST_RUSTFS_ENDPOINT=http://127.0.0.1:<port>`; test tạo bucket ngẫu nhiên, đọc/ghi rồi xóa. Không trỏ test này vào server có dữ liệu thật. E2E F2 mô phỏng response upload để kiểm tra form, backend test kiểm tra quyền, định dạng, giới hạn và lỗi kho ảnh.

## Uptime Kuma

Monitor `DineVina RustFS` kiểm tra HTTP `/health` qua `dinevina-rustfs-tunnel:19000` mỗi 60 giây. Nó kiểm tra liveness và tunnel, không xác nhận quyền S3, dung lượng hay khả năng ghi ảnh; cần bổ sung giám sát dung lượng/RAM, kiểm tra đọc/ghi và kênh cảnh báo độc lập.
