# ĐÁNH GIÁ BẢO MẬT TỔNG THỂ SAU NÂNG CẤP (FINAL SECURITY REVIEW — ĐỒNG BỘ V10)
**Dự án:** Don Don HSK (咚咚汉语 / 汉萌羊 HSK) (`v1.0.0`)  
**Ngày kiểm chứng đồng bộ:** `2026-11-21` · **Bản lưu lịch sử V9:** [`docs/archive/v9-v10-pre-verification/FINAL_SECURITY_REVIEW.md`](./archive/v9-v10-pre-verification/FINAL_SECURITY_REVIEW.md)  
**Báo cáo bổ trợ:** [`ENGINEERING_VERIFICATION_REPORT.md`](./ENGINEERING_VERIFICATION_REPORT.md) và [`SECURITY_HARDENING_REPORT.md`](./SECURITY_HARDENING_REPORT.md)  
**Kết quả kiểm thử tự động thực tế (`2026-11-21`):** `329/329` Unit & Security Tests PASS (`npm test`, `13` suites, `25,83s`), `eslint firestore.rules` PASS (`0` lỗi) + `10/10` local mirror tests (`npm run test:rules`, **CHƯA chạy Live Firestore Emulator** do container thiếu Java JDK), `tsc --noEmit` PASS (`0` lỗi), `4/4` Playwright E2E PASS (`npm run test:e2e`, `48,94s`), `bun audit --prod` phát hiện `5` lỗ hổng bắc cầu (`1 high`, `2 moderate`, `2 low`).

---

## 1. Các Cơ Chế Bảo Vệ Đã Được Kiểm Chứng Bằng Kiểm Thử Tự Động

### 1.1. Xác thực, Thu hồi Phiên, Super Admin RBAC & Phân quyền Giảng viên
- **Kiểm chứng:**
  - `POST /api/teachers/bootstrap` chỉ chấp nhận `verifiedUser.emailVerified === true` (fail-closed) và đối chiếu `TEACHER_EMAIL_ALLOWLIST`. Không có email quản trị hay giáo viên hard-code trong `server.ts` hay `authAndRateLimitMiddleware.ts` (bỏ trống `TEACHER_EMAIL_ALLOWLIST` -> `[]`).
  - **Super Admin RBAC nghiêm ngặt (`isSuperAdminAuthorized`):** Chỉ cho phép tài khoản không ẩn danh, `emailVerified === true`, và có email nằm trong `SUPER_ADMIN_EMAIL_ALLOWLIST`. Custom claim `role: 'super_admin'` đơn lẻ **bị từ chối (`403`)** nếu không nằm trong allowlist. API `/api/admin/users/:uid/role` chỉ cho phép chuyển đổi giữa `student` và `teacher` (chặn `400` mọi yêu cầu gán `admin`/`super_admin`).
  - **Khóa tài khoản & Thu hồi phiên thật (`verifyIdToken(token, true)`):** `POST /api/admin/users/:uid/status` gọi `admin.auth().updateUser(uid, { disabled })` và gọi `revokeRefreshTokens(uid)` khi khóa; `POST /api/admin/teachers/revoke` xóa claim `role: null` (bảo toàn các custom claim khác), đánh dấu `teachers/{uid}.role = 'revoked'` và gọi `revokeRefreshTokens(uid)`. `authenticateBearerRequest` trả `401` (`auth/id-token-revoked`) và `403` (`auth/user-disabled`).
  - **Phân quyền Giảng viên (`isTeacherUserAuthorized`):** Bắt buộc `emailVerified === true`, không ẩn danh, chưa bị đánh dấu `role === 'revoked'`, và thuộc `TEACHER_EMAIL_ALLOWLIST` hoặc có hồ sơ `teachers/{uid}` do Super Admin trong `SUPER_ADMIN_EMAIL_ALLOWLIST` phê duyệt (`approvedBy`/`approvedByEmail` — bị `firestore.rules` `keys().hasOnly()` khóa tuyệt đối từ Client SDK).
  - **Thanh toán & AI Gateway bền vững trên Firestore:** Webhook `/api/payments/webhook` dùng `express.raw({ type: 'application/json' })` trước `express.json()`, xác thực HMAC-SHA256 trên Buffer gốc, chống replay 5 phút và chống xử lý trùng bằng transaction `paymentEvents/{eventId}` + `subscriptions/{uid}`. Toàn bộ lời gọi AI qua `callHybridAiModel` đi qua `executeAiGatewayCall`, lưu trạng thái tạm dừng provider tại `platformSettings/aiProviders` (cache 30s) và trừ hạn mức theo gói bằng bộ đếm Firestore dùng chung `aiUsage/{uid}_{YYYY-MM-DD}`.

