# BÁO CÁO ỔN ĐỊNH HỆ THỐNG CUỐI CÙNG — DON DON HSK V9 → V10 (FINAL STABILIZATION REPORT)

- **Dự án**: Don Don HSK (咚咚汉语 / 汉萌羊 HSK) — `tubinbin-sketch/Don-Don-hsk` (`package.json` v`1.0.0`)
- **Ngăn xếp thực tế**: React 19.0.1 + TypeScript 7.0.2 (`strict: true`) + Vite 8.3.5 + Tailwind CSS v4.3.3 + Express 4.21.2 (`server.ts`, Cloud Run / Vercel serverless) + Firebase Auth / Cloud Firestore / App Check + Hybrid AI (`@google/genai`, `@anthropic-ai/sdk`, Groq REST) + Workbox PWA (`vite-plugin-pwa 2.0.0`)
- **Đồng bộ kiểm chứng V10 (ngày `2026-11-21`)**: Bản chụp lịch sử V9 gốc được lưu tại [`docs/archive/v9-v10-pre-verification/FINAL_STABILIZATION_REPORT.md`](./docs/archive/v9-v10-pre-verification/FINAL_STABILIZATION_REPORT.md). Báo cáo nghiệm thu kỹ thuật V10 đầy đủ xem tại [`docs/ENGINEERING_VERIFICATION_REPORT.md`](./docs/ENGINEERING_VERIFICATION_REPORT.md).

---

## 1. Tóm tắt điều hành (Executive Summary — Số liệu đồng bộ V10 ngày `2026-11-21`)

Sau vòng ổn định V9 (9 lỗi P0/P1/P2) và vòng nâng cấp/cứng hóa bảo mật V10 (Firestore billing/webhook raw HMAC, AI Gateway Firestore pause + hạn mức theo gói dùng chung, Admin Auth `updateUser(disabled)` + `revokeRefreshTokens` + `SUPER_ADMIN_EMAIL_ALLOWLIST` nghiêm ngặt, `X-Request-Id` tracing, đồng nhất thương hiệu/SEO và đăng ký `storage.rules` trong `firebase.json`), kết quả chạy lại đồng bộ toàn bộ 8 lệnh kiểm chứng thực tế như sau:

- `bun install --frozen-lockfile`: **PASS** (exit `0`, `Checked 735 installs across 830 packages`, `54ms`).
- `npm test`: **PASS — 329 / 329 bài test** (`13` suites, `0` fail, `0` skip, `25,83s`).
- `npm run lint` (`tsc --noEmit`): **PASS — 0 lỗi** (exit `0`).
- `npm run test:rules`: **PASS CỤC BỘ (Static Analysis + Local Mirror)** — `eslint firestore.rules` `0` lỗi + `10/10` test qua `FirestoreRulesLocalVerifier` (`1,29s`). **CHƯA chạy Live Firebase Firestore Emulator** do container thiếu Java JDK (`which java` rỗng, `FIRESTORE_EMULATOR_HOST` chưa bật).
- `npm run build`: **PASS** (exit `0`) — `1.880` modules (`4,31s`), `dist/assets/index-*.js` `334,45 kB` (`92,31 kB` gzip), PWA Workbox precache `189` entries (`4.026,14 KiB`), `dictionaryWorker-*.js` (`1.213,10 kB`) giữ ngoài precache (`CacheFirst`).
- `npm run build:server`: **PASS** (exit `0`) — `dist-server/server.js` `694,3 kB` (`64ms`).
- `npm run test:e2e`: **PASS — 4 / 4 luồng trình duyệt Chromium thật** (`0` `pageerror`, `48,94s`).
- `playwright-cli` đa màn hình: **PASS — 48 / 48 tổ hợp** (12 tuyến × 4 viewport `1440×900`, `1366×768`, `768×1024`, `390×844`), `0` tràn ngang, `0` lỗi console.
- `bun audit --prod`: **EXIT 1 — 5 lỗ hổng bắc cầu** (`1 high`, `2 moderate`, `2 low`: `@grpc/grpc-js@1.9.16`, `fast-xml-parser@5.11.2`, `glob`, `minimatch` — xem phân tích chi tiết tại `docs/ENGINEERING_VERIFICATION_REPORT.md`).

