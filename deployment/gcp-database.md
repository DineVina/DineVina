# PostgreSQL tự quản lý trên GCP

Tài liệu này ghi lại hướng triển khai được chọn và trạng thái khảo sát ngày 2026-12-15, có cập nhật vận hành ngày 2026-12-16. Xem [ADR](adr/0001-gcp-self-hosted-database.md) để biết phạm vi quyết định.

## Truy cập máy

```bash
ssh nhankun2006@8.231.251.62
```

Đây là địa chỉ và tên tài khoản, không phải thông tin xác thực. Mỗi thành viên cần được cấp quyền truy cập riêng. Xác minh fingerprint host key qua kênh tin cậy trước lần kết nối đầu tiên. Không đưa private key, mật khẩu, token, connection string chứa mật khẩu hoặc file `.env` vào Git, tài liệu hay log.

Tại thời điểm kiểm tra, tài khoản trên có `sudo` không cần mật khẩu; quyền này cho phép quản trị toàn bộ máy. Việc cấp quyền SSH hoặc sudo cho người khác do quản trị viên quyết định.

## Trạng thái thực tế

- Backend hiện chạy trên AWS EC2 theo thông tin của nhóm. Ngày 2026-12-16 đã xóa service `dinevina.service` và virtualenv cũ trên GCP. Source checkout cũ được giữ lại vì có thay đổi chưa commit và file cấu hình riêng.
- Kiểm tra ngày 2026-12-16: Nginx proxy frontend tới `dinevina-web.vercel.app` và `/api/` tới backend EC2 tại `15.134.77.76:8080`. Khi frontend upstream trả lỗi 500/502/503/504, Nginx dùng bản dự phòng trong `/var/www/dinevina-failover`. Frontend tĩnh cũ `/var/www/dinevina` đã được xóa; bản dự phòng vẫn được giữ lại. Xem [runbook frontend failover](frontend-failover/README.md) để biết route, giới hạn và cách vận hành.
- PostgreSQL 17.12 trên GCP chỉ lắng nghe trên localhost. Backend EC2 đã được chuyển sang database `dinevina_gcp`; trình duyệt trên Vercel đã kiểm tra thành công `/api/venues` với nhà hàng chỉ có trong bản gộp. Tại thời điểm chuyển có 29 nhà hàng, 54 món, 10 lượt đặt và 2 yêu cầu sự kiện.
- Ngày 2026-12-16 đã xóa ba database thử nghiệm `dinevina_migration_test`, `dinevina_backend_test` và `dinevina_backend_verify`; `dinevina_gcp` được giữ lại. Trước đó bản migration test có 10 bảng `public` đã được đối chiếu số dòng và nội dung với Supabase. Supabase Cloud chưa bị dừng.
- Supabase được giữ cô lập: backend không tự đồng bộ hoặc truy vấn Supabase khi khởi động. Endpoint `/api/supabase-status` trả `enabled: false` và lý do `isolated`. Thay đổi mã này có hiệu lực sau khi backend mới được triển khai.
- Máy có khoảng 1 GB RAM, 2 CPU và đĩa 30 GB. Không dựng đầy đủ Supabase tự quản lý trên máy này khi chưa đánh giá tài nguyên và ảnh hưởng tới dịch vụ hiện có.
- Tại thời điểm khảo sát, Supabase có 10 bảng `public`, 0 tài khoản Auth, 0 bucket Storage và 3 chính sách RLS trong `public`. Số lượng có thể thay đổi; kiểm tra lại trước khi di chuyển.
- Backend EC2 và Supabase có schema khác nhau. Theo lựa chọn của nhóm, bản gộp giữ bản ghi EC2 khi trùng ID, thêm 3 nhà hàng, 3 món và 4 lượt đặt từ Supabase. `dinevina_backend_verify` từng là bản gộp thử nghiệm, tách khỏi database đang phục vụ Vercel, và đã được xóa.

## Bản xuất và kiểm thử