### 1.2. Chống Race Condition Khi Nhận Mã Học Viên (`POST /api/classes/join`)
- **Kiểm chứng:**
  - Việc kiểm tra mã lớp (`joinCodes/{joinCode}`), kiểm tra slot học viên (`studentCode`), và ghi nhận chủ sở hữu slot (`classes/{classId}/students/{uid}` + `classes/{classId}/studentCodeLocks/{studentCode}`) được thực thi trong một giao dịch nguyên tử (`claimStudentSlotTransaction`).
  - Đã kiểm thử bằng `Promise.all` với 2 tài khoản gửi request đồng thời nhận cùng một mã `HV-RACE99`: chính xác 1 tài khoản nhận HTTP `200 OK` và tài khoản còn lại nhận HTTP `409 Conflict`.
  - Học viên không thể đọc trực tiếp `/joinCodes/{code}` từ Client SDK (`allow get: if isTeacher() && isValidId(code);`) và không thể tự tạo bản ghi `students/{uid}` từ trình duyệt.

### 1.3. Chống Race Condition Lượt Nộp & Chống Giả Mạo Thời Gian Xếp Hạng (`POST /api/submissions`)
- **Kiểm chứng:**
  - Bước kiểm tra số lượt nộp (`attemptCount < maxAttempts` trên khóa `{assignmentId}_{uid}`), chấm điểm đối chiếu `answerKeys`, và ghi kết quả vào `submissions`, `leaderboard`, `students` nằm trong cùng một giao dịch nguyên tử (`submitAssignmentTransaction`).
  - Đã kiểm thử bằng `Promise.all` khi gửi 2 request nộp bài song song: chỉ 1 request thành công (`200 OK`, `attemptCount = 1`), request còn lại bị từ chối (`409 Conflict`).
  - Server **không sử dụng** `req.body.timeSeconds` do client gửi. Thời gian làm bài được tính bởi `computeServerAuthoritativeTimeSeconds` dựa trên mốc `startedAtMs` lưu tại `classes/{classId}/assignmentStarts/{assignmentId}_{uid}` (qua `POST /api/assignments/start`), có sàn tối thiểu `max(5, totalQuestions * 2)` giây và mức phạt mặc định `300s` nếu học viên bỏ qua bước khởi tạo phiên làm bài.

### 1.4. Kiểm Soát Schema (`keys().hasOnly()`) & Cô Lập Đáp Án (`firestore.rules`)
- **Kiểm chứng:**
  - Mọi collection cho phép Client SDK ghi (`teachers`, `joinCodes`, `classes`, `students`, `decks`, `assignments`, `answerKeys`, `srs`) đều kiểm tra `request.resource.data.keys().hasOnly([...])`, chặn việc chèn trường lạ (shadow fields).
  - Học viên chỉ được phép sửa duy nhất trường `name` trên hồ sơ lớp học của chính mình (`affectedKeys().hasOnly(['name'])`).
  - Đáp án bài tập lưu tại `/classes/{classId}/answerKeys/{assignmentId}` bị chặn đọc/ghi tuyệt đối đối với học viên.

