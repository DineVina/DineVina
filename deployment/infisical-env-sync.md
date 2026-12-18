# Đồng bộ môi trường với Infisical

Repo liên kết Infisical Cloud, organization `DineVina`, project ID trong
`.infisical.yaml`. Hướng dẫn này dành cho thành viên và agent; chạy lệnh từ
root repo. Skill cho agent: [infisical-env-sync](../.agents/skills/infisical-env-sync/SKILL.md).

## Quyền truy cập và thiết lập

1. Mỗi thành viên dùng tài khoản Infisical riêng. Nếu chưa có quyền, nhờ admin
   mời email vào organization và cấp quyền project, môi trường cần dùng. Vào
   organization không mặc định chứng minh đã có quyền đọc project hoặc `dev`.
2. Cài [Infisical CLI](https://infisical.com/docs/cli/overview), rồi đăng nhập
   qua browser và bind profile riêng cho thư mục repo:

   ```bash
   infisical login --domain https://app.infisical.com --save-as dinevina
   infisical profile bind dinevina
   infisical profile current --silent
   ```

   Kiểm tra domain, organization và project ID; không đổi profile mặc định
   toàn máy. Nếu agent không thể hoàn tất đăng nhập tương tác, thành viên tự
   đăng nhập và báo agent tiếp tục, không chia sẻ token qua chat.

## Lấy cấu hình

Mặc định dùng `dev`, không dùng `prod` trừ khi nhiệm vụ và quyền truy cập yêu
cầu. Trước khi pull, lưu ý script có thể thay `.env` hiện tại: nếu nội dung
khác, nó tạo `.env.bak` (và có thể ghi đè backup cũ). Xem lại các thay đổi
local cần giữ trước khi chạy.

```bash
./scripts/sync-env.sh -e dev
./scripts/sync-env.sh --check
```

Script ghi `.env` với quyền 600; `.env` và `.env.bak` không được commit hoặc
in ra terminal/chat/log. `--check` chỉ so sánh **tên** với `.env.example`,
không kiểm tra giá trị, kết nối hay quyền. Các khóa Supabase và `HF_TOKEN`
trong example là tùy chọn cho tác vụ liên quan; báo thiếu tên không tự động
có nghĩa ứng dụng cơ bản không chạy được. Kiểm tra môi trường đích phù hợp
với máy và tác vụ: URL dùng hostname Docker hoặc SSH tunnel trên EC2 có thể
không hoạt động trên máy thành viên, và không nên mặc định dùng database
đang phục vụ ứng dụng để thử nghiệm.

Nếu không cần ghi `.env`, có thể inject vào tiến trình:

```bash
infisical run --env=dev -- env PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload --port 8000
```

Không in giá trị secrets từ tiến trình. Các biến `POSTGRES_DB`, `POSTGRES_USER`,
`POSTGRES_PASSWORD` cấu hình container PostgreSQL trong Compose;
`DATABASE_URL` là kết nối backend sử dụng. Chúng không tự sinh từ Infisical
hay Compose. Không sao chép nguyên `.env` EC2 sang `dev`: cấu hình production
và cấu hình local có mục đích và quyền truy cập khác nhau. Token cá nhân như
Hugging Face nên do từng người quản lý theo quyền cần thiết.

## Xử lý sự cố và cập nhật

- CLI báo chưa đăng nhập: thành viên đăng nhập lại, bind profile tại repo và
  kiểm tra `infisical profile current --silent`.
- Bị từ chối truy cập: nhờ admin kiểm tra membership organization, project,
  môi trường và quyền đọc; không thử dùng tài khoản hoặc token của người khác.
- Remote không có secret: script giữ `.env` hiện có khi file không rỗng;
  kiểm tra project, environment và quyền. Không dùng `--force` nếu chưa xác
  nhận với người dùng môi trường đích và việc ghi đè.
- Lỗi kết nối database: kiểm tra hostname, mạng, tunnel và môi trường được
  chọn mà không xuất URL hoặc mật khẩu. Không sửa database đang hoạt động để
  xử lý lỗi local.

`./scripts/sync-env.sh --push -e dev` ghi các dòng không rỗng từ `.env` lên
Infisical và có thể ghi đè giá trị chia sẻ. Trước khi dùng `--push`, agent
phải được người dùng xác nhận môi trường đích; không tự đẩy lên `prod`. Cập
nhật `.env.example` bằng placeholder nếu thêm tên biến dùng chung, không đưa
secret thật vào repo. Lệnh pull không tự cập nhật cấu hình EC2 hoặc ứng dụng
đang chạy.