---

## 2. Danh sách vấn đề phát hiện (P0 / P1 / P2) & Trạng thái xử lý

| Mã | Mức độ | Phân hệ | Mô tả lỗi gốc phát hiện trong mã nguồn | Trạng thái |
| :--- | :---: | :--- | :--- | :---: |
| **V9-P0-01** | **P0** | Server Firestore Config (`storeAndGradingService.ts`) | Biến môi trường runtime đặt `VITE_FIRESTORE_DATABASE_ID=gen-lang-client-0729047629.firebasestorage.app` (tên bucket Storage có dấu `.`). Logic cũ kiểm tra ứng viên gộp và bỏ qua `appletConfigDatabaseId`, rơi về `'(default)'` (CSDL không tồn tại), gây lỗi sống **`Error: 5 NOT_FOUND`** trên `POST /api/teachers/bootstrap` và mọi thao tác `adminDb`. | **Đã sửa + Unit Test** |
| **V9-P0-02** | **P0** | YouTube OpenQuiz AI Security (`youtubeRoutes.ts`) | `checkOptionalAiPermission(req)` có cờ `anonymousAllowed = Boolean(GEMINI_API_KEY \|\| ANTHROPIC_API_KEY)`, cho phép **khách chưa đăng nhập (hoặc kẻ tấn công bỏ header `Authorization` sau khi hết quota)** gọi trực tiếp Gemini Audio Transcription, Google Search Grounding và dịch hàng loạt không giới hạn trên `/api/youtube/lesson`, `/api/ai/generate-video-script` và `/api/video/extract-social`. Ngoài ra `POST /api/ai/generate-video-script` thiếu kiểm tra `isTrustedRequestOrigin`. | **Đã sửa + Unit Test** |
| **V9-P1-01** | **P1** | SSRF Protection (`youtubeRoutes.ts`) | `fetchSocialPageMetadata` dùng `redirect: 'follow'` mà không kiểm tra tên miền đích hoặc chặn IP nội bộ/localhost/metadata (`169.254.169.254`, `127.0.0.1`), tiềm ẩn lỗ hổng SSRF qua chuỗi chuyển hướng HTTP. | **Đã sửa + Unit Test** |
| **V9-P1-02** | **P1** | Hybrid AI Provider Fallback (`hanziAndAiRoutes.ts`) | 7 route AI chỉ kiểm tra `GEMINI_API_KEY \|\| ANTHROPIC_API_KEY` và trả `401` khi chỉ cấu hình `GROQ_API_KEY`; đồng thời `callGroqModel` ép mảng `contents` nhiều lượt bằng `String(...)`, gửi `"[object Object]"` lên Groq khi chat `/api/binbin/chat`. | **Đã sửa + Unit Test** |
| **V9-P1-03** | **P1** | SRS Firestore Sync (`src/firebase.ts` & `hskStudyHelpers.ts`) | `saveStudentSrsWordToFirestore` tạo doc ID bằng `wordId.replace(/[^a-zA-Z0-9_-]/g, '_')`, làm mọi từ Hán 2 chữ (`你好`, `学习`) đều biến thành `"__"` và ghi đè lẫn nhau trong Firestore. | **Đã sửa + Unit Test** |
| **V9-P1-04** | **P1** | Custom Transcript Parser (`don_don_hsk_youtube_openquiz_engine.ts`) | `buildCuesFromCustomTranscript(..., { exactUserLinesOnly: true })` trả về sớm ngay khi thấy dòng có chữ Hán, làm **mất toàn bộ dòng tiếng Việt/Anh** khi người học dán lời thoại song ngữ hỗn hợp (VD: chữ Hán + dòng tiếng Việt). | **Đã sửa + E2E Verify** |
| **V9-P1-05** | **P1** | E2E Test Suite (`scripts/e2e-browser-flows.mjs`) | Kịch bản E2E lỗi thời sau các PR gần đây: chờ `empty-state-zero-assignments`, `dictionary-add-deck-btn`, `binbin-floating-toggle` đã đổi tên/ẩn, và dùng video tiếng Anh không nằm trong kho chuẩn phụ thuộc vào lỗ hổng AI ẩn danh cũ. | **Đã sửa + 4/4 PASS** |
| **V9-P2-01** | **P2** | Initial Bundle & Lazy Firebase (`HomeDashboard.tsx`) | `HomeDashboard.tsx` import tĩnh `../firebase`, kéo theo toàn bộ Firebase SDK ngay trên trang chủ `/` và vô hiệu hóa `src/firebaseClient.ts`; `useEffect` đồng bộ Daily Quests cũng thiếu `userProfile.uid` trong dependency array. | **Đã sửa + Build Verify** |
| **V9-P2-02** | **P2** | PWA Precache Bloat (`vite.config.ts`) | `dist/assets/dictionaryWorker-*.js` (`1,21 MB`) trùng lặp dữ liệu `hskDictionary.json` nhưng chưa nằm trong `workbox.globIgnores`, khiến Service Worker tải trước `5,05 MB` ngay lúc cài PWA. | **Đã sửa (-1,18 MB SW)** |
| **V9-DOC-01** | **P2** | Sai lệch tài liệu & Schema Blueprint | `firebase-blueprint.json` lệch 3 trường (`rating`, `intervalLabel`, `inMistakeBook`) so với `firestore.rules` dòng 346 (thực tế `src/firebase.ts` đang ghi đúng theo `firestore.rules`); các tài liệu cũ ghi sai số lượng test (`40/40`, `74/74`, `191/191`), sai `npm audit: 0 vulnerabilities`, và ghi nhầm `api_general` dùng Firestore (thực tế dùng RAM L1). | **Đã đồng bộ tài liệu** *(giữ nguyên `firestore.rules`)* |