### 1.5. App Check Fail-Closed, Hạn Mức AI Fail-Closed & Đồng Bộ Rate Limit Đa Instance (`rateLimits`)
- **Kiểm chứng:**
  - **App Check Fail-Closed trên Production:** Trên `NODE_ENV === 'production'`, `shouldEnforceAppCheck()` mặc định luôn trả về `true` trừ khi đặt tường minh `ENFORCE_APP_CHECK=false` (đồng thời in cảnh báo `console.warn`). Trong `.env.example`, `ENFORCE_APP_CHECK=true`. Frontend (`src/firebase.ts` và `src/utils/chineseEngine.ts`) luôn đính kèm header `X-Firebase-AppCheck` trong mọi request tới `/api/*`.
  - **AI Quota Fail-Closed:** Khi `NODE_ENV=production` (hoặc `STRICT_FIRESTORE_AI_QUOTA=true`), nếu giao dịch Firestore `aiUsage/{uid}_{YYYY-MM-DD}` hoặc `rateLimits/ai_minute_{uid}` gặp lỗi, endpoint AI trả về `503 Service Unavailable` thay vì âm thầm chuyển sang bộ đếm RAM cục bộ.
  - **Rate Limit L1 (RAM) & Đa Instance qua Firestore (`rateLimits/{bucketId}`):** Middleware chung `api_general` trên `/api` chạy ở bộ đếm RAM L1 trên từng instance (`server/middleware/authAndRateLimitMiddleware.ts`) nhằm tránh tăng chi phí đọc/ghi Firestore cho các yêu cầu tĩnh/nhẹ; các luồng nhạy cảm (`teacher_bootstrap`, `ai_minute`, `join_class`, `assignment_start`, `reset_student_slot`, `youtube_api`, `client_errors`) được đồng bộ đa instance qua Firestore Transaction `rateLimits/{bucketId}` với khóa băm HMAC-SHA256 và TTL `expiresAt`.
  - **Khóa bảo vệ AI YouTube OpenQuiz & Chống SSRF (Bổ sung V9):** `checkOptionalAiPermission` trên `server/routes/youtubeRoutes.ts` hoạt động fail-closed (không cho phép khách ẩn danh gọi LLM trả phí), `POST /api/ai/generate-video-script` bắt buộc `isTrustedRequestOrigin`, và `fetchSocialPageMetadata` chỉ cho phép `https:` trên danh sách tên miền công khai cho phép kèm kiểm tra chuyển hướng thủ công (tối đa 3 bước).
  - **Niêm phong kết quả chấm bài AI (`gradingToken`):** `POST /api/ai/grade-assignment` niêm phong kết quả bằng AES-256-GCM (`sealToken`) gắn với `uid`, `assignmentId` và mã băm SHA-256 của bài làm; `POST /api/submissions` chỉ lưu điểm AI khi mở token khớp hoàn toàn (thiếu/sai token đánh dấu `aiGrading.status = 'unverified'`).

---

## 2. Các Giới Hạn Còn Lại & Yêu Cầu Cấu Hình Khi Triển Khai Production

Để hệ thống vận hành an toàn trong môi trường thực tế, quản trị viên hạ tầng cần lưu ý các giới hạn kỹ thuật và bước cấu hình bắt buộc sau:

1. **Cấu hình Biến Môi Trường Bắt Buộc trên Cloud Run:**
   - Vì email mặc định đã được gỡ bỏ khỏi code, quản trị viên **bắt buộc** phải thiết lập biến môi trường `TEACHER_EMAIL_ALLOWLIST` (danh sách email Giảng viên đã xác thực, phân tách bằng dấu phẩy) trên Cloud Run trước khi Giảng viên gọi `/api/teachers/bootstrap`.
   - Cần thiết lập `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` và `ENFORCE_APP_CHECK=true` trên môi trường production để kích hoạt kiểm tra Firebase App Check bắt buộc.
2. **Triển khai `firestore.rules` lên Firebase Project thật:**
   - Tệp `firestore.rules` trong repository cần được deploy lên Firebase Project bằng lệnh `firebase deploy --only firestore:rules` (hoặc qua CI/CD) để các quy tắc phân quyền có hiệu lực trên cơ sở dữ liệu đám mây.
3. **Chế độ Luyện tập Demo Offline vs Chế độ Lớp học Firestore:**
   - Khi người dùng tự học ở chế độ Demo Offline (`getClassroomDataMode() === 'demo'`), dữ liệu câu hỏi mẫu (`SPEED_TEST_10_QUESTIONS`, `PRESET_ASSIGNMENT_BUOI_14`) nằm ở client để phục vụ việc tự luyện tập không cần mạng/lớp học. Trong chế độ Lớp học Firestore (`getClassroomDataMode() === 'firestore'`), toàn bộ điểm số và bảng xếp hạng của lớp đều do Server quyết định thông qua `POST /api/submissions` đối chiếu với `answerKeys` trên Firestore.
