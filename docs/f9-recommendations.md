# F9 — Gợi ý nhà hàng thông minh có giải thích & fallback (`UC-AI01`)

Tài liệu mô tả kiến trúc, hợp đồng API, luật xếp hạng xác định, cơ chế fallback và cách kiểm thử nhóm chức năng **F9** (Issue `#108`, `#254`, Spec `src/specs/011-f9-intelligent-assistance/`, [ADR 0004](adr/0004-f9-deterministic-recommender-with-llm-fallback.md), [ADR 0013](adr/0013-f9-single-chat-intent-hybrid-recommender.md), [ADR 0014](adr/0014-f9-conversation-history.md)).

## 1. Phạm vi & Nguyên tắc thiết kế

- **Core PA5 (`UC-AI01`):** Gợi ý nhà hàng theo nhu cầu (có cấu trúc hoặc một câu mô tả tự nhiên), giải thích `1–2` câu bám sát dữ liệu đã duyệt, hỗ trợ fallback về rule-based / tìm kiếm F3 và chuyển tiếp sang đặt bàn F5.
- **Ngoài phạm vi bắt buộc:** RAG Q&A (`FR-9.4` / `UC-AI02`) và OCR thực đơn (`FR-9.5` / `UC-AI03`) giữ ở trạng thái candidate riêng.
- **Không lưu hồ sơ định danh (`PRIV-01`):** Yêu cầu checkbox đồng ý xử lý nhu cầu trong phiên (`consent_granted = true`); từ chối sẽ trả `422 CONSENT_REQUIRED` và vẫn dùng được F3 bình thường.

## 2. Ràng buộc cứng & Luật xếp hạng (`100` điểm)

### Ràng buộc cứng (không bao giờ tự ý nới)
1. `VenueModel.status == "approved"` (chưa duyệt/tạm ngưng không bao giờ xuất hiện).
2. `VenueModel.max_capacity >= party_size` và nhà hàng mở cửa + còn slot `"available"` (không bị F7 block, `remaining_capacity >= party_size`) qua `calculate_public_availability()`.
3. Toàn bộ `mandatory_amenities` (nếu người dùng đánh dấu bắt buộc) phải khớp tiện ích của quán.

### Trọng số chấm điểm xác định
- **Khu vực (`25` điểm):** khớp chuẩn hóa VN/EN (`Quận 1` / `District 1`, ...).
- **Ẩm thực (`25` điểm):** khớp chuẩn hóa VN/EN (`Ẩm thực Việt`, `Nhật Bản`, `Lẩu & Nướng`, `Hải sản`, `Ẩm thực Chay`, ...).
- **Ngân sách (`20` điểm):** giao thoa khoảng `[min_budget_vnd, max_budget_vnd]` của quán (`20` điểm nếu khớp, `10` điểm nếu tiệm cận).
- **Dịp, tiện ích & món ăn F4 (`20` điểm):** khớp dịp (`Gia đình`, `Sinh nhật`, `Hẹn hò`, `Tiếp khách`, `Đặt tiệc`), tiện ích (`Phòng riêng`, `Chỗ đậu ô tô`, ...) và món ăn khả dụng (`DishModel.deleted_at IS NULL AND is_available = true`).
- **Chất lượng & ưu đãi khung giờ (`10` điểm):** `rating` đã duyệt (`<= 8` điểm) + `discount_percent > 0` (`+2` điểm).
- **Tie-breaker ổn định:** `(-total_score, -len(matched_attributes), -rating, -review_count, venue_id)`.
- **Trích xuất `natural_query`:** Ánh xạ khu vực (`district`) và ẩm thực (`cuisine`) theo alias chuẩn hóa (gồm cả cách gọi hội thoại như `"quán Việt"`, `"đồ Việt"`, `"quán Nhật"`, `"quán chay"`, ...), tách ngày tương đối (`"ngày mai"`, `"cuối tuần"`), giờ, số khách và ngân sách tiếng Việt đầy đủ (`300k`, `300.000 đ/người`, `200.000 - 400.000đ`, `350,000 vnđ`, `500.000 đồng`); không gán nguyên câu mô tả chưa khớp vào `parsed_intent` hay `f3_fallback_filters` (tránh phạt điểm ẩm thực và báo nới lỏng sai).