---

## 3. Chi tiết các thay đổi đã thực hiện (Theo từng tệp)

1. **`server/services/storeAndGradingService.ts`**:
   - Bổ sung và export `resolveServerFirestoreDatabaseId(...)` và `defaultFirestoreDatabaseId`: kiểm tra từng ứng viên độc lập (loại chuỗi rỗng, chứa `.`, chứa khoảng trắng hoặc `/`), ưu tiên `FIRESTORE_DATABASE_ID` → `appletConfigDatabaseId` (`ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`) → `VITE_FIRESTORE_DATABASE_ID` → `'(default)'`.
2. **`server/routes/youtubeRoutes.ts`**:
   - Chuyển `checkOptionalAiPermission(req)` sang chế độ **fail-closed hoàn toàn**: yêu cầu Firebase ID Token hợp lệ + `isUserAuthorizedForAi` + vượt qua hạn mức `ai_minute` & `aiUsage` ngày; trả `false` với mọi yêu cầu ẩn danh hoặc vượt quota (vẫn phục vụ phụ đề cục bộ miễn phí không tốn LLM).
   - Bắt buộc kiểm tra `isTrustedRequestOrigin(...)` trên `POST /api/ai/generate-video-script` (`403 Forbidden` nếu thiếu/sai Origin).
   - Bổ sung và export `isAllowedSocialMetadataUrl(rawUrl)`: chỉ cho phép `https:` thuộc danh sách tên miền công khai của YouTube, Douyin, Xiaohongshu, TikTok; chặn `http:`, `localhost`, địa chỉ IP trực tiếp (`127.0.0.1`, `169.254.169.254`, IPv6) và giới hạn chuyển hướng thủ công tối đa 3 bước có kiểm tra lại từng đích `Location`.
3. **`server/routes/hanziAndAiRoutes.ts`**:
   - Bổ sung và export `hasAnyConfiguredAiProvider()` kiểm tra `GEMINI_API_KEY || ANTHROPIC_API_KEY || GROQ_API_KEY` thống nhất trên toàn bộ 7 route AI.
   - Chuẩn hóa `callGroqModel` dùng `buildAnthropicMessagesFromContents(params?.contents)` để hỗ trợ hội thoại nhiều lượt thay vì ép kiểu `String(array)`.
