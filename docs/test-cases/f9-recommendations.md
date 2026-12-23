# Test Cases — F9: Gợi ý nhà hàng thông minh, giải thích & fallback (#108 / #216 / UC-AI01)

**Phạm vi:** `UC-AI01` (`FR-9.1`, `FR-9.2`, `FR-9.3`), xếp hạng xác định trên dữ liệu đã duyệt (F2/F4/F7), diễn giải bám dữ liệu thật (`1–2` câu), nới lỏng tiêu chí mềm (`AF-1`), fallback tìm kiếm F3 (`AF-2`), fallback rule-based khi LLM lỗi/timeout (`AF-3`), validate input (`AF-4`), kiểm soát consent (`AF-5`), và chuyển tiếp đặt bàn F5 (`#92`).

**Người thực hiện:** Trương Khánh Duy (`@tkduy2414-hue`) | **Reviewer:** Nguyễn Trung Kiên (`@ntkienclc`) | **Ngày thực thi:** 2026-12-23 | **Issue:** `#216`

---

## 1. Tóm tắt kết quả thực thi thực tế

- **Môi trường:** `dev` (base commit `91a6f89`), macOS, Python `3.11.14`, `pytest 9.1.1`, SQLite seed mới (`dinevina_f3.db`).
- **Lint backend (`ruff check backend`):** **PASS** (`All checks passed!`).
- **Kiểm thử tự động F9 (`pytest backend/tests/test_f9_recommendations.py -v`):** **PASS** (`14 passed in 2.55s`).
- **Tổng kết 12 Test Cases (`UC-AI01`):** **12/12 PASS** (0 FAIL, 0 Blocked).

---

## 2. Bảng chi tiết 12 ca kiểm thử & Kết quả thực tế