## 3. Cơ chế Fallback & LLM tùy chọn

1. **Nới lỏng tiêu chí mềm (`AF-1`):** Nếu `0` quán khớp đồng thời mọi tiêu chí mềm, hệ thống nới dần theo thứ tự (`từ khóa món/mô tả` → `dịp & tiện ích` → `ngân sách` → `ẩm thực` → `khu vực`) trong khi giữ nguyên ràng buộc cứng và liệt kê rõ trong `relaxed_constraints[]`.
2. **Không có kết quả (`AF-2`):** Trả `items = []`, `fallback_used = true`, `fallback_reason = "no_eligible_venues"`, gợi ý khung giờ lân cận (`suggested_times`) và `f3_fallback_filters` để chuyển sang F3 (`UC-C04`).
3. **LLM tùy chọn & Rule-based Fallback (`AF-3`):**
   - Cấu hình qua `.env`: `F9_LLM_ENABLED`, `F9_LLM_PROVIDER` (`gemini` hoặc `openai`), `F9_LLM_MODEL`, `F9_LLM_API_KEY`, `F9_LLM_TIMEOUT_SECONDS` (mặc định và giới hạn tối đa `2.0s`, gửi Gemini key qua header `x-goog-api-key`, biến rỗng `""` tự fallback về giá trị mặc định). Không commit key thật.
   - Kết quả từ LLM bắt buộc qua kiểm tra grounding số liệu (`_is_grounded_explanation`); tập số được phép gồm số liệu nhà hàng/slot đã duyệt cùng các tham số yêu cầu (`party_size`, `reserved_date`, khung giờ/slot). Nếu thiếu key, lỗi mạng, timeout hoặc LLM bịa số liệu, backend tự động fallback `< 500 ms` sang template xác định (`explanation_mode = "rule_based_fallback"`).
   - Logging quan sát qua `logging.getLogger(__name__)`: ghi `provider`, `model`, `error_type`, `http_status` (nếu là `urllib.error.HTTPError`), `db_latency_ms` và `llm_latency_ms` khi fallback/thành công để kiểm tra nhanh trên `docker compose logs`; không ghi API key, prompt thô hay `natural_query` (`PRIV-01`).

## 4. API Endpoints & Giao diện (`apps/web`)