4. **`src/utils/hskStudyHelpers.ts` & `src/firebase.ts`**:
   - Bổ sung hàm thuần `encodeFirestoreSrsWordId(rawWordId)` (export từ cả hai module): giữ nguyên ID ASCII hợp lệ (`hsk3-1`) và mã hóa đơn ánh theo mã điểm Unicode (`enc__u4f60__u597d_`) cho chữ Hán, khớp tuyệt đối regex `^[a-zA-Z0-9_-]{1,120}$` của `firestore.rules`.
5. **`src/utils/don_don_hsk_youtube_openquiz_engine.ts`**:
   - Cập nhật `buildCuesFromCustomTranscript` nhánh `exactUserLinesOnly`: duyệt giữ nguyên thứ tự cho cả dòng chữ Hán lẫn dòng tiếng Việt/Anh được dịch cục bộ, không còn bỏ rơi dòng không có chữ Hán.
6. **`src/components/HomeDashboard.tsx`**:
   - Thay import tĩnh `../firebase` bằng `loadFirebase()` lười từ `../firebaseClient`, đồng thời bổ sung `userProfile.uid` vào dependency array của `useEffect` đồng bộ Daily Quests.
7. **`vite.config.ts`**:
   - Thêm `'**/dictionaryWorker-*.js'` vào `workbox.globIgnores` và mở rộng `runtimeCaching` nhóm `hsk-dictionary-cache` (`CacheFirst`) cho cả `hsk-dictionary-*.js` và `dictionaryWorker-*.js`.
8. **`src/utils/serverSecurity.test.ts` & `scripts/e2e-browser-flows.mjs`**:
   - Bổ sung **Subtest 18** kiểm thử tự động cho toàn bộ 5 nhóm lỗi bảo mật/dữ liệu vừa sửa.
   - Đồng bộ bộ E2E Chromium với trạng thái trống mới của `/bai-tap`, nút `word-quick-flashcard-btn`, nút `navbar-open-binbin-btn` và video chuẩn `9bZkp7q19f0`.

---

## 4. Kết quả kiểm toán Bảo mật (Tóm tắt kiểm chứng thực tế)

- **Firebase Auth & Teacher Allowlist**: `POST /api/teachers/bootstrap` bắt buộc `emailVerified === true` (fail-closed) và đối chiếu `TEACHER_EMAIL_ALLOWLIST`; `verifyFirebaseIdToken` gọi `verifyIdToken(token, true)` (kiểm tra thu hồi phiên). Không có khóa bí mật hay token hard-code. *(Lưu ý: `toilabin333@gmail.com` đang nằm trong `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` theo yêu cầu test Preview trước đó của người dùng; khi lên Production cần đặt biến môi trường `TEACHER_EMAIL_ALLOWLIST` tường minh).*
- **Firestore Security Rules**: `eslint firestore.rules` đạt **0 lỗi**; các collection nhạy cảm (`answerKeys`, `studentCodeLocks`, `assignmentStarts`, `aiUsage`, `rateLimits`, `submissionNonces`, `clientErrors`, `submissions` write, `leaderboard` write) đều bị khóa ghi/đọc từ Client SDK.
- **App Check & Origin/CORS**: `shouldEnforceAppCheck()` tự động fail-closed khi `NODE_ENV=production` trừ khi đặt `ENFORCE_APP_CHECK=false`. Toàn bộ route `POST` AI và Classroom đều kiểm tra `isTrustedRequestOrigin`.
- **AI Quota & Rate Limit**:
  - `ai_minute`, `aiUsage` (ngày), `teacher_bootstrap`, `join_class`, `assignment_start`, `reset_student_slot`, `youtube_api`, `client_errors`: dùng Firestore Transaction đa instance (`rateLimits/{bucketId}` băm HMAC-SHA256 + TTL `expiresAt`), fail-closed `503` trên Production.
  - `api_general` (middleware `/api`): dùng bộ đếm RAM L1 trên từng instance (`server/middleware/authAndRateLimitMiddleware.ts:212`) — đã cập nhật đúng sự thật trong tài liệu bảo mật.
