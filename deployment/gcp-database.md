# PostgreSQL tự quản lý trên GCP

Tài liệu này ghi lại hướng triển khai được chọn và trạng thái khảo sát ngày 2026-12-15. Xem [ADR](adr/0001-gcp-self-hosted-database.md) để biết phạm vi quyết định.

## Truy cập máy

```bash
ssh nhankun2006@8.231.251.62
```

Đây là địa chỉ và tên tài khoản, không phải thông tin xác thực. Mỗi thành viên cần được cấp quyền truy cập riêng. Xác minh fingerprint host key qua kênh tin cậy trước lần kết nối đầu tiên. Không đưa private key, mật khẩu, token, connection string chứa mật khẩu hoặc file `.env` vào Git, tài liệu hay log.

Tại thời điểm kiểm tra, tài khoản trên có `sudo` không cần mật khẩu; quyền này cho phép quản trị toàn bộ máy. Việc cấp quyền SSH hoặc sudo cho người khác do quản trị viên quyết định.

## Trạng thái thực tế

- Backend hiện chạy trên AWS EC2 theo thông tin của nhóm. Service `dinevina.service` cũ trên GCP đã dừng và bị vô hiệu hóa; source checkout và virtualenv cũ vẫn còn.
- Nginx trên GCP vẫn phục vụ frontend tĩnh từ `/var/www/dinevina`; `/api/` vẫn trỏ tới backend cũ `127.0.0.1:8000` và sẽ lỗi khi service dừng. Chưa xác minh kết nối tới backend AWS.
- PostgreSQL 17.12 đã được cài trên GCP; cluster `17/main` chỉ lắng nghe trên localhost. `dinevina_migration_test` chứa bản chụp schema `public` và dữ liệu Supabase ngày 2026-12-15; 10 bảng đã được đối chiếu số dòng và nội dung. `dinevina_backend_test` là bản sao thử nghiệm riêng của database EC2. Ứng dụng chưa được chuyển sang GCP và Supabase Cloud chưa bị dừng.
- Máy có khoảng 1 GB RAM, 2 CPU và đĩa 30 GB. Không dựng đầy đủ Supabase tự quản lý trên máy này khi chưa đánh giá tài nguyên và ảnh hưởng tới dịch vụ hiện có.
- Tại thời điểm khảo sát, Supabase có 10 bảng `public`, 0 tài khoản Auth, 0 bucket Storage và 3 chính sách RLS trong `public`. Số lượng có thể thay đổi; kiểm tra lại trước khi di chuyển.
- Backend EC2 và Supabase có schema khác nhau; cả hai chứa dữ liệu, 26 ID nhà hàng trùng nhau và Supabase có thêm 3 ID. Không trỏ backend vào bản sao Supabase trước khi quyết định cách gộp và chạy kiểm thử tương thích.
- Theo lựa chọn của nhóm, bản gộp thử nghiệm giữ bản ghi EC2 khi trùng ID, thêm 3 nhà hàng, 3 món và 4 lượt đặt từ Supabase. `dinevina_backend_verify` là bản thử nghiệm đã được chạy backend và smoke test qua tunnel tạm; không phải database đang phục vụ Vercel.

## Bản xuất và kiểm thử

[`supabase-public-schema.sql`](supabase-public-schema.sql) là bản dựng từ metadata của schema `public` trên Supabase tại thời điểm kiểm tra, không phải bản backup đầy đủ: không gồm data, grants, Auth, Storage, extension, event trigger hoặc function quản trị Supabase. Cần tạo role `anon` và `authenticated` trước khi chạy trên database thử nghiệm rỗng; không coi các policy được sao chép là cấu hình phân quyền hoàn chỉnh. Không lưu data thực, thông tin đăng nhập hoặc dump vào repo.

[`import-supabase-into-backend.sql`](import-supabase-into-backend.sql) gộp `venues`, `dishes` và `reservations` từ foreign tables `supabase_import` vào bản sao database backend; các ID đã có được giữ nguyên. Các bảng Supabase còn lại vẫn nằm trong bản sao nguồn, không tự động trở thành tính năng backend. Một số trường không có tương đương: ảnh gallery, nhãn mẫu, deadline, customer ID thiếu và thông tin món được chuyển đổi hoặc bổ sung mặc định theo script. Cần review các mặc định này, đặc biệt quyền truy cập reservation của khách, trước khi sử dụng thật. Script từ chối giá món có phần lẻ và sẽ rollback khi gặp xung đột unique khác ID.

Kiểm tra cấu trúc và tham chiếu trên bản sao thử nghiệm bằng `psql -v ON_ERROR_STOP=1 -d <database-thu-nghiem> -f deployment/tests/test_supabase_snapshot.sql`. Kiểm tra các ID được gộp bằng `deployment/tests/test_supabase_merge.sql` với cùng `psql` trên bản sao backend đã kết nối foreign tables. Khi đã có một nhà hàng chỉ tồn tại ở GCP và được API trả về, chạy browser smoke test bằng `LIVE_DATABASE_VENUE_ID=<id> LIVE_DATABASE_VENUE_NAME=<ten> bunx playwright test -c playwright.live.config.ts` trong `frontend/`. Kiểm tra độc lập rằng record chỉ có ở database GCP: bản thân HTTP 200 không chứng minh backend đang dùng database nào.

## Hướng dẫn thực hiện tiếp

1. Xác nhận môi trường, phương án tài nguyên và phạm vi sao chép với nhóm. PostgreSQL đơn thuần không thay thế các API Supabase Auth, Storage, Realtime hoặc Data API; kiểm kê cấu hình và tích hợp thực tế trước khi chọn giải pháp. Nếu cần các dịch vụ này, xem [hướng dẫn self-hosting](https://supabase.com/docs/guides/self-hosting/docker) và [khôi phục từ Supabase Cloud](https://supabase.com/docs/guides/self-hosting/restore-from-platform).
2. Chuẩn bị database thử nghiệm tách biệt; backup và kiểm tra khả năng khôi phục. Chỉ mở kết nối cần thiết giữa EC2 và GCP qua đường mạng được bảo vệ, không công khai cổng PostgreSQL. Dùng tài khoản database giới hạn quyền và kết nối mã hóa được xác minh.
3. Sao chép schema, dữ liệu và các chính sách liên quan bằng quy trình phù hợp; đối chiếu số dòng, ràng buộc, migration và hành vi truy cập. Không xóa hoặc thay đổi nguồn trong lúc thử nghiệm. Auth, Storage, cấu hình provider và các dịch vụ khác cần được kiểm tra/chuyển riêng theo tài liệu Supabase.
4. Chuẩn bị cấu hình `DATABASE_URL` an toàn cho backend EC2 và kiểm thử ứng dụng với bản sao. Kiểm tra seed tự động, sự khác biệt schema và ảnh hưởng của việc chuyển đổi; không ghi secret vào log hoặc Git.
5. Chỉ chuyển ứng dụng sau khi nhóm duyệt kế hoạch downtime, đồng bộ dữ liệu cuối, backup, kiểm thử và rollback. Không dừng Supabase Cloud trước khi xác nhận hệ thống mới hoạt động và thống nhất thời điểm ngừng sử dụng.

Tài liệu triển khai AWS hiện tại ở [deployment/README.md](README.md) vẫn mô tả PostgreSQL trong Compose trên EC2. Cấu hình đó chưa được chuyển sang GCP; cần cập nhật và kiểm thử khi thực hiện chuyển đổi.
