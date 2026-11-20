# Báo cáo Kiểm toán Bảo mật Sau cùng (`SECURITY_FINAL_REPORT`)

## 1. Bề mặt bảo mật đã xác minh bằng kiểm thử tự động

| Lĩnh vực bảo mật | Cơ chế thực thi trong mã nguồn | Bằng chứng kiểm chứng |
| :--- | :--- | :--- |
| **Xác thực & Chống giả mạo danh tính** | Firebase Admin SDK xác thực Bearer ID Token ở máy chủ (`authAndRateLimitMiddleware.ts`); tách biệt anonymous vs email đã xác minh (`emailVerified`) | `npm test` (322/322 PASS) |
| **Phân quyền Giáo viên & Super Admin** | Allowlist phía máy chủ (`TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`) + Custom Claims; mặc định fail-closed khi biến môi trường rỗng | `superAdminSecurity.test.ts`, `teacherPlatformFlow.test.ts` |
| **Niêm phong chấm điểm AI** | `POST /api/ai/grade-assignment` ký kết quả bằng `AES-256-GCM` gắn với `uid + assignmentId + SHA-256(answers)` + hạn dùng; `POST /api/submissions` chỉ tin token hợp lệ, từ chối điểm AI tự sửa từ trình duyệt | `assignmentGrading.test.ts` (PASS) |
| **Chống IDOR & Cô lập dữ liệu lớp / tổ chức** | Kiểm tra `ownerUid` cho mọi hành động lớp học; lọc thông báo cá nhân theo `studentUid`; `assertTenantIsolation()` chặn truy cập chéo `organizationId` | `teacherPlatformFlow.test.ts`, `saasCommercialization.test.ts` |
| **Chống lạm dụng AI & Prompt Injection** | `protectAiRoute` (Auth + App Check + Multi-instance Rate Limit Firestore + Atomic Daily Quota), `sanitizeAiUserInput()`, cô lập `<untrusted_user_query>`, `sanitizeAiOutputObject()` | `aiGatewayService.test.ts` (8/8 PASS) |
| **Bảo mật tệp tải lên (File Upload)** | `validateUploadedLearningFile()` chỉ cho phép MIME + đuôi tệp an toàn (PDF, PNG/JPG/WEBP, MP3/WAV/M4A/OGG, MP4/WEBM); chặn `.exe`, `.html`, `.svg`, `.js` và quá dung lượng | `teacherPlatformFlow.test.ts` (PASS) |
| **Bảo mật Webhook Thanh toán** | Xác thực `HMAC-SHA256` theo thời gian hằng (`timingSafeEqual`), cửa sổ chống replay 5 phút, lưu `eventId` idempotent | `saasCommercialization.test.ts` (PASS) |
| **Nhật ký kiểm toán bất biến** | Chuỗi băm SHA-256 nối tiếp (`prevHash → hash`) trên mọi thao tác Super Admin (`verifyAuditLogIntegrity()`) | `superAdminSecurity.test.ts` (PASS) |
| **CSP & HTTP Security Headers** | Không có inline `<script>` trong `index.html`; `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP` | `securityHeaders.test.ts` (PASS) |
| **Firestore Security Rules** | Kiểm tra cú pháp & chính sách tĩnh bằng `@firebase/eslint-plugin-security-rules` + bộ kiểm thử cục bộ | `npm run test:rules` (0 ESLint errors, 10/10 PASS) |
| **Không rò rỉ Secret / API Key** | Quét và kiểm thử phản hồi `/api/admin/ai-status`, `/api/admin/overview`, `.env.example` hoàn toàn không chứa secret thật | `superAdminSecurity.test.ts` (PASS) |

---

## 2. Kết quả Kiểm toán Gói Phụ thuộc Thực tế (`bun audit --prod`)

Chạy thực tế `bun audit --prod` trên `bun.lock` ghi nhận **5 lỗ hổng bắc cầu (transitive dependencies)**:

| Mức độ | Gói | Advisory | Đường dẫn phụ thuộc | Đánh giá & Khuyến nghị xử lý |
| :---: | :--- | :--- | :--- | :--- |
| **High** | `@grpc/grpc-js@1.9.16` | `GHSA-m9gg-hp2v-232j` | `firebase > @firebase/firestore-compat > @firebase/firestore > @grpc/grpc-js` | Nhánh máy chủ `firebase-admin` đã dùng bản vá `@grpc/grpc-js@1.14.7`. Nhánh client không chạy gRPC server. Khuyến nghị thêm override `@grpc/grpc-js >= 1.14.7` hoặc nâng `firebase` trong đợt phát hành CI. |
| **Moderate** | `glob@10.5.0 / 11.1.0` | `GHSA-3g3m-2fjr-6pw4` | `vite-plugin-pwa`, `firebase-admin > google-gax > rimraf` | Không nhận input từ người dùng cuối ở runtime. Nâng trong chu kỳ cập nhật build tools. |
| **Moderate** | `minimatch@5.1.9 / 9.0.9 / 10.2.6` | `GHSA-g3hv-75wg-m249` | `eslint`, `vite-plugin-pwa`, `firebase-admin > rimraf` | Chỉ dùng cho công cụ build/lint nội bộ, không tiếp xúc đầu vào người dùng. |
| **Low** | `@grpc/grpc-js@1.9.16` | `GHSA-f596-whhp-79r4` | Cùng nhánh `firebase` client ở trên | Xử lý đồng thời khi nâng `@grpc/grpc-js`. |
| **Low** | `fast-xml-parser@5.11.2` | `GHSA-474x-hrwr-fgx4` | `firebase-admin > @google-cloud/storage` | Theo dõi bản vá từ `@google-cloud/storage` và cập nhật khi phát hành. |

> **Lưu ý về `npm audit`**: Kho mã nguồn sử dụng `bun.lock` và chưa cam kết tệp `package-lock.json` nên `npm audit` báo `ENOLOCK`. Trong pipeline CI/CD phát hành chính thức, cần chạy `bun audit --prod` (hoặc tạo lockfile đồng nhất) làm cổng kiểm soát tự động.

---

## 3. Rủi ro còn tồn tại & Biện pháp giảm thiểu khi lên Production

1. **In-memory fallback chỉ dành cho dev/test**: Khi triển khai Production bắt buộc đặt `STRICT_FIRESTORE_AI_QUOTA=true`, `STRICT_SHARED_RATE_LIMIT=true`, `ENFORCE_APP_CHECK=true` và gắn quyền Firestore thật (ADC trên Cloud Run) để hạn mức và audit log bền vững trên đa instance.
2. **Xoay vòng khóa định kỳ**: Đặt toàn bộ khóa bí mật (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `RATE_LIMIT_HMAC_SECRET`, `PAYMENT_WEBHOOK_SECRET`) trong Google Secret Manager và xoay vòng định kỳ 90 ngày.