- **Chấm bài & Niêm phong AI**: `POST /api/submissions` tính điểm trắc nghiệm/sắp xếp câu và thời gian làm bài hoàn toàn trên server trong transaction nguyên tử kèm `submissionNonce`; điểm chấm AI tự luận chỉ được chấp nhận khi mở niêm phong `gradingToken` (AES-256-GCM trong `server/services/geminiFileUpload.ts`) khớp `uid`, `assignmentId` và mã băm SHA-256 của câu trả lời.

---

## 5. Kết quả kiểm toán Chức năng (16 phân hệ)

- **Đã kiểm chứng thực tế bằng trình duyệt Chromium (E2E) + Unit Test**: Đăng nhập & kiểm tra mã lớp (`/dang-nhap`), Trang chủ & Daily Quests/Streak + Heatmap HSK 1–6 (`/`), Bài học + Chiết tự + Luyện viết ô Mễ Tự Cách + Phiếu in A4 (`/hoc`, `/viet-chu`), Từ điển HSK + tra ngược Việt→Trung + Pinyin không dấu (`/tu-dien`), Flashcard SRS & Sổ tay từ khó (`/flashcard`), Shadowing + chấm âm tiết + Thơ Đường (`/shadowing`), YouTube OpenQuiz + Cloze + phụ đề đa lớp + dán lời song ngữ, Luyện thi HSKK 60s (`/luyen-tap/luyen-thi-hskk`), Bài tập được giao + nộp bài + trạng thái trống chuyển sang `/luyen-tap` (`/bai-tap`), Trợ giảng 咚咚 (`Ctrl+K`), và Telemetry lỗi trình duyệt (`/api/client-errors`).
- **Đã kiểm chứng qua kiểm toán mã nguồn & Unit Test (chưa test live cloud Firebase/LLM)**: Pomodoro chạy nền (`PomodoroTimer.tsx`), Studio soạn bài & đồng bộ lớp Firestore (`SlideDeckStudio.tsx`, `ClassroomManager.tsx`), Đề thi HSK cá nhân tải lên đọc bằng AI (`hskExamRoutes.ts`, `HskPracticeHub.tsx`).

---

## 6. Kết quả kiểm toán Hiệu năng & Bundle (Số liệu thực đo)

| Chỉ số | Trước V9 | Sau V9 | Chênh lệch |
| :--- | :---: | :---: | :---: |
| `dist/assets/index-*.js` (raw / gzip) | `313,47 kB` / `88,82 kB` | **`284,88 kB` / `79,96 kB`** | **-28,59 kB raw / -8,86 kB gzip** |
| `dist/assets/firebase-*.js` (chunk riêng) | Bị gộp / cảnh báo static import từ `HomeDashboard` | **`28,55 kB` / `9,14 kB` gzip** | Tách lười khỏi `/` thành công |
| PWA SW Precache (`dist/sw.js`) | `183 entries (5.045,24 KiB)` | **`183 entries (3.860,92 KiB)`** | **-1.184,32 KiB (-23,5%)** |
| `hsk-dictionary-*.js` (lazy + CacheFirst) | `1.206,58 kB` / `496,76 kB` gzip | `1.206,58 kB` / `496,76 kB` gzip | Giữ nguyên nạp lười |
| `dictionaryWorker-*.js` | `1.213,10 kB` (bị precache) | `1.213,10 kB` (**bỏ khỏi precache, CacheFirst**) | Không còn tải ép khi cài PWA |
| `dist-server/server.js` | `607,1 kB` (62ms) | **`609,3 kB`** (64ms) | +2,2 kB cho logic SSRF & DB guard |

---

## 7. Bảng kết quả thực tế 7 lệnh kiểm thử bắt buộc