- `GET /api/recommendations/options` — Trả danh sách khu vực, ẩm thực, tiện ích, dịp và biên ngân sách/sức chứa từ các quán đã duyệt.
- `POST /api/recommendations` — Nhận `RecommendationRequestIn`, trả `RecommendationResponseOut` kèm `items[]` (thứ hạng, điểm, `score_breakdown`, `explanation`, `factual_badges`, `availability_snapshot`, `recommended_slot`) và `f3_fallback_filters`.
- **Hội thoại nhiều lượt (local-first, `PRIV-01`):** Backend vẫn stateless, không lưu hội thoại vào DB. `RecommendationRequestIn` nhận thêm field tùy chọn `context` (`RecommendationIntentContextIn`) là `parsed_intent` có cấu trúc của lượt trước. Backend merge theo thứ tự ưu tiên: giá trị tường minh / parse từ `natural_query` của lượt hiện tại → `context` → mặc định; tiêu chí mới ghi đè tiêu chí cũ, tiêu chí không nhắc lại được kế thừa. Cặp ngân sách mới thay thế toàn bộ cặp cũ; `amenities` hợp nhất không trùng; `mandatory_amenities` và `dish_keywords` của lượt mới (nếu có) ghi đè context. Ngày trong `context` đã qua bị bỏ và fallback về hôm nay; giờ kế thừa đã qua trong ngày bị bỏ (`reserved_time = null`), còn ngày/giờ tường minh của lượt hiện tại vẫn được validate như cũ. Frontend chỉ gửi `context` (không nhồi toàn bộ lịch sử chat vào payload/LLM).
- Frontend `apps/web/src/RecommenderModal.tsx` (tách nhỏ `RecommenderMessage.tsx`, `useRecommenderConversation.ts`, `recommenderChatStorage.ts`, `recommenderChatTypes.ts`) mở từ nút `✦ Trợ lý AI` / `.ai-fab` / thẻ CTA theo giao diện **chat nhiều lượt**: bong bóng `user` / `assistant` (chỉ hai role), timestamp, trạng thái đang gửi (typing/loading) và lỗi/tải lại gắn trong bubble assistant, kết quả gợi ý nhúng ngay dưới câu trả lời. Lịch sử tối đa `20` message được lưu `localStorage` theo khóa `dinevina.f9.chat.v1:guest` hoặc `dinevina.f9.chat.v1:user:<customerId>`; nút **Xóa cuộc trò chuyện** xóa message, `activeContext`, khóa lưu và hủy request đang chạy. Message `pending` còn sót sau khi tải lại trang được chuyển thành lỗi có nút **Thử lại**. Không gửi ngày/giờ/số khách mặc định để tránh ghi đè ý định người dùng (vd: *"ngày mai"*). Giao diện hiển thị các pill tóm tắt `parsed_intent`, timeout client `20 s` (`RecommendationTimeoutError`) kèm nút **Thử lại**, bấm **Đặt bàn (`recommended_slot`)** để mở `BookingFlow` F5 đã điền sẵn ngày/giờ/số khách. Khi chuyển sang tìm kiếm F3 (`applyF3Fallback`), giao diện giữ nguyên ngày (`reserved_date`), giờ (`reserved_time`) và số khách đã chọn cùng bộ lọc gần nhất.
- **Đồng ý xử lý trong phiên:** checkbox vẫn bắt buộc trước khi gửi; copy mới ghi rõ người dùng đồng ý xử lý trong phiên và lịch sử chỉ lưu trên thiết bị này, có thể xóa bất cứ lúc nào.
- Có thể sử dụng thanh cuộn trong hộp trợ lý (thread chat tự cuộn) mà không đóng hộp hoặc mất dữ liệu đã nhập; bấm vùng nền bên ngoài, nút đóng hoặc Escape để đóng hộp.

## 5. Bộ dữ liệu đánh giá & Lệnh kiểm tra

