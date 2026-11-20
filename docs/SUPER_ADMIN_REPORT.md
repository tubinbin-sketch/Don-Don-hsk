# Báo cáo Hệ thống Super Admin & Kiểm toán Bảo mật (Prompt 08)

## 1. Phân quyền RBAC cưỡng chế hoàn toàn ở máy chủ

Mọi quyền quản trị cấp cao được kiểm tra độc lập tại tầng máy chủ (`server/services/adminAndAuditService.ts` + `server/routes/adminRoutes.ts`):

- **Nguồn xác thực duy nhất**: Tài khoản Firebase hợp lệ, **không phải anonymous**, có **`emailVerified === true`**, và thỏa mãn ít nhất một trong hai điều kiện:
  1. Email nằm trong biến môi trường máy chủ `SUPER_ADMIN_EMAIL_ALLOWLIST` (không hard-code trong mã nguồn).
  2. Tài khoản có Firebase Custom Claim `super_admin: true` hoặc `role: 'super_admin'`.
- **Fail-closed mặc định**: Nếu `SUPER_ADMIN_EMAIL_ALLOWLIST` bỏ trống và không có custom claim, **không một tài khoản nào** có thể truy cập `/api/admin/*`.
- **Bảo vệ SEO**: Tuyến `/admin` tự động gắn `<meta name="robots" content="noindex, nofollow">` và bị chặn trong `public/robots.txt`.

---

## 2. Chức năng Bảng điều khiển Quản trị (`/admin` & `/api/admin/*`)

| Endpoint | Mục đích | Ghi nhật ký kiểm toán |
| :--- | :--- | :---: |
| `GET /api/admin/overview` | Số liệu vận hành thực tế (người dùng, giáo viên, lớp học, lượt gọi AI, chi phí ước tính, tổ chức) | Không |
| `GET /api/admin/users` | Danh sách người dùng & giáo viên (hỗ trợ tìm kiếm theo email/tên/UID) | Không |
| `POST /api/admin/users/:uid/status` | Khóa / mở khóa tài khoản (chặn tự khóa chính mình) | Có |
| `POST /api/admin/users/:uid/role` | Nâng / hạ quyền vai trò người dùng | Có |
| `POST /api/admin/teachers/approve` | Cấp quyền giáo viên chính thức | Có |
| `POST /api/admin/teachers/revoke` | Thu hồi quyền giáo viên | Có |
| `GET /api/admin/ai-status` | Trạng thái sức khỏe, circuit breaker, chuỗi model và thống kê lỗi AI (**tuyệt đối không trả về API key**) | Không |
| `POST /api/admin/ai-providers/:provider/toggle` | Tạm dừng khẩn cấp / kích hoạt lại từng AI provider (`gemini`/`anthropic`/`groq`) | Có |
| `GET /api/admin/audit-logs` | Truy xuất nhật ký kiểm toán kèm cờ xác minh toàn vẹn chuỗi băm (`integrityValid`) | Không |

---

## 3. Nhật ký Kiểm toán Bất biến (Append-Only SHA-256 Hash Chain)

- Mỗi hành động nhạy cảm ghi một bản ghi mới nối tiếp vào chuỗi kiểm toán: mỗi bản ghi chứa `prevHash` của bản ghi liền trước và `hash = SHA-256(...)` tính trên toàn bộ trường cốt lõi (`id`, `timestamp`, `actorUid`, `action`, `targetType`, `targetId`, `details`, `prevHash`).
- Hàm `verifyAuditLogIntegrity()` phát hiện ngay lập tức nếu bất kỳ bản ghi lịch sử nào bị sửa đổi hoặc xóa giữa chừng.
- Giao diện `src/components/admin/SuperAdminConsole.tsx` (chunk lazy `16.30 kB` / `4.48 kB` gzip) sử dụng `AdminLayout` và bắt buộc mở `ConfirmDialog` trước mọi hành động khóa tài khoản, đổi vai trò hoặc tạm dừng AI provider.

---

## 4. Kết quả Kiểm thử Bảo mật (`src/utils/superAdminSecurity.test.ts`)

Toàn bộ ca kiểm thử đều **PASS 100%**:
- Chặn `401`/`403` toàn bộ yêu cầu chưa đăng nhập, anonymous, học viên thường, giáo viên thường và tài khoản email chưa xác minh (`emailVerified: false`).
- Chặn leo thang đặc quyền (`privilege escalation`) qua body hoặc header giả mạo.
- Xác nhận Super Admin đã xác thực thao tác đầy đủ: cấp/thu hồi vai trò, tạm dừng AI provider, truy xuất nhật ký kiểm toán với `verifyAuditLogIntegrity() === true`.
- Xác nhận phản hồi API `/api/admin/ai-status` và `/api/admin/overview` **không bao giờ rò rỉ** chuỗi `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY` hay bất kỳ secret nào.
