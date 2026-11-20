# Báo cáo Kiến trúc SaaS & Thương mại hóa (Prompt 09)

## 1. Danh mục gói dịch vụ cấu hình từ máy chủ (`server/services/saasBillingService.ts`)

Toàn bộ gói học và hạn mức đều do máy chủ định nghĩa và phân phối qua `GET /api/plans` (không hard-code quyền nâng cấp phía trình duyệt):

| Mã gói | Tên gói | Giá tham chiếu (VNĐ/tháng) | Hạn mức AI / ngày | Số lớp học tối đa | Quyền đặc trưng |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `free` | Tự học Miễn phí | `0 đ` | `20 lượt` | Tham gia lớp | Từ điển HSK 1–6, SRS, viết nét `米字格`, Shadowing, luyện tập cơ bản |
| `student_pro` | Học viên Pro | `99.000 đ` | `120 lượt` | Tham gia lớp | Hạn mức AI mở rộng, chữa viết, phân tích điểm yếu chuyên sâu, đồng bộ đa thiết bị |
| `teacher` | Giáo viên | `249.000 đ` | `250 lượt` | `10 lớp` (tối đa 60 HV/lớp) | Studio soạn giảng, giao bài, AI chấm nháp có duyệt điểm, báo cáo lớp |
| `center` | Trung tâm / Trường học | `990.000 đ` | `1.000 lượt` | `100 lớp` | Multi-tenant theo tổ chức (`Organization → Teachers → Classes`), quản trị & audit log |

> **Cam kết trung thực**: Trên trang `/bang-gia`, hệ thống hiển thị rõ thông báo rằng cổng thanh toán trực tuyến đang ở trạng thái chờ cấu hình môi trường thực tế (`PAYMENT_WEBHOOK_SECRET` & tài khoản đối tác thanh toán). **Không có nút thanh toán giả hay trạng thái nâng cấp giả lập trên giao diện.**

---

## 2. Máy trạng thái Gói đăng ký & Bảo mật Webhook (`server/routes/saasRoutes.ts`)

1. **Vòng đời đăng ký chuẩn hóa (`SubscriptionLifecycleState`)**:
   `trial` → `active` → `past_due` → `canceled` → `expired` (hỗ trợ gia hạn `past_due`/`canceled` → `active` khi thanh toán thành công, chặn chuyển trạng thái bất hợp lệ).
2. **Xác thực Webhook Thanh toán (`POST /api/payments/webhook`)**:
   - Yêu cầu chữ ký `HMAC-SHA256` bằng `PAYMENT_WEBHOOK_SECRET` so sánh an toàn theo thời gian hằng (`crypto.timingSafeEqual`).
   - **Chống tấn công phát lại (Replay Protection)**: Từ chối sự kiện có `timestamp` lệch quá cửa sổ cho phép (5 phút).
   - **Đảm bảo Idempotency**: Lưu `eventId` đã xử lý; nếu cổng thanh toán gửi lặp cùng một `eventId`, máy chủ trả về phản hồi an toàn mà không kích hoạt lặp hay ghi trùng giao dịch.
3. **Cô lập đa tổ chức (Multi-Tenant Isolation)**:
   - Hàm `assertTenantIsolation()` kiểm tra ranh giới `organizationId` ở tầng máy chủ, ngăn người dùng/giáo viên tổ chức A truy cập dữ liệu của tổ chức B.
4. **Mã khuyến mãi & Số liệu SaaS thực**:
   - `validatePromotionCode()` kiểm tra hạn dùng, số lượt sử dụng tối đa và loại gói áp dụng; từ chối mã hết hạn hoặc sai gói.
   - `GET /api/admin/saas-metrics` (chỉ Super Admin) tính MRR, số đăng ký đang hoạt động và tỷ lệ rời bỏ thuần từ dữ liệu gói thực lưu trên máy chủ — trả về `0` trung thực khi chưa có giao dịch trả phí.

---

## 3. Kết quả kiểm thử (`src/utils/saasCommercialization.test.ts`)

Tất cả các ca kiểm thử đều **PASS 100%**:
- Phân phối danh mục 4 gói từ máy chủ qua `GET /api/plans`.
- Xác minh máy trạng thái đăng ký (chấp nhận chuyển đổi hợp lệ, từ chối chuyển đổi trái quy tắc).
- Xác minh chữ ký webhook HMAC-SHA256: chấp nhận chữ ký hợp lệ, chặn sai chữ ký (`401`), chặn replay timestamp cũ (`401`), và xử lý idempotent khi lặp `eventId`.
- Xác minh `assertTenantIsolation` chặn truy cập chéo tổ chức.
- Xác minh `validatePromotionCode` và tính toán SaaS metrics không số liệu giả.