- Bộ dữ liệu đánh giá offline 30 kịch bản: `backend/app/fixtures/f9_eval_dataset.json` (kiểm chứng `0` quán chưa duyệt, `100%` factual grounding, `Precision@3 >= 0.85`, `p95 < 2.5s`, fallback `< 500ms`).
- E2E `tests-e2e/f9-recommendations.spec.ts`: kiểm tra giao diện một ô chat kèm các pill `parsed_intent` cho câu Issue `#254` (`"quán Việt"`, `"Quận 1"`, `"4 người"`, `"19:00"`, `"ngày mai"`, `"300.000 đ/người"`), thông báo timeout `20 s` cùng nút **Thử lại**, chặn gửi câu rỗng mà không gọi API, và hiển thị danh sách theo luật với nhãn dự phòng khi API trả `explanation_mode = "rule_based_fallback"`.
- E2E `tests-e2e/f9-chat-conversation.spec.ts`: kiểm tra khôi phục lịch sử sau reload và nút **Xóa cuộc trò chuyện** xóa message/`activeContext`/`localStorage`; hội thoại follow-up (`"Đổi sang Quận 3"`, `"Dưới 200k thôi"`) gửi `context` có cấu trúc thay vì toàn bộ lịch sử và kế thừa/ghi đè tiêu chí đúng; xóa khi request đang chạy hủy request và không để lại lỗi.
- Test cases PA5: [docs/test-cases/f9-recommendations.md](test-cases/f9-recommendations.md).

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
PYTHONPATH=backend .venv/bin/pytest backend/tests/test_f9_recommendations.py -v
./scripts/frontend.sh check:files
./scripts/frontend.sh typecheck
./scripts/frontend.sh build
./scripts/frontend.sh test:e2e
```


## BUG-F9-01 - thời gian phản hồi trên catalog lớn

Khi catalog có nhiều nhà hàng chưa được cấu hình lịch, đường đọc F9 từng
tạo và commit cấu hình F7 cùng bảy ngày hoạt động cho từng nhà hàng.
Lượt chạy đầu phải đợi các truy vấn và thao tác ghi đó trước khi chờ
provider. Mặc định provider cũ chờ tới 5 giây cho một thao tác socket.

F9 dùng trực tiếp cùng sức chứa và giờ mặc định của F7 cho nhà hàng chưa
có cấu hình. F7 vẫn lưu cấu hình theo luồng quản lý hiện có. F9 xử lý
hết hạn trước khi tải catalog để commit của bước đó không làm hết hạn
các đối tượng ORM vừa tải. Dịch vụ giới hạn thời gian chờ tổng cho cuộc
gọi provider ở 2 giây. Tối đa bốn cuộc gọi dùng pool; khi pool bận, API
trả lời theo luật ngay. Các cấu hình thời gian chờ dương nhỏ hơn 2 giây
vẫn được áp dụng.

Kiểm tra ngày 23/12/2026 trên PostgreSQL 17, hai bản sao của cùng catalog
1.992 nhà hàng mẫu, 2 cấu hình F7 đã lưu. Gọi `POST /api/recommendations`
qua FastAPI TestClient với 4 người, 19:00, Quận 1, ẩm thực Việt,
200.000–450.000đ. Provider giả lập trên loopback nhận kết nối nhưng
không phản hồi trong 12 giây. Cả hai bản cấu hình provider 5 giây để
kiểm tra giới hạn ứng dụng.

| Chỉ số | dev c9c9e4f, lượt đầu | Nhánh sửa, 3 lượt |
| --- | ---: | ---: |
| Thời gian trả HTTP 200 | 26,600 s | 2,541 / 2,420 / 2,416 s |
| Thời gian đọc catalog và lịch | 21.502,61 ms | 331,74–359,09 ms |
| Thời gian chờ provider | 5.010,06 ms | 2.000,25–2.001,00 ms |
| Số câu SQL mỗi lượt | 25.891 | 12 |
| Số cấu hình F7 trước và sau | 2 → 1.992 | 2 → 2 |

Cả bốn lượt đều trả sáu gợi ý và `rule_based_fallback`.
Dùng seeder `scripts/benchmarks/seed_f3_perf01.py` với `VENUE_COUNT=1992`
trong môi trường thử, rồi tạo hai bản sao PostgreSQL trước khi gọi API.
Đo phản hồi, đếm lệnh SQL bằng SQLAlchemy `before_cursor_execute` và
đếm hàng trong `venue_availability_settings` trước/sau. Bộ kiểm thử
`backend/tests/test_f9_recommendations.py` kiểm tra giá trị mặc định,
không ghi hàng cấu hình trong luồng đề xuất và timeout khi transport
bị treo.

Đạt ngưỡng dưới 5 giây trên nhánh sửa với fixture này. Kiểm tra lại sau
khi bản sửa được triển khai, ghi thời gian đầu-cuối và phân cách kết quả
live với phép đo local. Số đo 9,874 giây trên web trước sửa trả HTTP 200
kèm `llm_provider_unavailable`. Chưa có breakdown từ log của chính
request live đó.
