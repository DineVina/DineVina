# F3 PERF-01 — Đo tải tìm kiếm nhà hàng trên PostgreSQL

## Cách chạy lại

Dùng Python từ môi trường backend đã cài `requirements.txt`, Podman và [k6 v2.4.0](https://github.com/grafana/k6/releases/tag/v2.4.0). Chạy từ thư mục gốc của repo. Docker có thể thay Podman nếu dùng cùng ảnh PostgreSQL. Hai tiến trình chỉ lắng nghe trên loopback. Database và credential bên dưới dành riêng cho bài kiểm thử cục bộ.

```bash
podman run -d --name dinevina-perf01-pg -p 127.0.0.1:58499:5432 \
  -e POSTGRES_DB=dinevina_perf01 -e POSTGRES_USER=dinevina_perf01 \
  -e POSTGRES_PASSWORD=perf01_local docker.io/library/postgres:17-alpine \
  -c shared_preload_libraries=pg_stat_statements

podman exec dinevina-perf01-pg pg_isready -U dinevina_perf01 -d dinevina_perf01
export DATABASE_URL=postgresql://dinevina_perf01:perf01_local@127.0.0.1:58499/dinevina_perf01
export PYTHONPATH=backend DINEVINA_ENV=development AUTO_CREATE_SCHEMA=false
.venv/bin/python scripts/benchmarks/seed_f3_perf01.py
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 58498 \
  --workers 1 --no-access-log --timeout-graceful-shutdown 5
```

Trong terminal khác, đợi `curl -fsS http://127.0.0.1:58498/api/health` trả 200. Chuẩn bị thống kê PostgreSQL sau khi API đã áp dụng seed riêng của các tính năng liên quan.

```bash
podman exec -i dinevina-perf01-pg psql -U dinevina_perf01 -d dinevina_perf01 <<'SQL'
SELECT count(*), count(*) FILTER (WHERE is_sample AND status = 'approved') FROM venues;
SELECT count(*) FROM dishes;
ANALYZE venues;
ANALYZE dishes;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SELECT pg_stat_statements_reset();
SQL

results=$(mktemp -d /tmp/dinevina-perf01.XXXXXXXX)
k6 run --quiet --out "json=$results/points.json.gz" scripts/benchmarks/f3_perf01.js \
  > "$results/summary.json" 2> "$results/errors.log"
```

Khi vượt ngưỡng, k6 trả mã 99 và vẫn ghi kết quả. Dừng API và container PostgreSQL sau khi lấy số liệu. Mỗi lần seed lại cần database thử nghiệm trống. Có thể chạy nhanh bằng `PERF01_SMOKE=1` với 10 request/giây trong 10 giây, rồi reset thống kê trước lượt chính thức.

## Tập dữ liệu và tải

- Seeder tạo **1.000 nhà hàng mẫu đã duyệt** với nhãn `Synthetic sample — F3 PERF-01`, tên, khu vực, ẩm thực, ngân sách, sức chứa và tiện ích tiếng Việt/Anh, cùng **3.000 món tổng hợp**. Seeder giữ một số ID cần cho seed chuẩn khi API khởi động. API thực tế bổ sung 51 món fixture vào các ID đó, đưa tổng lên 3.051 món mà không tăng số nhà hàng.
- Preflight kiểm tra danh sách và facets cùng có đúng 1.000 nhà hàng, chi tiết có thực đơn, hai tổ hợp tiếng Việt/Anh có kết quả và trả cùng danh sách ID. Các request preflight không được tính vào lượt tải chính.
- Mô hình tải [constant arrival rate của k6](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/) phát một request mỗi lượt tại **50 lượt/giây trong 300 giây**. Cấp sẵn 300 VU, timeout client 5 giây, tối đa 6 giây để các request đang chạy kết thúc. Thiết lập này giữ được tốc độ gửi ngay cả khi API chậm đến mức timeout.
- Phân bổ theo 10 lượt: 4 lượt danh sách mặc định, 2 lượt tìm kiếm tiếng Việt, 2 lượt tương đương tiếng Anh, 1 lượt facets và 1 lượt chi tiết xoay vòng qua 1.000 slug. Tìm kiếm kết hợp từ khóa, khu vực, ẩm thực, ngân sách, số khách, phòng riêng và sắp xếp theo giá.
- Tính throughput bằng số request của scenario đo chia cho 300 giây. Thống kê độ trễ theo `http_req_duration` của k6, báo chung và theo biến thể. Đối chiếu riêng tỷ lệ HTTP 200, timeout và `dropped_iterations`. Phân vị đo trên request thành công được tách riêng khi có lỗi để thấy rõ độ lệch do những request không hoàn thành.

## Kết quả ngày 21/12/2026

**PERF-01 chưa đạt.** Lượt đo tại commit ứng dụng `cceab5b` bắt đầu lúc 15:33:16 (UTC+7), phát tải trong 300 giây và kết thúc lúc 15:38:22 sau khi thu các phản hồi còn lại. k6 ghi nhận **15.001 lượt gửi**, **0 lượt bị bỏ**, tương ứng **50,00 req/s trong cửa sổ phát tải**. Khi tính cả thời gian chuẩn bị và thu phản hồi, tốc độ báo cáo của k6 là **49,13 req/s**. Chỉ **70 request trả HTTP 200** (0,23 phản hồi thành công/giây trong cửa sổ phát tải), còn **14.931 request timeout**, tương đương **99,53% lỗi**.

| Tình huống | Request | HTTP 200 | Lỗi | p50 (ms) | p95 (ms) | p99 (ms) | p95 HTTP 200 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Danh sách mặc định | 6.001 | 29 | 99,52% | 5.000,23 | 5.000,90 | 5.001,02 | 4.628,36 |
| Tìm kiếm kết hợp tiếng Việt | 3.000 | 11 | 99,63% | 5.000,26 | 5.000,91 | 5.001,03 | 4.117,10 |
| Tìm kiếm kết hợp tiếng Anh | 3.000 | 14 | 99,53% | 5.000,11 | 5.000,86 | 5.000,97 | 4.925,22 |
| Facets | 1.500 | 8 | 99,47% | 5.000,13 | 5.000,92 | 5.001,02 | 4.587,59 |
| Chi tiết nhà hàng | 1.500 | 8 | 99,47% | 5.000,21 | 5.000,90 | 5.001,01 | 4.823,95 |
| **Tổng** | **15.001** | **70** | **99,53%** | **5.000,19** | **5.000,90** | **5.001,01** | **4.883,86** |

Ba cột p50/p95/p99 gồm cả request timeout nên tập trung quanh giới hạn client 5 giây. Cột cuối chỉ tính phản hồi HTTP 200 trong scenario đo, dùng nội suy tuyến tính trên mẫu thành công. Cả hai biến thể tìm kiếm đều vượt ngưỡng 300 ms ngay cả khi chỉ tính mẫu thành công.

### Môi trường

- Intel Core i5-13450HX (16 CPU logic), RAM 15 GiB, Linux x86-64, máy dùng chung cho k6, API và PostgreSQL.
- Python 3.13.17, FastAPI 0.143.0, Uvicorn 0.54.0 với **1 worker**, SQLAlchemy 2.0.44 và psycopg2 2.9.11. Không đi qua Nginx, Vercel hay EC2.
- PostgreSQL **17.12** trong Podman 6.2.1, ảnh `postgres:17-alpine` digest `sha256:005c5c37db96c1e6652a79ea31f9886402fba81ac95dc2db897739121dd7f8f2`. Schema và index tạo từ model SQLAlchemy. `shared_buffers=128MB`, `max_connections=100`; database khoảng 14 MB sau khi khởi tạo.

### Điểm nghẽn quan sát được

- Log Uvicorn ghi nhận `sqlalchemy.exc.TimeoutError` tại lúc lấy kết nối cho truy vấn danh sách. Trace xác nhận `QueuePool` đã dùng hết 5 kết nối thường và 10 kết nối overflow, với timeout lấy kết nối là 30 giây. Mẫu giữa và cuối lượt đo đều thấy 15 phiên ứng dụng ở trạng thái `idle in transaction` chờ client (`ClientRead`). [Giải thích QueuePool của SQLAlchemy](https://docs.sqlalchemy.org/en/20/errors.html#error-3o7r).
- `pg_stat_statements` ghi nhận truy vấn nạp danh sách trả **1.000 dòng/lần**, trung bình **1,73 ms** tại PostgreSQL. Các truy vấn tải món theo lô trả tổng **341.712 dòng qua 224 lần**, trung bình **2,81 ms/lần**. Thống kê này chỉ đo thời gian thực thi SQL trên server và không tính chờ pool, tải dữ liệu qua driver hoặc xử lý Python.
- [Luồng hiện tại](../../backend/app/main.py) tải danh sách ứng viên cùng món trước khi lọc và cắt trang trong Python. Sau đó, nó đọc và chuyển toàn bộ tập nhà hàng đã duyệt thành Pydantic model để dựng facets cho từng lần gọi danh sách. Các điểm cần đo tiếp là thời gian mượn/giữ kết nối, số dòng nạp trước phân trang và chi phí dựng facets lặp lại. Lượt đo này xác định pool cạn dưới tải, chưa định lượng đóng góp riêng của từng bước trong Python.

### Kiểm tra bổ sung

Bộ pytest F3 và bộ lọc song ngữ chạy trên một database PostgreSQL 17 riêng sau benchmark, đạt **56 pass, 2 skip**. Hai bài bị skip cần cấu hình Supabase. Ruff và kiểm tra file JavaScript benchmark đều đạt.
