# BÁO CÁO CỨNG HÓA BẢO MẬT — DON DON HSK (`SECURITY_HARDENING_REPORT`)

- **Ngày kiểm toán**: `2026-11-21` (đồng bộ V10)
- **Phạm vi**: Authentication, RBAC (Student / Teacher / Super Admin), Firestore & Storage Security Rules, Backend/API Security, Payment Webhook Security, AI Security, Secret Isolation và Dependency Audit.
- **Cam kết bảo mật**: Không in bất kỳ giá trị secret, API key, token hay thông tin cá nhân thật nào trong báo cáo hoặc log.

---

## 1. Xác thực & Quản lý Phiên (Firebase Authentication)

| Kiểm soát bảo mật | Trạng thái | Bằng chứng trong mã nguồn |
| :--- | :---: | :--- |
| Kiểm tra thu hồi phiên (`checkRevoked = true`) | **VERIFIED** | `server/middleware/authAndRateLimitMiddleware.ts`: `verifyIdToken(idToken, true)` trả `401 (auth/id-token-revoked)` và `403 (auth/user-disabled)`. *(Lưu ý: fallback `checkRevoked = false` chỉ kích hoạt khi container thiếu IAM `getUser()` cross-project — trên Production phải cấp quyền `roles/firebaseauth.admin` cho Service Account để `checkRevoked = true` luôn thực thi).* |
| Chặn tài khoản Anonymous & Email chưa xác minh | **VERIFIED** | Chặn trên `/api/teachers/bootstrap`, `isTeacherUserAuthorized`, `isSuperAdminAuthorized`, `/api/admin/*`. |
| Khóa tài khoản thực sự ở tầng Auth | **VERIFIED (Sửa V10)** | `POST /api/admin/users/:uid/status` gọi `admin.auth().updateUser(uid, { disabled })` và `revokeRefreshTokens(uid)` khi `locked = true`. |
| Thu hồi quyền giáo viên ngay lập tức | **VERIFIED (Sửa V10)** | `POST /api/admin/teachers/revoke` xóa custom claim `role: null` (bảo toàn các claim khác như `orgId`, `planTier`), gọi `revokeRefreshTokens(uid)` và ghi `teachers/{uid}.role = 'revoked'`. |
| Super Admin RBAC không thể leo thang qua claim | **VERIFIED (Sửa V10)** | `isSuperAdminAuthorized` **chỉ** chấp nhận email thuộc `SUPER_ADMIN_EMAIL_ALLOWLIST` + `emailVerified === true` + non-anonymous; `/api/admin/users/:uid/role` chặn `400` mọi yêu cầu gán `admin`/`super_admin`. |

---

## 2. Firestore Security Rules & Firebase Storage Rules

- **`firestore.rules`** (`405` dòng — `eslint firestore.rules` đạt **0 lỗi**):
  - Mặc định chặn toàn bộ (`match /{document=**} { allow read, write: if false; }`).
  - Các bảng chỉ máy chủ được đọc/ghi (Client SDK bị chặn tuyệt đối): `answerKeys` (học sinh), `submissions` (write), `leaderboard` (write), `studentCodeLocks`, `assignmentStarts`, `aiUsage`, `rateLimits`, `submissionNonces`, `clientErrors`, `subscriptions`, `paymentEvents`, `platformSettings`, `platformUsers`, `adminAuditLogs`, `organizations`.
  - Mọi collection cho phép Client SDK ghi (`teachers`, `joinCodes`, `classes`, `students`, `decks`, `assignments`, `srs`, `videoLibrary`) đều cưỡng chế `keys().hasOnly([...])` chống shadow fields. Đặc biệt `teachers/{uid}` không cho phép client ghi `approvedBy` hay `approvedByEmail`, ngăn chặn tuyệt đối việc tự phê duyệt giáo viên.
- **`storage.rules`** (`38` dòng — **đã đăng ký vào `firebase.json` trong vòng V10**):
  - Chỉ cho phép chủ sở hữu (`request.auth.uid == uid`) đọc/ghi/xóa trong `/users/{uid}/{allPaths=**}`.
  - Giới hạn kích thước `<= 5 MB` và chỉ chấp nhận MIME `image/(png|jpeg|jpg|webp)` hoặc `audio/(webm|mp4|mpeg|ogg|wav)`.
  - Mặc định từ chối toàn bộ các đường dẫn khác (`allow read, write: if false`).
- **Khoảng trống cần chủ sở hữu hoàn tất**: Chạy `firebase emulators:exec --only firestore "npm run test:rules"` trên CI (có Java 21) và chạy `firebase deploy --only firestore:rules,storage` trên Firebase Project thật.