| Mã TC | Tên kịch bản | Input / Điều kiện | Các bước thực hiện | Output mong đợi (Thứ hạng, Lý do, Fallback) | Kết quả thực tế & Minh chứng | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| **TC-F9-01** | Gợi ý theo tiêu chí cấu trúc đầy đủ | `consent_granted=true`, `party_size=4`, ngày tương lai (không phải Thứ Hai), `19:00`, `Quận 1`, `Ẩm thực Việt`, `200k–450k`, `Gia đình`. | 1. Mở trợ lý F9 trên `apps/web`.<br>2. Chọn ngày/giờ/4 khách/Quận 1/Ẩm thực Việt/200K–400K/Gia đình.<br>3. Nhấn `Nhận gợi ý ngay`. | API trả `200`, xếp hạng top là `Nhà Hàng Việt Xưa Sài Gòn` (`v-hcmc-001`) kèm điểm `score`, badges `Đã duyệt`, `Quận 1`, `Còn ... chỗ lúc 19:00`, và `1–2` câu lý do đúng dữ liệu DB. | Đạt đúng thứ hạng, điểm và lý do bám dữ liệu DB (`test_f9_deterministic_ordering_and_natural_language_parsing` + ảnh E2E `F9_01_Ranked_Recommendations.png`). | **PASS** |
| **TC-F9-02** | Gợi ý từ một câu mô tả tự nhiên tiếng Việt | `consent_granted=true`, `natural_query="Tối 19:00 tìm quán có Phở bò Wagyu cho 4 người ở Quận 1 có phòng riêng"`. | 1. Nhập câu mô tả vào ô mô tả 1 câu.<br>2. Nhấn `Nhận gợi ý ngay`. | `parsed_intent` trích xuất đúng `party_size=4`, `reserved_time="19:00"`, `district="Quận 1"`, `amenities=["Phòng riêng"]`, `dish_keywords` chứa `phở`/`wagyu`; `#1` là `v-hcmc-001` có lý do nhắc món/tiện ích thật. | Trích xuất đúng toàn bộ ý định và không rò rỉ nguyên câu vào `district`/`cuisine` (`test_f9_deterministic_ordering_and_natural_language_parsing`, `test_f9_natural_query_does_not_leak_full_sentence_into_district_or_cuisine`). | **PASS** |
| **TC-F9-03** | Tính xác định (Deterministic Ordering) | Cùng một `RecommendationRequestIn` gửi 2 lần liên tiếp trên cùng snapshot DB. | Gọi `POST /api/recommendations` 2 lần với payload giống hệt nhau. | Thứ tự `venue.id` và `score` ở 2 lần trả về giống nhau 100%, tie-break ổn định theo `venue.id`. | Hai lần gọi liên tiếp trả về thứ tự và điểm khớp 100% (`test_f9_deterministic_ordering_and_natural_language_parsing`). | **PASS** |
| **TC-F9-04** | Loại trừ tuyệt đối nhà hàng chưa duyệt (`status != approved`) | DB có `v-unapproved-001..003`, `rest_13..15` và 1 quán `pending` rating `5.0` tại `Quận 1`. | Gọi `POST /api/recommendations` với `limit=20` cho `Quận 1`. | Không có bất kỳ quán `pending` / `returned` / `rejected` / `suspended` nào xuất hiện trong `items[]` hay `/api/recommendations/options`. | Loại trừ 100% quán chưa duyệt ở cả `/options` và kết quả gợi ý (`test_f9_options_only_include_approved_venues`, `test_f9_excludes_unapproved_and_dynamic_pending_venues`). | **PASS** |
| **TC-F9-05** | Kiểm tra đóng cửa & slot bị chặn theo dữ liệu F7 thực tế | `v-hcmc-001` đóng cửa Thứ Hai (`closed_days=[0]`) và có `blocked_slot` `14:00–16:00` ở `day_offset=3`. | 1. Gửi gợi ý vào ngày Thứ Hai tiếp theo lúc `19:00`.<br>2. Gửi gợi ý vào `day_offset=3` lúc `14:00`. | `v-hcmc-001` bị loại khỏi kết quả ở cả 2 truy vấn; chỉ các quán thực sự mở cửa và không bị chặn slot mới được trả về. | `v-hcmc-001` bị loại chính xác ở cả ngày đóng cửa Thứ Hai và slot bị chặn 14:00 (`test_f9_respects_f7_closed_days_blocked_slots_and_live_capacity`). | **PASS** |
| **TC-F9-06** | Kiểm tra sức chứa còn lại chia sẻ với F5 | `v-hcmc-001` tại `day_offset=1` lúc `18:00` có `default_slot_capacity=24`, đã giữ `10` chỗ → còn `14` chỗ. | 1. Gửi gợi ý `party_size=10` lúc `18:00`.<br>2. Gửi gợi ý `party_size=15` lúc `18:00`. | Với `10` khách: `v-hcmc-001` xuất hiện với `remaining_capacity=14`. Với `15` khách: `v-hcmc-001` bị loại hoàn toàn. | Tính chính xác sức chứa còn lại thực tế theo dữ liệu đặt bàn F5 (`test_f9_respects_live_capacity`). | **PASS** |
| **TC-F9-07** | Nới lỏng tiêu chí mềm có công bố rõ (`AF-1`) | Tổ hợp không tồn tại cùng lúc: `district="Quận 5"`, `cuisine="Nhật Bản"`, `party_size=4`. | Gửi `POST /api/recommendations` với tiêu chí trên. | Hệ thống giữ nguyên hard constraints (`approved`, chỗ trống F7), trả các quán thay thế gần nhất, `relaxed_constraints` liệt kê tiêu chí đã nới và UI hiển thị banner vàng giải thích rõ. | Trả về quán thay thế hợp lệ và công bố rõ các tiêu chí đã nới lỏng (`test_f9_soft_relaxation_and_zero_match_f3_fallback`). | **PASS** |
| **TC-F9-08** | Không có kết quả phù hợp → chuyển về F3 (`AF-2`) | `party_size=50` (vượt sức chứa slot F7 của các quán) hoặc giờ `03:00` đêm. | 1. Nhập `50` khách → `Nhận gợi ý ngay`.<br>2. Bấm `Chuyển sang tìm kiếm F3 với bộ lọc gần nhất`. | API trả `items=[]`, `fallback_used=true`, `fallback_reason="no_eligible_venues"`, `f3_fallback_filters` đúng tiêu chí; UI đóng modal và cuộn tới `#restaurants` với bộ lọc F3 đã điền. | API trả đúng payload fallback và UI chuyển sang F3 mượt mà (`test_f9_soft_relaxation_and_zero_match_f3_fallback` + ảnh E2E `F9_03_Zero_Match_Fallback.png`). | **PASS** |
| **TC-F9-09** | LLM API lỗi / timeout → fallback rule-based `< 500 ms` (`AF-3`) | `F9_LLM_ENABLED=true`, provider raise `TimeoutError` hoặc `URLError`. | Gửi `POST /api/recommendations` khi provider lỗi/timeout. | API vẫn trả `200` trong `< 500 ms`, `explanation_mode="rule_based_fallback"`, `fallback_used=true`, `fallback_reason="llm_provider_unavailable"`, UI không treo và vẫn có lý do theo luật. | Fallback sang rule-based dưới `500 ms`, log có cấu trúc không lộ secret và URL mặc định an toàn (`test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms`, `test_f9_empty_env_base_url_falls_back_to_default_gemini_url`, `test_f9_llm_fallback_logs_structured_fields_without_secrets`). | **PASS** |
| **TC-F9-10** | Chống bịa số liệu từ LLM (Grounding Guardrail) | Mock LLM trả chuỗi chứa số liệu không tồn tại (`"giảm 99% chỉ còn 12345đ"`). | Gửi `POST /api/recommendations` với mock LLM hallucinate. | Guardrail từ chối câu bịa đặt và fallback về template xác định (`fallback_reason="llm_ungrounded_output"`). | Chặn 100% câu bịa số liệu và chỉ chấp nhận số liệu khớp DB/ngày đặt (`test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms`, `test_f9_grounded_llm_explanation_allows_reserved_date_parts`). | **PASS** |
| **TC-F9-11** | Từ chối consent (`AF-5`) & dữ liệu đầu vào không hợp lệ (`AF-4`) | a) `consent_granted=false`; b) ngày quá khứ; c) `party_size=0`; d) `min_budget > max_budget`. | Thử bỏ tích consent trên UI và gọi API trực tiếp cho các input lỗi. | UI hiện thông báo ngay tại form và không gửi request; API trả `422` (`CONSENT_REQUIRED`, `PAST_DATE`, `INVALID_BUDGET_RANGE`). | Từ chối toàn bộ đầu vào thiếu consent hoặc ngoài biên với mã `422` (`test_f9_requires_explicit_consent`, `test_f9_rejects_past_date_past_time_and_invalid_party_size`). | **PASS** |
| **TC-F9-12** | Chuyển tiếp từ gợi ý sang đặt bàn F5 & kiểm thử offline 30 kịch bản | Bấm `Đặt bàn (19:00)` từ thẻ `#1` trên UI; chạy `f9_eval_dataset.json` (30 kịch bản). | 1. Trên thẻ kết quả `#1`, bấm `Đặt bàn`.<br>2. Chạy `test_f9_offline_evaluation_30_scenarios`. | Modal đặt bàn F5 mở đúng quán với ngày/giờ/số khách điền sẵn. Bộ 30 kịch bản đạt `0` quán không hợp lệ, `100%` factual grounding, `Precision@3 >= 0.85`, `p95 < 2.5 s`. | Handoff sang F5 điền sẵn đủ thông tin; 30/30 kịch bản offline đạt ngưỡng (`test_f9_offline_evaluation_30_scenarios` + ảnh E2E `F9_02_F5_Booking_Handoff.png`). | **PASS** |

