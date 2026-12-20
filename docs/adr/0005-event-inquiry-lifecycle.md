# ADR 0005: Lưu vòng đời yêu cầu tiệc và dùng sức chứa F5

- Trạng thái: đề xuất triển khai PA4
- Bối cảnh: Customer trước đây chỉ lưu yêu cầu tiệc trong React state, trong khi dashboard Partner đọc `event_inquiries` từ database. Figma yêu cầu hai phía trao đổi, gửi đề xuất nhiều phiên bản, khách chấp nhận và đối tác xác nhận sau khi kiểm tra sức chứa.

## Quyết định

Giữ `event_inquiries` làm nguồn dữ liệu chung. Lưu đề xuất bất biến theo phiên bản trong `event_proposals` và các bước/thông điệp trong `event_activities`. Customer chỉ xem và thao tác yêu cầu của mình; partner chỉ thao tác nhà hàng thuộc scope server đã xác định. Khách chấp nhận phiên bản mới nhất còn hạn, sau đó partner xác nhận; không thể sửa đề xuất đã chấp nhận.

Khi xác nhận, transaction PostgreSQL khóa hàng nhà hàng giống F5, kiểm tra lịch, blocked slot và tổng chỗ đã giữ, rồi tạo reservation trạng thái Confirmed trong cùng transaction. Thay đổi lịch/sức chứa F7 cũng khóa cùng nhà hàng khi cập nhật. Reservation dùng chung giúp API availability, F5 và F7 tính cùng số chỗ. Các thao tác hủy/check-in/no-show F5 đối với reservation của tiệc bị chặn; thay đổi sau xác nhận cần liên hệ nhà hàng. PostgreSQL row lock là cơ chế đồng bộ chính; SQLite chỉ dùng cho phát triển/test, không chứng minh đồng thời production.

## Các phương án

- Giữ mock frontend: nhanh nhưng hai portal không chia sẻ dữ liệu và gây hiểu nhầm yêu cầu đã được gửi.
- Bảng giữ chỗ riêng cho F6: tách domain rõ hơn nhưng mọi phép tính F5/F7 phải cộng thêm nguồn giữ chỗ và đồng bộ mọi thao tác.
- Tạo reservation F5 khi chốt: tái sử dụng nguồn sức chứa; đánh đổi là cần chặn thao tác F5 chưa có chính sách đồng bộ với F6.

## Hệ quả và giới hạn

- Cần chạy migration `0005_f6_event_proposals.sql` trên PostgreSQL trước khi triển khai code. Với SQLite local đã tồn tại, `create_all` không tự thêm cột; sử dụng database test mới hoặc áp dụng migration phù hợp.
- Hiện sức chứa được kiểm tra ở cấp khung giờ của nhà hàng; tên phòng là thông tin đề xuất, chưa có inventory/sức chứa độc lập từng phòng. Không khẳng định phòng được giữ độc quyền.
- Chưa có thông báo server hoặc email F6, thanh toán cọc, hủy/sửa tiệc đã xác nhận, hoặc thu hồi token bearer phía server. Những phần này cần quyết định và thiết kế bổ sung.
- Cơ chế đăng nhập/cấp scope hiện tại vẫn là demo khi được bật; không coi ID nhà hàng do client chọn là cơ chế cấp quyền production.
