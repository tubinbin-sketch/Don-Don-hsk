# KIỂM TOÁN BẢO MẬT CHUYÊN SÂU — DON DON HSK (SECURITY AUDIT)

Tài liệu đánh giá bảo mật theo mã nguồn thực tế sau vòng ổn định **V9**, phân tách rõ: (1) Cơ chế đã đạt chuẩn, (2) Lỗ hổng vừa khắc phục ở V9, và (3) Rủi ro còn lại cần xử lý trước khi mở rộng SaaS / Production quy mô lớn.

---

## 1. Ma trận kiểm toán theo 11 bề mặt tấn công

| Bề mặt bảo mật | Hiện trạng thực tế (sau V9) | Mức đánh giá | Ghi chú kiểm chứng |
| :--- | :--- | :---: | :--- |
| **1. Firebase Auth & Anonymous Auth** | `verifyFirebaseIdToken` gọi `verifyIdToken(token, true)` (kiểm tra thu hồi phiên); `emailVerified` ép kiểu chặt `=== true` (fail-closed). Học viên dùng Anonymous hoặc Google Auth có `uid` riêng. | **Tốt** | `serverSecurity.test.ts` Subtests 1–2 |
| **2. Teacher Allowlist & RBAC** | `POST /api/teachers/bootstrap` kiểm tra `emailVerified === true` + `TEACHER_EMAIL_ALLOWLIST`; `isTeacherUserAuthorized` kiểm tra lại allowlist trên mọi request (thu hồi tức thì). | **Trung bình (Cần lưu ý Preview)** | Hiện có `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` chứa `toilabin333@gmail.com` cho Preview; Production **bắt buộc** đặt `TEACHER_EMAIL_ALLOWLIST` tường minh và xóa fallback Preview trước khi mở công khai. |
| **3. Firestore Security Rules** | `eslint firestore.rules` = 0 lỗi. Cô lập tuyệt đối `answerKeys`, `studentCodeLocks`, `assignmentStarts`, `aiUsage`, `rateLimits`, `submissionNonces`, `clientErrors`. Áp dụng `keys().hasOnly(...)` chống shadow fields. | **Tốt (Chưa test live Emulator)** | `npm run test:rules` chạy qua local mirror `10/10` PASS; cần chạy trên live Firebase Firestore Emulator trong CI. |
| **4. App Check & reCAPTCHA Enterprise** | `shouldEnforceAppCheck()` tự động fail-closed trên `NODE_ENV=production` (trừ khi đặt `ENFORCE_APP_CHECK=false`). Frontend đọc Site Key từ `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` hoặc `/api/public-config`. | **Tốt** | Cần đảm bảo Site Key được cấp trên GCP Console trước khi bật production. |
| **5. API Authorization, Origin & CORS** | Toàn bộ `POST` AI, Classroom và `POST /api/ai/generate-video-script` (mới vá ở V9) đều kiểm tra `isTrustedRequestOrigin`. Header bảo mật (`CSP`, `HSTS`, `X-Frame-Options`, `CORP`, `Permissions-Policy`) bật đủ ở production. | **Tốt** | `server.ts`, `server/securityHeaders.ts`, Subtest 18c |
| **6. AI Quota & Rate Limit Đa Instance** | `ai_minute`, `aiUsage` ngày, `join_class`, `teacher_bootstrap`, `assignment_start`, `reset_student_slot`, `youtube_api`, `client_errors` đồng bộ Firestore Transaction (HMAC-SHA256 + TTL `expiresAt`), fail-closed `503` ở production. `api_general` dùng RAM L1. | **Tốt** | Cần bật Firestore TTL Policy trên GCP Console cho `expiresAt` ở 2 collection `rateLimits` và `aiUsage`. |
| **7. Prompt Injection & Bảo vệ PII** | `sanitizeAiUserInput` lọc mẫu Prompt Injection 3 ngôn ngữ (VI/ZH/EN), cô lập trong thẻ `<untrusted_*>`, ẩn Email/SĐT/CCCD/JWT/API Key; `sanitizeAiOutputObject` lọc đầu ra. | **Tốt** | `serverSecurity.test.ts` Subtests 14–16 |
| **8. Submission, AnswerKeys & AI Grading Integrity** | Đáp án tách sang `answerKeys`; thời gian làm bài tính từ `assignmentStarts` trên server; chống nộp lặp bằng `submissionNonce` + `attemptCount < maxAttempts` trong transaction; điểm AI tự luận chỉ lưu từ `gradingToken` niêm phong AES-256-GCM khớp `uid` + `assignmentId` + SHA-256 bài làm. | **Rất tốt** | `assignmentGrading.test.ts` + `serverSecurity.test.ts` |
| **9. Race Condition & Atomicity** | `claimStudentSlotTransaction`, `submitAssignmentTransaction`, `resetStudentSlotTransaction`, `incrementRateLimitTransaction`, `incrementAiDailyUsageTransaction` đều chạy nguyên tử. | **Rất tốt** | Kiểm thử đồng thời bằng `Promise.all` PASS |
| **10. SSRF & External Fetching** | **Đã vá ở V9**: `fetchSocialPageMetadata` chỉ cho phép `https:` trên allowlist YouTube/Douyin/Xiaohongshu/TikTok, chặn localhost/IP/metadata AWS-GCP, kiểm tra lại từng redirect `Location` (tối đa 3 bước). | **Tốt** | Subtest 18b (`isAllowedSocialMetadataUrl`) |
| **11. Supply Chain & Dependency Audit** | `npm audit` không chạy được (`ENOLOCK`) do repo dùng `bun.lock`. | **Cần khắc phục trong CI** | Phải chạy `bun audit` hoặc `npm i --package-lock-only && npm audit` định kỳ trong CI. |

