# ADR 0008: RAG cho nội dung frontend và OCR thực đơn

**Trạng thái:** Một phần đã triển khai (RAG hướng dẫn frontend); OCR còn đề xuất. **Ngày:** 2026-12-21.

## Bối cảnh

F9 cần bổ sung hỏi đáp có nguồn (`UC-AI02`) và hỗ trợ nhập thực đơn từ ảnh (`UC-AI03`). Đặc tả trước đây chỉ xác định các điều kiện: nguồn công khai/được duyệt, từ chối khi thiếu bằng chứng, cô lập ảnh và người dùng F4 duyệt kết quả OCR. Bộ gợi ý xác định trong [ADR 0004](0004-f9-deterministic-recommender-with-llm-fallback.md) vẫn hoạt động độc lập.

Frontend khách hàng có nội dung công khai, bao gồm trang Giới thiệu. Dữ liệu quán và thực đơn được cập nhật qua backend và không thể coi các bản sao tĩnh là trạng thái hiện tại. Backend chạy trên EC2; PostgreSQL hiện ở GCP qua tunnel. Theo tài liệu vận hành, máy GCP có tài nguyên hạn chế.

## Quyết định đề xuất

1. Bắt đầu với nội dung frontend công khai, giữ URL, phiên bản và ranh giới nguồn để trích dẫn. Không lập chỉ mục dữ liệu riêng tư hoặc nội dung chưa được phép chia sẻ. Dữ liệu nhà hàng/menu/policy phải được kiểm tra lại theo PostgreSQL và chỉ hiển thị nguồn hợp lệ, đã duyệt.
2. Dùng Gemini để tạo embedding; lưu danh tính model và số chiều. Chia theo cấu trúc, tối đa 350 token và overlap 50 token trong cùng nguồn; mặc định truy xuất top 3, cho phép ít hơn hoặc từ chối khi không đủ chứng cứ. Phải đo token theo model, kiểm thử chất lượng và gắn phiên bản cho mọi artifact.
3. Ưu tiên LanceDB Embedded trên volume bền vững cạnh backend EC2; dataset [DineVina/vector-DB](https://huggingface.co/datasets/DineVina/vector-DB) trên Hugging Face là nơi dự kiến phát hành artifact đã duyệt, không phải cơ sở dữ liệu phục vụ truy vấn trực tiếp. Đồng bộ, xây lại chỉ mục, sao lưu, đồng thời truy cập và rollback phải được thiết kế và kiểm thử trước khi vận hành. Không tạo tài nguyên tính phí chỉ từ quyết định này.
4. OCR chỉ tạo dữ liệu để đối tác có quyền duyệt và lưu qua F4. Cần giới hạn, cô lập và xóa tệp, đánh dấu độ tin cậy thấp và ngăn xuất bản tự động. Provider và thời hạn lưu được quyết định trong thiết kế chi tiết.

## Phương án chính

- **FAISS:** thư viện tìm láng giềng vector; cần thêm giải pháp quản lý metadata, nguồn và vòng đời chỉ mục. LanceDB cung cấp lưu trữ và lọc phù hợp với nhu cầu này, nhưng vẫn không thay thế kiểm tra quyền/trạng thái ở PostgreSQL.
- **Đặt chỉ mục tại GCP:** gần PostgreSQL nhưng xa backend EC2 và cạnh tranh tài nguyên với database. Cần đánh giá lại nếu backend chuyển sang GCP hoặc có thêm tài nguyên.
- **Chỉ tìm kiếm PostgreSQL:** ít thành phần hơn, có thể phù hợp khi corpus nhỏ; chưa đáp ứng trực tiếp lựa chọn embedding Gemini và LanceDB hiện tại.

## Hệ quả

Cần quản lý vòng đời chỉ mục và đánh giá chất lượng truy xuất; cập nhật frontend phải đồng bộ artifact. Khi model hoặc số chiều thay đổi cần tạo lại embedding; API Gemini có thể có chi phí. Dữ liệu từ trang và OCR là nội dung không đáng tin cậy, không được biến thành chỉ dẫn cho model hoặc công cụ. Nguồn và câu trả lời phải được kiểm tra để tránh lộ thông tin và trả lời thiếu căn cứ.

Bản đầu có 9 hướng dẫn, endpoint trả trích dẫn và bảng LanceDB; dữ liệu đã được gửi dưới dạng PR trên Hugging Face, chưa có trên nhánh chính. Chưa triển khai OCR; việc đánh giá đầy đủ và triển khai chỉ mục vẫn cần hoàn tất. Xem [hướng dẫn F9 RAG/OCR](../f9-rag-ocr.md).