4. **Rate Limit Không Lưu IP Thô & Fail-Closed Bắt Buộc Trên Production (P0 & P2 Hardened):**
   - Trên môi trường `NODE_ENV === 'production'`, cả `STRICT_FIRESTORE_AI_QUOTA` và `STRICT_SHARED_RATE_LIMIT` luôn bắt buộc bật (fail-closed `503` nếu Firestore lỗi, không thể bị tắt bởi biến môi trường `=false`).
   - Toàn bộ khóa trong `rateLimits/{bucketId}` được băm HMAC-SHA256 (`RATE_LIMIT_HMAC_SECRET`), không lưu IP thô hay token, và đính kèm trường TTL `expiresAt` (`Date`, lưu giữ 24 giờ). Quản trị viên hạ tầng cần bật Firestore TTL Policy trên trường `expiresAt` cho 2 bộ sưu tập `rateLimits` và `aiUsage` trong Google Cloud Console, kết hợp Google Cloud Armor nếu cần chống DDoS tầng mạng.
5. **Giao Dịch Nguyên Tử `reset-slot`, Ủy Quyền Bài Tập & Bảo Mật Gemini AI (P1 Hardened):**
   - Tuyến `POST /api/classes/:classId/students/:studentCode/reset-slot` chạy trong giao dịch nguyên tử `resetStudentSlotTransaction`, bảo toàn 100% điểm số và lịch sử học tập của học viên khi đổi thiết bị.
   - Tuyến `POST /api/assignments/start` và `POST /api/submissions` xác minh đầy đủ 7 điều kiện ủy quyền lớp học/bài tập/đáp án, từ chối `studentUid` và `answerKey` giả mạo từ client, đồng thời chặn nộp lặp qua `submissionNonce`.
   - Tuyến `POST /api/binbin/chat` kiểm tra schema nghiêm ngặt (`validateAndSanitizeBinBinChatPayload`), lọc Prompt Injection đa ngôn ngữ (Việt / Trung / Anh), cô lập ngữ cảnh trong thẻ `<untrusted_*>`, ẩn danh hóa Email/SĐT/CCCD/JWT/API Key, và làm sạch đầu ra qua `sanitizeAiOutputObject()`.
6. **Kết Quả Kiểm Thử Tự Động Mới Nhất (Đo thực tế đồng bộ V10 ngày `2026-11-21`):**
   - `bun install --frozen-lockfile`: **PASS** (exit `0`, `735` installs verified, `54ms`).
   - `npm run lint` (`tsc --noEmit`): **PASS** (`0` lỗi).
   - `npm test`: **PASS** (`329/329` tests, `13` suites, `0` fail, `0` skip, `25,83s`).
   - `npm run test:rules`: **PASS cục bộ** (`eslint firestore.rules` = `0` lỗi; `10/10` test trong `firestore.rules.test.ts` chạy qua `FirestoreRulesLocalVerifier` trong `1,29s`; **CHƯA chạy Live Firebase Emulator** vì container không có Java JDK).
   - `npm run build` & `npm run build:server`: **PASS** (`1.880` modules, `4,31s`, Workbox precache `189` entries `4.026,14 KiB`, `dist-server/server.js` `694,3 kB` trong `64ms`).
   - `npm run test:e2e`: **PASS** (`4/4` luồng Chromium thật, `0` `pageerror`, `48,94s`) + `playwright-cli` **48/48** kiểm tra responsive (`0` tràn ngang, `0` lỗi console).
   - `bun audit --prod`: **EXIT 1** — `5` lỗ hổng bắc cầu (`1 high` `@grpc/grpc-js@1.9.16`, `2 moderate` `glob`/`minimatch`, `2 low` `@grpc/grpc-js`/`fast-xml-parser`). Cần theo dõi và xử lý trong CI release.

