# Tài liệu DineVina

Thư mục này là nguồn duy nhất cho engineering docs, tức tài liệu cần sửa khi code đổi. Hồ sơ môn học và file media nằm trên Hugging Face. Không lưu cùng một file ở cả hai nơi.

## Course & media artifacts (Hugging Face)

| Nội dung | Vị trí |
| --- | --- |
| Bài nộp PA1–PA5 | [`docs/PAs/`](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/PAs) |
| Weekly report và minh chứng | [`docs/weekly-reports/`](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/weekly-reports) |
| Biên bản họp | [`docs/meeting-minutes/`](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/meeting-minutes) |
| Nhật ký sử dụng AI | [`docs/ai-usage/`](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/ai-usage) |
| Git commit log từng thành viên | [`docs/git-commit-log/`](https://huggingface.co/datasets/DineVina/DineVina-artifacts/tree/main/docs/git-commit-log) |

PDF, ZIP, DOCX, ảnh và video cũng để trên Hugging Face. Bản local của các thư mục trên được gitignore; upload bằng `bash scripts/upload-docs-hf.sh` (xem [README](../README.md#documentation-archive)).

## Engineering docs (GitHub)

Thêm file Markdown mới bằng `git add` bình thường, rồi bổ sung một dòng vào mục lục dưới đây. Spec Kit nằm riêng ở [`src/specs/`](../src/specs/README.md); tài liệu triển khai ở [`deployment/`](../deployment/README.md).

### Kiến trúc và quy ước chung

- [DineVina — C4 Architecture (PA5)](architecture.md)
- [Suspended Moderation State Invariants (F2 & F8)](moderation-suspended-state-invariants.md)
- [Luồng tích hợp PA4 sau đồng bộ `dev`](pa4-integrated-flows.md)
- [Hằng số dùng chung trong DineVina (#195)](shared-constants.md)
- [Giảm round trip truy vấn backend](backend-query-round-trips.md)

### Tính năng F1–F9

- [F1 — Xác thực tài khoản, hồ sơ người dùng & quyền sở hữu nhà hàng (#103)](f1-account-auth.md)
- [F1 account screens — frontend (#103)](f1-account-ui.md)
- [F1 Password Reset Token Concurrency and Single-Use Locking Invariants](f1-password-reset-concurrency.md)
- [F2 — Onboarding nhà hàng: Đối tác gửi hồ sơ & Admin duyệt](f2-venue-onboarding.md)
- [F4 — Quản lý menu đối tác & xem menu cập nhật](f4-menu-management.md)
- [F5 Reservation Concurrency, Row Locking, and Lifecycle Invariants](f5-reservation-concurrency-and-lifecycle.md)
- [F6 Event Cancellation Approval Separation-of-Duties Guard](f6-event-cancellation-approval-guard.md)
- [Hướng dẫn F6 — Đặt tiệc, báo giá đa phiên bản và giữ chỗ đa khung](f6-event-inquiry-guide.md)
- [F6: Đặt tiệc, báo giá đa phiên bản và giữ chỗ đa khung](f6-event-inquiry-test-cases.md)
- [F7 Availability Capacity Invariants & Partner Dashboard Pagination](f7-availability-and-dashboard-invariants.md)
- [F8 — Khuyến mãi & Kiểm duyệt nội dung nhà hàng](f8-promotions.md)
- [F9 — RAG và OCR thực đơn](f9-rag-ocr.md)
- [F9 — Gợi ý nhà hàng thông minh có giải thích & fallback (`UC-AI01`)](f9-recommendations.md)

### Giao diện và điều hướng

- [Trang Giới thiệu (`/gioi-thieu`)](about-page.md)
- [Tra cứu hỗ trợ quản trị](admin-support-ui.md)
- [Giao diện Trang quản trị theo Figma](admin-ui-v2.md)
- [Giao diện khách theo Figma "Customer v2"](customer-ui-v2.md)
- [Ghi chú sửa lỗi Frontend trên các cổng Web, Partner & Admin](frontend-bugfixes.md)
- [Giao diện Cổng đối tác theo Figma](partner-ui-v2.md)
- [Phạm vi nhà hàng trong cổng đối tác](partner-venue-scope.md)
- [Điều hướng thanh header giữa các cổng (Navigation Bar)](portal-navigation.md)
- [Ẩn công cụ kiểm tra phân quyền trên bản triển khai](rbac-debug-panel.md)

### Test cases

- [F1: Xác thực tài khoản, hồ sơ & phân quyền thật (#103)](test-cases/f1-account-auth.md)
- [F2: Onboarding nhà hàng (#104)](test-cases/f2-venue-onboarding.md)
- [F3 PERF-01 — Đo tải tìm kiếm nhà hàng trên PostgreSQL](test-cases/f3-perf-01.md)
- [F3: Search, Filter and Sort Restaurants (#82)](test-cases/f3-venue-discovery.md)
- [F4: Quản lý menu & xem menu cập nhật (#105)](test-cases/f4-menu-management.md)
- [F5: Table Reservation Requests (`UC-C09` và vòng đời đặt bàn)](test-cases/f5-table-reservation.md)
- [F7: Availability Settings & Partner Dashboard](test-cases/f7-availability-partner-dashboard.md)
- [F8: Khuyến mãi & Kiểm duyệt nội dung (#107)](test-cases/f8-promotions.md)
- [F9: Gợi ý nhà hàng thông minh, giải thích & fallback (#108 / #216 / UC-AI01)](test-cases/f9-recommendations.md)
- [PA5 §A — Kết quả kiểm thử, danh sách lỗi và tổng kết](test-cases/pa5-test-execution-and-defect-report.md)

### Architecture Decision Records

Các số ADR 0004, 0006 và 0008 đều có hai file; giữ nguyên tên để không gãy link. ADR mới dùng số tiếp theo chưa có.

| Số | Quyết định |
| --- | --- |
| 0001 | [External PostgreSQL for the EC2 API deployment](adr/0001-external-postgres-cd.md) |
| 0002 | [Versioned PostgreSQL migrations before API rollout](adr/0002-versioned-database-migrations.md) |
| 0003 | [Monorepo role-separated portals on GCP subdomains and cross-origin backend auth](adr/0003-monorepo-role-subdomains-and-cross-origin-auth.md) |
| 0004 | [Email for partner cancellations](adr/0004-cancellation-email.md) |
| 0004 | [Deterministic F9 Restaurant Recommender with Grounded LLM Enhancement and Rule-Based Fallback](adr/0004-f9-deterministic-recommender-with-llm-fallback.md) |
| 0005 | [Real F1 account authentication, DB-backed venue memberships, and removal of demo auth](adr/0005-f1-real-authentication-and-venue-memberships.md) |
| 0006 | [Verify email ownership for new accounts](adr/0006-f1-email-ownership-verification.md) |
| 0006 | [Vòng đời yêu cầu đặt tiệc F6 và sổ cái giữ chỗ đa khung `event_allocations`](adr/0006-f6-event-inquiries-and-slot-allocations.md) |
| 0007 | [Canonical bilingual discovery filter options](adr/0007-f3-bilingual-filter-taxonomy.md) |
| 0008 | [RAG cho nội dung frontend và OCR thực đơn](adr/0008-f9-rag-and-menu-ocr.md) |
| 0008 | [Bound startup seed backfill to venues missing revisions](adr/0008-startup-seed-backfill-batching.md) |
| 0009 | [Backend traffic switch on one host](adr/0009-backend-traffic-switch.md) |
| 0010 | [Availability scope and recovery](adr/0010-availability-scope-and-recovery.md) |
| 0011 | [Customer withdrawal of pending reservation requests](adr/0011-pending-reservation-withdrawal.md) |
| 0012 | [Notify both sides when a reservation request expires](adr/0012-reservation-expiry-notifications.md) |
| 0013 | [F9 giao diện một ô chat, parse intent ưu tiên và lộ trình hybrid dense vector](adr/0013-f9-single-chat-intent-hybrid-recommender.md) |
| 0014 | [F9 lịch sử hội thoại lưu cục bộ và cộng dồn ngữ cảnh có cấu trúc](adr/0014-f9-conversation-history.md) |