---

## 3. Ảnh minh chứng E2E UI

- **Xếp hạng & lý do gợi ý (`TC-F9-01`):** [F9_01_Ranked_Recommendations.png](../../src/specs/011-f9-intelligent-assistance/evidence/F9_01_Ranked_Recommendations.png)
- **Chuyển tiếp đặt bàn F5 (`TC-F9-12` / `#92`):** [F9_02_F5_Booking_Handoff.png](../../src/specs/011-f9-intelligent-assistance/evidence/F9_02_F5_Booking_Handoff.png)
- **Fallback 0 kết quả về bộ lọc F3 (`TC-F9-08`):** [F9_03_Zero_Match_Fallback.png](../../src/specs/011-f9-intelligent-assistance/evidence/F9_03_Zero_Match_Fallback.png)

---

## 4. Nhật ký chạy `pytest` (`2026-12-23`)

```text
$ ruff check backend
All checks passed!

$ pytest backend/tests/test_f9_recommendations.py -v
collected 14 items
backend/tests/test_f9_recommendations.py::test_f9_options_only_include_approved_venues PASSED
backend/tests/test_f9_recommendations.py::test_f9_requires_explicit_consent PASSED
backend/tests/test_f9_recommendations.py::test_f9_rejects_past_date_past_time_and_invalid_party_size PASSED
backend/tests/test_f9_recommendations.py::test_f9_excludes_unapproved_and_dynamic_pending_venues PASSED
backend/tests/test_f9_recommendations.py::test_f9_respects_f7_closed_days_blocked_slots_and_live_capacity PASSED
backend/tests/test_f9_recommendations.py::test_f9_respects_live_capacity PASSED
backend/tests/test_f9_recommendations.py::test_f9_deterministic_ordering_and_natural_language_parsing PASSED
backend/tests/test_f9_recommendations.py::test_f9_natural_query_does_not_leak_full_sentence_into_district_or_cuisine PASSED
backend/tests/test_f9_recommendations.py::test_f9_llm_failure_timeout_and_ungrounded_fallback_under_500ms PASSED
backend/tests/test_f9_recommendations.py::test_f9_grounded_llm_explanation_allows_reserved_date_parts PASSED
backend/tests/test_f9_recommendations.py::test_f9_offline_evaluation_30_scenarios PASSED
backend/tests/test_f9_recommendations.py::test_f9_soft_relaxation_and_zero_match_f3_fallback PASSED
backend/tests/test_f9_recommendations.py::test_f9_empty_env_base_url_falls_back_to_default_gemini_url PASSED
backend/tests/test_f9_recommendations.py::test_f9_llm_fallback_logs_structured_fields_without_secrets PASSED
14 passed in 2.55s
```
