# ADR 0014 — Lịch sử hội thoại F9 lưu cục bộ và cộng dồn ngữ cảnh có cấu trúc

- **Trạng thái:** Accepted
- **Ngày:** 2026-12-26
- **Liên quan:** [ADR 0013](0013-f9-single-chat-intent-hybrid-recommender.md), [ADR 0004](0004-f9-deterministic-recommender-with-llm-fallback.md), [docs/f9-recommendations.md](../f9-recommendations.md), Issue `#108`

## Bối cảnh

Sau khi F9 chuyển sang giao diện một ô chat (`natural_query`, ADR 0013), mỗi lần hỏi là một lượt độc lập: người dùng phải lặp lại khu vực, ẩm thực, số khách, giờ và ngân sách nếu muốn đổi một tiêu chí (ví dụ *"đổi sang Quận 3"* hay *"dưới 200k thôi"*). Trang cũng mất toàn bộ câu hỏi và gợi ý khi tải lại, và người dùng không có cách chủ động xóa lịch sử đã nhập.

Ràng buộc cần giữ:

1. **`PRIV-01`:** không lưu hồ sơ định danh hay lịch sử hội thoại vào database backend; consent vẫn bắt buộc trước khi gửi.
2. **Backend stateless:** F9 là dịch vụ gợi ý theo từng request, không có session hội thoại phía server; LLM không được nhận toàn bộ lịch sử chat (tránh chi phí, prompt injection và rò rỉ dữ liệu cũ).
3. **Không tự ý nới ràng buộc cứng:** kế thừa ngữ cảnh vẫn phải đi qua validate hiện có (`approved`, sức chứa, `mandatory_amenities`, ngày/giờ hợp lệ).

## Quyết định

1. **Lịch sử local-first trên `localStorage`:**
   - Lưu trạng thái `{ messages, activeContext }` theo khóa `dinevina.f9.chat.v1:guest` hoặc `dinevina.f9.chat.v1:user:<customerId>` để tách khách và từng tài khoản trên cùng thiết bị.
   - Giới hạn tối đa `20` message (`MAX_CHAT_MESSAGES`), cắt bớt message cũ khi vượt; trạng thái rỗng/xóa sẽ xóa hẳn khóa khỏi `localStorage`.
   - Message chỉ có hai role `user` và `assistant`; loading/typing, lỗi và nút **Thử lại**, kết quả gợi ý đều gắn trong message `assistant` (không thêm role `system`/`tool`).
   - Message `pending` còn sót sau reload được khôi phục thành trạng thái lỗi kèm **Thử lại**; dữ liệu lưu được validate khi đọc và bỏ qua lỗi quota/parse.
   - Không có migration PostgreSQL và không ghi lịch sử vào DB.

2. **Nút Xóa cuộc trò chuyện:**
   - Xóa toàn bộ message, `activeContext` và khóa `localStorage`; hủy `AbortController` của request đang chạy để phản hồi muộn không ghi lại dữ liệu.
   - Nút vẫn bật khi đang tải để người dùng luôn dừng và xóa được.

3. **Cộng dồn ngữ cảnh có cấu trúc qua `context` tùy chọn:**
   - Thêm `RecommendationIntentContextIn` (Pydantic) / `RecommendationIntentContext` (TypeScript) và field tùy chọn `context` trên `POST /api/recommendations`, nhận `parsed_intent` của lượt trước. Frontend chỉ gửi `parsed_intent` gần nhất, không gửi transcript.
   - Thứ tự merge trong `_parse_intent`: giá trị tường minh hoặc parse từ `natural_query` của lượt hiện tại → `context` → mặc định. Tiêu chí mới ghi đè tiêu chí cũ; tiêu chí không nhắc lại được kế thừa.
   - Ngân sách là một cặp tiêu chí: ngân sách mới (từ field hoặc câu hiện tại) thay thế toàn bộ cặp `[min, max]` cũ; không có ngân sách mới thì kế thừa nguyên cặp từ `context`.
   - `amenities` hợp nhất và khử trùng lặp giữa `context` và lượt hiện tại; `mandatory_amenities` của lượt hiện tại (nếu có) ghi đè context; `dish_keywords` của lượt hiện tại (nếu có) ghi đè context.
   - Ngày trong `context` đã qua bị bỏ qua và fallback về ngày hôm nay; giờ kế thừa trong `context` đã qua mốc hiện tại bị bỏ (`reserved_time = null`); ngày/giờ truyền tường minh trong lượt hiện tại vẫn được validate như cũ.
   - Mở rộng `STOPWORDS` để các từ nối hội thoại (*"đổi"*, *"sang"*, *"thôi"*, *"nữa"*, ...) không bị trích thành `dish_keywords`.

4. **Copy consent mới:** ghi rõ người dùng đồng ý để DineVina xử lý nội dung câu hỏi trong phiên hiện tại, lịch sử chỉ lưu trên thiết bị này và có thể xóa bất cứ lúc nào.

## Phương án đã cân nhắc

- **Lưu hội thoại trong PostgreSQL backend (session/conversation tables):** Bị loại vì vi phạm hướng `PRIV-01` không lưu hồ sơ định danh, cần migration, dọn dữ liệu và quản lý vòng đời phiên; trong khi giá trị của lịch sử chủ yếu là tiện dụng trong thiết bị người dùng.
- **Gửi toàn bộ lịch sử chat lên LLM để "tự hiểu" ngữ cảnh:** Bị loại vì token tăng tuyến tính, dễ nhiễu bởi câu cũ, khó kiểm soát grounding và làm lộ dữ liệu cũ vào prompt. Cộng dồn `parsed_intent` có cấu trúc rẻ, xác định và dễ kiểm thử hơn.
- **Lưu `localStorage` không giới hạn hoặc không có nút xóa:** Bị loại vì phình dung lượng, khó kiểm soát quyền riêng tư; giới hạn `20` message và nút xóa chủ động là mức tối thiểu đáp ứng `PRIV-01`.
- **Bỏ hẳn `activeContext` phía frontend, chỉ dựa vào message gần nhất:** Vẫn lưu `activeContext` tách riêng để nút xóa và khôi phục rõ ràng; nếu thiếu `activeContext` khi đọc thì tái tạo từ message assistant `done` cuối cùng.

## Hệ quả

- **Tích cực:**
  - Người dùng chat tiếp tự nhiên (*"đổi sang Quận 3"*, *"dưới 200k thôi"*) mà không phải nhập lại tiêu chí; pill `parsed_intent` vẫn phản ánh đúng ngữ cảnh cộng dồn.
  - F5/F3 handoff và timeout/retry hiện có tiếp tục hoạt động trên từng bubble assistant; tải lại trang khôi phục lịch sử và cho phép xóa ngay.
  - Không thêm bảng, migration hay state server; API tương thích ngược vì `context` là tùy chọn.
  - Có regression test backend cho merge/override/ngày giờ quá khứ và E2E cho restore, clear, abort và payload `context`.
- **Đánh đổi & giới hạn:**
  - Lịch sử không đồng bộ giữa các thiết bị và mất nếu người dùng xóa dữ liệu trình duyệt hoặc dùng chế độ ẩn danh; đây là chấp nhận có chủ đích theo hướng local-first.
  - Backend vẫn phụ thuộc frontend gửi đúng `context`; client khác không gửi `context` sẽ nhận hành vi một lượt như trước.
  - Nếu sau này cần đồng bộ lịch sử theo tài khoản, phải có ADR riêng kèm chính sách lưu trữ/xóa dữ liệu và không làm mất tính stateless của endpoint gợi ý.