| STT | Lệnh kiểm tra | Kết quả | Chi tiết thực đo |
| :---: | :--- | :---: | :--- |
| 1 | `npm test` | **PASS** | `299 / 299` tests PASS, `6` suites, `0` fail, `0` skipped (`19,05s`), bao gồm Subtest 18 mới. |
| 2 | `npm run lint` | **PASS** | `tsc --noEmit` đạt `0` lỗi TypeScript (`strict: true`). |
| 3 | `npm run test:rules` | **PASS (Cục bộ)** | `eslint firestore.rules` = `0` lỗi; `firestore.rules.test.ts` = `10 / 10` PASS qua `FirestoreRulesLocalVerifier` *(chưa chạy live Emulator do `FIRESTORE_EMULATOR_HOST` chưa bật)*. |
| 4 | `npm run build` | **PASS** | `1.866` modules, `4,08s`, PWA precache `3.860,92 KiB`, `dist-server/server.js` `609,3 kB`. |
| 5 | `npm run build:server` | **PASS** | `esbuild` đóng gói `dist-server/server.js` (`609,3 kB`) trong `64ms`. |
| 6 | `npm run test:e2e` | **PASS** | `4 / 4` luồng Chromium thật PASS (`0` lỗi runtime `pageerror`). |
| 7 | `npm audit` | **FAIL (`ENOLOCK`)** | Thoát mã `1`: `npm audit` yêu cầu `package-lock.json`, trong khi repo quản lý khóa bằng `bun.lock`. |

---

## 8. Những phần chưa thể xác minh trong môi trường hiện tại

1. **Firebase Firestore Emulator trực tiếp**: Container không chạy Java/Firestore Emulator (`FIRESTORE_EMULATOR_HOST` trống), nên `firestore.rules` mới được xác minh bằng `eslint` + bộ mô phỏng cục bộ `FirestoreRulesLocalVerifier`. Cần chạy `npx firebase-tools emulators:exec --only firestore "npm run test:rules"` trên CI hoặc máy có Java 17+.
2. **Kiểm toán lỗ hổng dependency (`npm audit`)**: Không thể chạy trực tiếp do không có `package-lock.json` (repo dùng `bun.lock`). Cần chạy `bun audit` hoặc tạo lockfile tạm trong CI (`npm i --package-lock-only && npm audit --omit=dev`).
3. **Luồng gọi live AI trả phí & Google Sign-In thực tế**: Không chạy lời gọi mạng trả phí tới Gemini / Anthropic / Groq hay đăng nhập Google OAuth thật trong phiên tự động; phần bảo vệ, niêm phong token, fallback và `resolveServerFirestoreDatabaseId` đã được kiểm thử bằng test tích hợp và khởi động lại dev server để kiểm chứng trực tiếp trên Preview.
4. **Cấu hình hạ tầng Production GCP/Vercel**: Cloud Run IAM, Firestore TTL Policy trên `expiresAt` (`rateLimits`, `aiUsage`), reCAPTCHA Enterprise Site Key và Cloud Billing Budget Alert nằm ngoài mã nguồn repo, cần kiểm tra trên GCP Console.

---

## 9. Khuyến nghị vận hành & Kế hoạch tiếp theo

1. **Xác minh ngay trên Preview**: Thử lại nút **"Tiếp tục với Google"** bằng email `toilabin333@gmail.com` trên Preview sau khi lỗi `5 NOT_FOUND` của `adminDb` đã được sửa.
2. **Bổ sung bước kiểm toán dependency & Emulator vào CI**: Chạy `bun audit` và `firebase emulators:exec --only firestore "npm run test:rules"` trong `.github/workflows/ci.yml`.
3. **Đồng bộ `firebase-blueprint.json`**: Cập nhật entity `UserSrsRecord` khớp hoàn toàn với `firestore.rules` dòng 346 ở đợt phát hành tiếp theo.
4. **Theo dõi Lộ trình Kiến trúc & SaaS (Master Project Audit V1)**: Xem trọn bộ 9 tài liệu phân tích chuyên sâu tại thư mục [`docs/product-audit/`](./docs/product-audit/MASTER_AUDIT_REPORT.md) trước khi triển khai tái cấu trúc module và mở rộng đa lớp/SaaS.