---

## 2. Các lỗ hổng đã phát hiện & khắc phục trực tiếp trong vòng V9

1. **[P0 — Đã sửa] Lỗ hổng gọi AI trả phí ẩn danh trên cụm YouTube OpenQuiz (`server/routes/youtubeRoutes.ts`)**:
   - *Nguyên nhân*: `checkOptionalAiPermission` từng đặt `anonymousAllowed = Boolean(GEMINI_API_KEY || ANTHROPIC_API_KEY)`. Kẻ tấn công chỉ cần gửi request không kèm header `Authorization` để vượt qua hoàn toàn xác thực người dùng và hạn mức ngày `aiUsage`, kích hoạt Gemini Audio Transcription và Google Search Grounding miễn phí gây đội chi phí.
   - *Khắc phục*: Đổi sang fail-closed tuyệt đối (`return false` nếu thiếu token / không thuộc lớp / hết quota) và bắt buộc `isTrustedRequestOrigin` trên `POST /api/ai/generate-video-script`.
2. **[P0 — Đã sửa] Lỗi `5 NOT_FOUND` của Firebase Admin SDK (`server/services/storeAndGradingService.ts`)**:
   - *Nguyên nhân*: `VITE_FIRESTORE_DATABASE_ID` bị gán nhầm tên Storage bucket (`*.firebasestorage.app`) khiến server rơi về database `'(default)'` không tồn tại, làm sập `POST /api/teachers/bootstrap` và toàn bộ kiểm soát server-side.
   - *Khắc phục*: Tách hàm `resolveServerFirestoreDatabaseId` loại bỏ ứng viên chứa `.`/khoảng trắng/`/` và ưu tiên `appletConfigDatabaseId`.
3. **[P1 — Đã sửa] Nguy cơ SSRF qua redirect trên `fetchSocialPageMetadata` (`server/routes/youtubeRoutes.ts`)**:
   - *Khắc phục*: Bổ sung `isAllowedSocialMetadataUrl` + chuyển hướng thủ công kiểm tra lại đích.

---

## 3. Rủi ro bảo mật còn lại & Khuyến nghị trước khi mở rộng SaaS

1. **Rủi ro cấu hình `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` (`server/middleware/authAndRateLimitMiddleware.ts`)**:
   - Hiện cho phép email test Preview trong môi trường phát triển khi `TEACHER_EMAIL_ALLOWLIST` trống. Khi triển khai Production hoặc thương mại hóa, cần khóa điều kiện chỉ kích hoạt khi `NODE_ENV !== 'production'` (hoặc thay hoàn toàn bằng bảng `organizations/{orgId}/members/{uid}` trong Firestore).
2. **Route `POST /api/hsk-exam/upload-chunk` (`server/routes/hskExamRoutes.ts:202`)**:
   - Route này không gắn `protectAiRoute` trực tiếp (dùng token phiên upload từ `HSK_UPLOAD_START_PATH` vốn có `protectAiRoute`). Cần rà soát định kỳ để bảo đảm kích thước payload mỗi chunk và tổng số chunk trên mỗi phiên upload luôn có giới hạn cứng chống cạn kiệt bộ nhớ/băng thông.
3. **Thiếu kiểm chứng `firestore.rules` trên Live Firestore Emulator**:
   - Bộ test cục bộ `FirestoreRulesLocalVerifier` chỉ mô phỏng lại logic rules bằng TypeScript — không thể phát hiện lỗi runtime đặc thù của CEL engine trên Firestore thật (ví dụ giới hạn 10 lần `get()`/`exists()` trên mỗi request). Bắt buộc chạy `firebase emulators:exec --only firestore "npm run test:rules"` trong GitHub Actions.
4. **Lệch schema `firebase-blueprint.json` vs `firestore.rules`**:
   - Entity `UserSrsRecord` trong `firebase-blueprint.json` còn ghi `rating`, `intervalLabel`, `inMistakeBook` trong khi `firestore.rules` dòng 346 chỉ cho phép `['wordId', 'hanzi', 'pinyin', 'meaning', 'learned', 'intervalDays', 'easeFactor', 'repetitions', 'dueAt', 'nextReviewAt', 'lastReviewedAt', 'updatedAt']` (khớp với `src/firebase.ts`). Cần đồng bộ lại `firebase-blueprint.json` để tránh kỹ sư mới ghi nhầm trường bị từ chối quyền.
5. **Thiếu lớp kiểm soát chi phí AI theo tenant & Audit Log**:
   - Hiện chỉ đếm số lượt gọi theo `uid`/`ngày` (`aiUsage`), chưa đếm **số token thực tế (input/output tokens)** hay chi phí ước tính theo USD (một lời gọi chấm 20 câu tự luận hoặc phân tích đề HSK PDF tốn gấp 30–50 lần một câu chat ngắn). Đây là hạng mục P0 khi chuyển sang mô hình SaaS trả phí.
