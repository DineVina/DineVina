# F9 — RAG và OCR thực đơn

Tài liệu này ghi nhận phạm vi triển khai đang chuẩn bị; chưa có API RAG, chỉ mục vector, dữ liệu frontend trên Hugging Face hay luồng OCR được triển khai. Các quyết định kiến trúc xem [ADR 0008](adr/0008-f9-rag-and-menu-ocr.md).

## RAG

- Nguồn đầu tiên là nội dung công khai của frontend khách hàng `apps/web`, gồm trang chủ, tìm kiếm, đặt bàn, đặt tiệc, ưu đãi, tài khoản và trang Giới thiệu (`/gioi-thieu`). Nội dung phải gắn với đường dẫn và phiên bản nguồn để truy vết; không đưa dữ liệu phiên, thông tin cá nhân không công khai, secret hoặc mã nguồn như thể là nội dung được xuất bản vào tập dữ liệu.
- Nội dung nhà hàng, menu, giá và khuyến mãi thay đổi theo dữ liệu backend. Không coi dữ liệu demo hay bản sao frontend là sự thật hiện tại; khi bổ sung các nguồn này, phải lấy từ nguồn được phép, kiểm tra trạng thái công khai và đối chiếu PostgreSQL trước khi trả lời.
- Giữ nguyên cấu trúc theo mục, món hoặc chính sách. Chia văn bản dài thành tối đa **350 token Gemini**, overlap **50 token** giữa các chunk liên tiếp trong cùng nguồn. Chunk ngắn giữ nguyên; không ghép nguồn khác nhau để đủ độ dài. Đếm token bằng tokenizer/API phù hợp với model cấu hình; số chữ hoặc byte không chứng minh giới hạn token.
- Tạo embedding bằng Gemini; lưu model, số chiều, phiên bản nguồn và cấu hình chia chunk cùng chỉ mục. Khi các thông số thay đổi phải tạo lại chỉ mục tương thích. Không lưu khóa trong repo hoặc dataset.
- Truy xuất mặc định **top 3** chunk đủ điều kiện. Lọc theo quyền và trạng thái nguồn trước khi công bố; bỏ kết quả cũ, không liên quan hoặc không còn công khai. Nếu không đủ bằng chứng, trả ít hơn ba kết quả hoặc từ chối trả lời, kèm nguồn hợp lệ khi có.
- Dataset Hugging Face riêng [DineVina/vector-DB](https://huggingface.co/datasets/DineVina/vector-DB) được dành để lưu artifact đã được kiểm tra và phiên bản hóa. Tại thời điểm kiểm tra ngày 2026-12-21, dataset công khai và chỉ có `.gitattributes`; chưa chứa dữ liệu hoặc chỉ mục. Chỉ mục LanceDB dự kiến chạy gần backend EC2 trên volume bền vững; bản trên Hub là artifact, không phải database phục vụ truy vấn trực tiếp.
- Khi triển khai cần kiểm thử truy xuất tiếng Việt, nguồn sai/cũ, nguồn không còn được duyệt, không đủ bằng chứng, rò rỉ dữ liệu và thay đổi model; đo chất lượng trên tập câu hỏi có đáp án trước khi chốt ngưỡng liên quan.

## OCR thực đơn

OCR hỗ trợ đối tác trích xuất thực đơn để rà soát, không tự tạo hoặc xuất bản món. Chỉ đối tác có quyền trên nhà hàng được tải ảnh lên; giới hạn định dạng, dung lượng và thời gian xử lý, cô lập tệp tải lên và xóa theo chính sách lưu giữ. Kết quả phải nêu trường độ tin cậy thấp; đối tác kiểm tra, chỉnh sửa và xác nhận qua luồng F4 hiện có. Chưa chọn và triển khai OCR provider hay chính sách lưu giữ cụ thể.

## Vận hành và trạng thái

Chưa chạy embedding, chưa xây chỉ mục và chưa có kết quả truy xuất thực tế. Trước khi đưa dữ liệu lên Hugging Face phải kiểm tra nội dung được phép chia sẻ và cấp token cá nhân có quyền ghi trong tổ chức; không gửi token qua chat. Việc chạy Gemini có thể phát sinh chi phí tùy cấu hình tài khoản. Không đưa dữ liệu OCR riêng tư lên dataset dùng chung.
