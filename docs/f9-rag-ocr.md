# F9 — RAG và OCR thực đơn

Tài liệu mô tả bản đầu của tra cứu hướng dẫn frontend có nguồn; OCR thực đơn chưa được triển khai. Các quyết định kiến trúc xem [ADR 0008](adr/0008-f9-rag-and-menu-ocr.md).

## RAG

- Nguồn đầu tiên là nội dung công khai của frontend khách hàng `apps/web`, gồm trang chủ, tìm kiếm, đặt bàn, đặt tiệc, ưu đãi, tài khoản và trang Giới thiệu (`/gioi-thieu`). Nội dung phải gắn với đường dẫn và phiên bản nguồn để truy vết; không đưa dữ liệu phiên, thông tin cá nhân không công khai, secret hoặc mã nguồn như thể là nội dung được xuất bản vào tập dữ liệu.
- Nội dung nhà hàng, menu, giá và khuyến mãi thay đổi theo dữ liệu backend. Không coi dữ liệu demo hay bản sao frontend là sự thật hiện tại; khi bổ sung các nguồn này, phải lấy từ nguồn được phép, kiểm tra trạng thái công khai và đối chiếu PostgreSQL trước khi trả lời.
- Giữ nguyên cấu trúc theo mục, món hoặc chính sách. Chia văn bản dài thành tối đa **350 token Gemini**, overlap **50 token** giữa các chunk liên tiếp trong cùng nguồn. Chunk ngắn giữ nguyên; không ghép nguồn khác nhau để đủ độ dài. Đếm token bằng tokenizer/API phù hợp với model cấu hình; số chữ hoặc byte không chứng minh giới hạn token.
- Tạo embedding bằng Gemini; lưu model, số chiều, phiên bản nguồn và cấu hình chia chunk cùng chỉ mục. Khi các thông số thay đổi phải tạo lại chỉ mục tương thích. Không lưu khóa trong repo hoặc dataset.
- Truy xuất mặc định **top 3** chunk đủ điều kiện. Lọc theo quyền và trạng thái nguồn trước khi công bố; bỏ kết quả cũ, không liên quan hoặc không còn công khai. Nếu không đủ bằng chứng, trả ít hơn ba kết quả hoặc từ chối trả lời, kèm nguồn hợp lệ khi có.
- Dataset Hugging Face riêng [DineVina/vector-DB](https://huggingface.co/datasets/DineVina/vector-DB) được dành để lưu artifact đã được kiểm tra và phiên bản hóa. Chín tài liệu và embedding được gửi trong [pull request dataset #1](https://huggingface.co/datasets/DineVina/vector-DB/discussions/1); nhánh chính chỉ nhận dữ liệu sau khi PR được merge. Chỉ mục LanceDB dự kiến chạy gần backend EC2 trên volume bền vững; bản trên Hub là artifact, không phải database phục vụ truy vấn trực tiếp.
- Khi triển khai cần kiểm thử truy xuất tiếng Việt, nguồn sai/cũ, nguồn không còn được duyệt, không đủ bằng chứng, rò rỉ dữ liệu và thay đổi model; đo chất lượng trên tập câu hỏi có đáp án trước khi chốt ngưỡng liên quan.

## OCR thực đơn

OCR hỗ trợ đối tác trích xuất thực đơn để rà soát, không tự tạo hoặc xuất bản món. Chỉ đối tác có quyền trên nhà hàng được tải ảnh lên; giới hạn định dạng, dung lượng và thời gian xử lý, cô lập tệp tải lên và xóa theo chính sách lưu giữ. Kết quả phải nêu trường độ tin cậy thấp; đối tác kiểm tra, chỉnh sửa và xác nhận qua luồng F4 hiện có. Chưa chọn và triển khai OCR provider hay chính sách lưu giữ cụ thể.

## Vận hành và trạng thái

Đã tạo 9 embedding Gemini và bảng LanceDB từ 9 hướng dẫn ngắn trong `raw/` của dataset Hugging Face. Mỗi hướng dẫn là một chunk; dài nhất 119 token theo Gemini. Bộ dựng hiện từ chối nguồn trên 350 token, chưa tự cắt nguồn dài và tạo overlap 50 token. Ngưỡng khoảng cách cosine 0,35 chỉ mới được kiểm tra với một số câu hỏi mẫu và cần đánh giá rộng hơn. Trước khi đưa dữ liệu lên Hugging Face phải kiểm tra nội dung được phép chia sẻ và cấp token cá nhân có quyền ghi trong tổ chức; không gửi token qua chat. Việc chạy Gemini có thể phát sinh chi phí tùy cấu hình tài khoản. Không đưa dữ liệu OCR riêng tư lên dataset dùng chung.


## Chạy và cập nhật chỉ mục

API `POST /api/assistant/guides` nhận `{"question": "..."}`, trả đoạn trích nguyên văn và tối đa ba nguồn, hoặc câu từ chối khi không đủ kết quả. Nếu index hay Gemini không khả dụng, API trả 503. Giao diện tra cứu nằm trong cửa sổ gợi ý. Dữ liệu quán và giá thay đổi không nằm trong chỉ mục này.

1. Cài dependency từ `requirements.txt`; cấu hình `GEMINI_API_KEY` hoặc `F9_LLM_API_KEY` qua môi trường riêng, không ghi khóa vào lệnh hay log.
2. Tải thư mục `embedded/` của dataset về `./data/rag-index/embedded` sau khi PR dataset đã được duyệt; trước đó có thể tải từ revision PR `refs/pr/1`. Không tải dữ liệu chưa được review vào môi trường phục vụ.
3. Với Compose, mặc định mount thư mục này ở `/app/rag-index` chỉ đọc; `F9_RAG_INDEX_DIR_HOST` thay đổi vị trí host. Chạy local với `F9_RAG_INDEX_DIR` trỏ tới thư mục chứa `manifest.json` và `lancedb/`.
4. Để tạo lại, tải các file `raw/` từ revision dataset đã duyệt, rồi chạy `python scripts/build-rag-index.py <thu-muc-trong> --source-dir <thu-muc-raw>` với Gemini key đã được inject. Tài liệu thô không nằm trong GitHub. Script kiểm tra token bằng Gemini, tạo `embeddings.jsonl`, `manifest.json`, và bảng LanceDB. Nếu tài liệu trên 350 token, tách theo mục và xem xét overlap trước khi thử lại.
5. Rà soát nguồn công khai, cập nhật raw và embedding cùng phiên bản, kiểm tra truy xuất và không công khai dữ liệu cá nhân. Chỉ mục đã công bố phải được thay thế và triển khai có kiểm soát.

## Chỉ mục nhà hàng (đang tạo)

Snapshot PostgreSQL chỉ đọc ngày 2026-12-21 có 41.536 quán ở trạng thái `approved`: 41.513 bản nhập Foody 2022, 20 fixture dự án và 3 bản nhập Supabase; tất cả đều mang cờ dữ liệu mẫu. Nhóm đã xác nhận quyền công khai tập Foody. Dữ liệu này là ảnh chụp và không chứng minh quán, giá hay chỗ còn đúng hiện tại.

Đã gửi riêng 20 quán fixture và vector vào `venues/demo/` trong PR dataset; đây chưa phải tập đầy đủ. Bộ dựng `scripts/build-venue-catalog.py` kiểm tra trạng thái, đếm tối đa 350 token cho từng quán, tạo vector Gemini theo lô và lưu checkpoint. Mặc định nghỉ 60 giây giữa các lô tối đa 50 quán để dành một phần quota free tier cho ứng dụng; tốc độ thực tế phụ thuộc giới hạn và lỗi từ Gemini. Nguồn JSONL và chỉ mục được giữ dưới `data/` bị Git bỏ qua, không đưa dữ liệu quán lên GitHub.

Chỉ mục nhà hàng riêng chưa được nối vào endpoint trợ lý. Trước khi sử dụng phải đối chiếu PostgreSQL về trạng thái duyệt và dữ liệu hiện tại, kiểm tra sức chứa F7, xử lý dữ liệu bị thu hồi/sửa và đánh giá chất lượng tìm kiếm. Không lấy giá, khuyến mãi hoặc sức chứa từ snapshot vector. Chỉ công bố artifact đầy đủ sau khi số vector, ID và manifest khớp snapshot; nhánh chính của dataset vẫn cần người duyệt PR.

Lượt chạy chậm cục bộ dùng user service `dinevina-venue-catalog`, checkpoint và log nằm trong `data/venue-index-job/` (được Git bỏ qua). Kiểm tra bằng `systemctl --user status dinevina-venue-catalog` và `tail -n 20 data/venue-index-job/job.log`. Dịch vụ tạm không tự khởi động lại sau khi máy hoặc phiên user dừng. Trước khi upload, runner kiểm tra lại snapshot đã duyệt; nếu nguồn thay đổi, API lỗi, quota hết hoặc dữ liệu vượt giới hạn, job dừng và không upload bộ đầy đủ. Giữ log và checkpoint để điều tra và chạy tiếp; không đưa snapshot vào GitHub.
