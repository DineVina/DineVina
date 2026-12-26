# ADR 0013 — F9 giao diện một ô chat, parse intent ưu tiên và lộ trình hybrid dense vector

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-26
- **Liên quan:** Issue `#254`, [ADR 0004](0004-f9-deterministic-recommender-with-llm-fallback.md), [ADR 0008](0008-f9-rag-and-menu-ocr.md), [docs/f9-recommendations.md](../f9-recommendations.md)

## Bối cảnh

Trong quá trình kiểm thử thực tế trên `https://dinevina.duckdns.org` (Issue `#254`), luồng `POST /api/recommendations` gặp đồng thời các vấn đề sau:

1. **Frontend hết giờ chờ trước backend:** `packages/shared/src/api/recommendationApi.ts` tự hủy request sau `6_000 ms`, trong khi log `dinevina-blue-api-1` cho thấy riêng `db_latency_ms` đã chiếm `4.750 – 6.299 ms` (trung bình ~`5,52 s`) do kéo toàn bộ ~`2.000` nhà hàng đã duyệt kèm `dishes` qua tunnel tới PostgreSQL GCP.
2. **Gemini bị giới hạn chờ ngắn:** trên container production (`F9_LLM_MODEL=gemini-3.5-flash-lite`, `F9_LLM_TIMEOUT_SECONDS=2.0`), `6/7` lần fallback ghi nhận `TimeoutError` tại `~2.000 ms` và `1/7` lần là `HTTPError 503` tại `1.543 ms` (không phải lỗi API key).
3. **Thông báo lỗi gây hiểu nhầm:** mọi lỗi phía client (kể cả timeout tự hủy) đều hiển thị câu chung *"Dịch vụ gợi ý gặp sự cố kết nối"*.
4. **Form nhiều ô ghi đè câu mô tả tự nhiên:** `RecommenderModal` luôn gửi ngày mặc định (hôm nay), giờ mặc định và số khách mặc định kèm `natural_query`, làm mất các mốc như *"ngày mai"* trong câu người dùng nhập.
5. **Parse intent tiếng Việt còn thiếu:** `_parse_intent` chưa nhận diện alias *"quán Việt"* và định dạng tiền tệ đầy đủ như *"dưới 300.000 đ/người"*.
6. **Tách biệt RAG hướng dẫn:** `POST /api/assistant/guides` trả `503` vì thư mục `/app/rag-index` chưa tồn tại trong container production.

## Quyết định

1. **Chuyển `RecommenderModal` sang giao diện một ô chat duy nhất (`natural_query`):**
   - Chỉ gửi `consent_granted`, `natural_query` và `limit` (trừ khi người dùng bấm chip khung giờ gợi ý lân cận để đổi giờ), để backend tách ngày/giờ/số khách/khu vực/ẩm thực/ngân sách trực tiếp từ câu tự nhiên mà không bị giá trị mặc định của form ghi đè.
   - Hiển thị các thẻ tóm tắt `parsed_intent` ngay trên đầu danh sách kết quả để người dùng kiểm chứng tiêu chí hệ thống đã hiểu.
   - Giữ nguyên checkbox đồng ý xử lý phiên (`PRIV-01`) và nút chuyển sang bộ lọc thủ công F3.
2. **Tăng timeout frontend lên `20_000 ms` và tách rõ lỗi timeout:**
   - Xuất `RecommendationTimeoutError` (`code = 'TIMEOUT'`) trong `packages/shared/src/api/recommendationApi.ts`.
   - Giao diện báo rõ dịch vụ phản hồi quá lâu và hiển thị nút **Thử lại** thay vì báo *"sự cố kết nối"*.
   - Giữ nguyên giới hạn chờ tổng phía backend `MAX_LLM_WAIT_SECONDS = 2.0` (theo `BUG-F9-01`) để không làm nghẽn API khi provider chậm/503.
3. **Mở rộng parse intent và đẩy điều kiện cứng xuống SQL:**
   - Bổ sung alias hội thoại tự nhiên cho ẩm thực (ví dụ *"quán Việt"*, *"đồ Việt"*, *"ăn Việt"*, *"quán Nhật"*, *"quán chay"*, ...).
   - Mở rộng `_extract_budget_vnd` và `_scale_vnd` hỗ trợ định dạng tiền tệ đầy đủ tiếng Việt (`đ`, `đồng`, `vnđ`, `vnd`, dấu phân cách nghìn `.` / `,`).
   - Đẩy ràng buộc cứng `VenueModel.max_capacity >= intent.party_size` vào câu SQL truy vấn `VenueModel`.
4. **Định hướng kiến trúc Hybrid (Parse intent → SQL lọc cứng → Dense vector → Check bàn trống live):**
   - Giữ thứ tự **parse intent trước**, lọc cứng trên SQL (`approved`, `max_capacity`, và mở rộng lọc theo `district`/`budget` khi không cần nới lỏng AF-1), sau đó mới bổ sung chấm điểm ngữ nghĩa **dense vector** (ưu tiên `pgvector` ngay trong PostgreSQL GCP thay vì index file rời để tránh lệch dữ liệu/thiếu mount) trên top ứng viên, rồi kiểm tra chỗ trống F7/F5 live trước khi LLM diễn giải.
   - PR này triển khai ngay các phần không cần đổi hạ tầng DB (single-chat UX, timeout `20s`, parse intent, SQL `max_capacity`, tài liệu và kiểm thử); phần tích hợp `pgvector` sẽ được tách thành migration + PR riêng sau khi xác nhận extension trên PostgreSQL GCP.

## Phương án đã cân nhắc

- **Chỉ dùng RAG / dense vector search để gợi ý nhà hàng:** Bị loại vì vector search kém chính xác với ràng buộc số học (`<= 300.000 đ`, `4 người`), trạng thái `approved` và đặc biệt là chỗ trống thời gian thực (F7 trừ booking F5).
- **Giữ nguyên form 7 ô nhập kèm ô mô tả:** Bị loại vì giao diện nặng, trùng lặp với `natural_query` và gây lỗi giá trị mặc định ghi đè nội dung người dùng gõ.
- **Tăng timeout LLM backend từ `2.0s` lên `5–8s`:** Chưa áp dụng trong PR này vì Gemini trên production đang có lúc `TimeoutError`/`503`; tăng timeout LLM sẽ làm tăng độ trễ đuôi toàn API khi fallback xảy ra.

## Hệ quả

- **Tích cực:**
  - Người dùng nhập một câu tự nhiên (như ví dụ trong Issue `#254`) được hiểu đúng *"quán Việt"*, *"Quận 1"*, *"4 người"*, *"19:00"*, *"ngày mai"* và *"dưới 300.000 đ/người"*.
  - Không còn bị cắt sớm ở `6 s` và thông báo timeout rõ ràng, có nút **Thử lại**.
  - `RecommenderModal.tsx` gọn hơn rõ rệt, dễ bảo trì và giữ giới hạn dung lượng `< 20 KB`.
- **Giới hạn & việc tiếp theo:**
  - Trên production hiện tại, `db_latency_ms` vẫn có thể dao động quanh `4–6 s` nếu phần lớn quán thỏa `max_capacity` và toàn bộ `dishes` vẫn được tải về. Bước tối ưu tiếp theo là đẩy thêm lọc điều kiện mềm có fallback/cache ngắn hạn và tích hợp `pgvector` cho `semantic_query`.
  - Endpoint `POST /api/assistant/guides` vẫn cần build/mount `/app/rag-index` hoặc chuyển sang `pgvector` trong đợt xử lý riêng.