---

## 3. Bảo mật Backend, API & HTTP Headers

- **HTTP Security Headers** (`server.ts`, `vercel.json`, `public/_headers` — xác minh khớp 100% bởi `securityHeaders.test.ts`):
  - `Content-Security-Policy` nghiêm ngặt: `script-src 'self' ...` (0 `'unsafe-inline'`, 0 `'unsafe-eval'`), `object-src 'none'`, `frame-ancestors 'self'`.
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (bật ở `NODE_ENV=production`).
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` giới hạn chỉ `microphone=(self)`, tắt `x-powered-by`.
- **Origin/CSRF & SSRF Protection**:
  - Toàn bộ route POST AI và lớp học kiểm tra `isTrustedRequestOrigin` (`Content-Type: application/json`, kiểm tra `Origin`/`Referer` so với `Host` hoặc `ALLOWED_ORIGINS`).
  - `youtubeRoutes.ts` (`isAllowedSocialMetadataUrl`): chỉ cho phép `https:` trên danh sách domain công khai YouTube/Douyin/Xiaohongshu/TikTok, chặn `localhost`/IP nội bộ/`169.254.169.254`, kiểm tra lại từng bước chuyển hướng thủ công (tối đa 3 bước).
- **Rate Limiting & Quyền riêng tư IP**:
  - `resolveClientIp` không đọc thô `X-Forwarded-For` chưa tin cậy (`trust proxy = 1`).
  - Các tuyến nhạy cảm (`teacher_bootstrap`, `ai_minute`, `join_class`, `assignment_start`, `reset_student_slot`, `submission`, `youtube_api`, `client_errors`) dùng Firestore Transaction `rateLimits/{scope}_{hmac}` kèm TTL `expiresAt`, fail-closed `503` trên Production.
  - `api_general` dùng bộ đếm RAM L1 trên từng instance (cân bằng chi phí Firestore; khuyến nghị bổ sung Cloud Armor/WAF khi mở rộng công khai).
- **Webhook Thanh toán (`POST /api/payments/webhook`)**:
  - Raw `Buffer` (`express.raw`) gắn trước `express.json`, xác thực HMAC-SHA256 bằng `crypto.timingSafeEqual`, chặn replay quá 5 phút, chống trùng lặp nguyên tử qua Firestore transaction `paymentEvents/{eventId}`.
- **Request Tracing & Redacted Logging**:
  - Gắn `X-Request-Id` trên mọi phản hồi HTTP; `sanitizeForLog` ẩn `Bearer`, `AIza*`, `sk-ant-*`, `private_key`, `password`, `client_secret` trước khi ghi log lỗi.

---

## 4. Rủi ro Bảo mật Còn Tồn tại (Trung thực kỹ thuật)

| # | Rủi ro còn tồn tại | Mức độ | Hành động xử lý khuyến nghị |
| :---: | :--- | :---: | :--- |
| 1 | **Chưa chạy Live Firebase Firestore Emulator** trong sandbox (thiếu Java JDK) | **Cao (trước Go-Live)** | Chạy GitHub Actions `.github/workflows/ci.yml` (Java 21) và xác nhận xanh trước khi deploy. |
| 2 | **5 lỗ hổng bắc cầu trong `bun audit --prod`** (1 `high`: `@grpc/grpc-js@1.9.16` qua `firebase > @firebase/firestore-compat`; 2 `moderate`: `glob`/`minimatch`; 2 `low`) | **Trung bình – Cao** | Rà soát nâng cấp `firebase` / kiểm tra bỏ nhánh `compat` trong bản phát hành tiếp theo; thêm `bun audit --prod` vào CI. |
| 3 | **Fallback `checkRevoked = false`** khi container thiếu IAM `roles/firebaseauth.admin` | **Trung bình** | Bắt buộc cấp quyền `roles/firebaseauth.admin` cho Cloud Run Service Account / Vercel Service Account để `verifyIdToken(token, true)` luôn hoạt động thực sự. |
| 4 | **`api_general` rate limit chạy trong RAM L1** từng instance | **Thấp – Trung bình** | Đủ cho Pilot 10–30 người dùng; khi lên >100 người dùng công khai nên bật Cloud Armor / Vercel Firewall chặn DDoS tầng mạng. |
| 5 | **Workflow `deploy-cloud-run.yml` chưa truyền `SUPER_ADMIN_EMAIL_ALLOWLIST` & `FIRESTORE_DATABASE_ID`** | **Trung bình** | Cập nhật `deploy-cloud-run.yml` trước khi dùng nút deploy tự động trên GitHub Actions. |