[`supabase-public-schema.sql`](supabase-public-schema.sql) là bản dựng từ metadata của schema `public` trên Supabase tại thời điểm kiểm tra, không phải bản backup đầy đủ: không gồm data, grants, Auth, Storage, extension, event trigger hoặc function quản trị Supabase. Cần tạo role `anon` và `authenticated` trước khi chạy trên database thử nghiệm rỗng; không coi các policy được sao chép là cấu hình phân quyền hoàn chỉnh. Không lưu data thực, thông tin đăng nhập hoặc dump vào repo.

[`import-supabase-into-backend.sql`](import-supabase-into-backend.sql) gộp `venues`, `dishes` và `reservations` từ foreign tables `supabase_import` vào database backend; các ID đã có được giữ nguyên. Các bảng Supabase còn lại vẫn nằm trong bản sao nguồn, không tự động trở thành tính năng backend. Một số trường không có tương đương: ảnh gallery, nhãn mẫu, deadline, customer ID thiếu và thông tin món được chuyển đổi hoặc bổ sung mặc định theo script. Cả 4 reservation Supabase không có customer ID nên được gán mã legacy; chưa khôi phục quyền truy cập của khách và cần nhóm đối chiếu. Script từ chối giá món có phần lẻ và rollback khi gặp xung đột unique khác ID.

Kiểm tra cấu trúc và tham chiếu trên bản sao thử nghiệm bằng `psql -v ON_ERROR_STOP=1 -d <database-thu-nghiem> -f deployment/tests/test_supabase_snapshot.sql`. Kiểm tra các ID được gộp bằng `deployment/tests/test_supabase_merge.sql` với cùng `psql` trên bản sao backend đã kết nối foreign tables. Khi đã có một nhà hàng chỉ tồn tại ở GCP và được API trả về, chạy browser smoke test bằng `LIVE_DATABASE_VENUE_ID=<id> LIVE_DATABASE_VENUE_NAME=<ten> bunx playwright test -c playwright.live.config.ts` trong `frontend/`. Kiểm tra độc lập rằng record chỉ có ở database GCP: bản thân HTTP 200 không chứng minh backend đang dùng database nào.

## Kết nối và vận hành

Container `dinevina-gcp-tunnel` trên EC2 có restart policy `unless-stopped` và nối mạng Docker `dinevina-dev_default`. Nó chuyển cổng 15432 trong mạng Docker qua SSH đến `127.0.0.1:5432` trên GCP; không publish cổng database ra host. Host key được pin, private key nằm trong `~/.dinevina/gcp-tunnel/` trên EC2, và public key ở GCP bị giới hạn chỉ port-forward đến PostgreSQL. Backend dùng `DATABASE_URL` trong `~/.dinevina/.env`; không in hoặc commit nội dung file này.

Xem trạng thái bằng `docker ps --filter name=dinevina-gcp-tunnel` và `docker logs dinevina-gcp-tunnel`. [`gcp-tunnel.sh`](gcp-tunnel.sh) và [Dockerfile](Dockerfile.gcp-tunnel) tái tạo container sau khi đã cấp key giới hạn và xác minh host key; script từ chối ghi đè container hiện có. Chạy trên EC2 từ checkout, truyền image API đã triển khai theo SHA làm đối số. Đảm bảo tunnel hoạt động trước khi restart hoặc deploy API. Compose vẫn giữ container PostgreSQL EC2 cũ và volume; API hiện không dùng database đó.

Database EC2 cũ và bản sao `~/.dinevina/gcp-tunnel/env-before-gcp` được giữ để phục hồi cấu hình. Database cũ không nhận các thay đổi sau cutover; rollback mà không đồng bộ lại sẽ mất các ghi mới. Lập kế hoạch sao lưu và khôi phục, đồng bộ thay đổi, kiểm thử và phối hợp downtime trước rollback. Chưa có bằng chứng đã thiết lập backup tự động trên GCP.

PostgreSQL đơn thuần không thay thế Auth, Storage, Realtime hoặc Data API. Các dịch vụ này chưa được chuyển; không dừng Supabase Cloud trước khi nhóm xác nhận không còn phụ thuộc. Tiếp tục kiểm kê tích hợp, cấu hình provider và quyền truy cập theo [hướng dẫn self-hosting](https://supabase.com/docs/guides/self-hosting/docker).
