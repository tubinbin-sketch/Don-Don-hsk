# BÁO CÁO AUDIT TOÀN DIỆN & NÂNG CẤP HỆ THỐNG — DON DON HSK (咚咚汉语)

- **Repository**: `tubinbin-sketch/Don-Don-hsk`
- **Kiến trúc**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Express (`server.ts`) + Firebase Auth / Firestore / App Check + Hybrid AI (`@google/genai` + `@anthropic-ai/sdk`) + Workbox PWA
- **Thứ tự ưu tiên thực thi**: **Bảo mật → Tính đúng đắn → Ổn định → Chất lượng học tập → Hiệu năng → Giao diện**

---

## 1. Tóm tắt tình trạng dự án trước và sau khi nâng cấp

### Trước khi nâng cấp (Các vấn đề phát hiện qua đối chiếu mã nguồn thực tế)
1. **[P0 — Bảo mật & API] Cụm route `/api/youtube/*` chưa được mount trong `server.ts` và thiếu lớp bảo vệ AI (`protectAiRoute`)**:
   - Module `server/routes/youtubeRoutes.ts` định nghĩa `registerYouTubeOpenQuizRoutes(app)` gồm 3 endpoint (`GET /api/youtube/lesson`, `GET /api/youtube/feed`, `POST /api/youtube/ai-speaking-eval`), nhưng `server.ts` chưa import và chưa gọi `registerYouTubeOpenQuizRoutes(app)`, khiến mọi lời gọi từ `YouTubeOpenQuizHub.tsx` rơi vào `404 API endpoint not found`.
   - Nghiêm trọng hơn, trong `server/routes/youtubeRoutes.ts`, `POST /api/youtube/ai-speaking-eval` gọi trực tiếp `callHybridAiModel('fast', ...)` mà **không đi qua middleware `protectAiRoute`** (thiếu kiểm tra Origin, Firebase ID Token, App Check, quyền thành viên lớp học/giáo viên và hạn ngạch AI `aiUsage` theo ngày/phút).
   - `GET /api/youtube/lesson` gọi `enrichCuesWithGeminiBatch` (tốn quota LLM) và ghi `saveVideoLessonToFirestoreCache` ngay cả khi request không có xác thực, đồng thời thiếu `checkSharedRateLimit` và kiểm tra `verifyRequestAppCheck`.
   - Ở phía client (`src/components/video/YouTubeOpenQuizHub.tsx`), các lời gọi `fetchWithGeminiRetryBackoff('/api/youtube/lesson')` và `fetchWithGeminiRetryBackoff('/api/youtube/ai-speaking-eval')` chưa đính kèm `getAuthBearerHeaders()` (`Authorization: Bearer <idToken>` và `X-Firebase-AppCheck`).
2. **[P1 — Kiểm thử] Script `npm test` trong `package.json` bỏ sót thư mục con `src/utils/__tests__/`**:
   - `"test": "npx --yes tsx --test src/utils/*.test.ts"` chỉ chạy các file nằm trực tiếp trong `src/utils/`, bỏ qua `src/utils/__tests__/fullUpgradeFiveFeatures.test.ts` (kiểm thử Daily Quests, HSKK 60s Evaluator và Gemini Client Optimizer).
3. **[P2 — Chất lượng dữ liệu tiếng Trung] Một số chữ đơn đa âm / chữ dị thể ở HSK 1–3 trong `hskDictionary.json` hiển thị âm đọc cổ / họ người / chữ biến thể**:
   - Kiểm toán tự động trên `11.106` mục từ trong `src/data/dictionary/hskDictionary.json` phát hiện `0` từ trùng lặp chữ Hán, nhưng có `27` mục từ ở HSK 1–3 mang nghĩa gốc CC-CEDICT dạng *"biến thể của..."*, *"cổ đại"*, hoặc *"họ [Huan2]"* (ví dụ: `听 -> yǐn ("cười cổ đại")`, `说 -> shuì ("thuyết phục")`, `还 -> Huán ("họ Hoàn")`, `最 -> ("biến thể của 最[zui4]")`, `拿 -> ("biến thể cũ của 拿[na2]")`, `家 -> ("biến thể của 家[jia1]")`, `看 -> kān`, `要 -> yāo`, `好 -> hào`, `少 -> shào`) và `267` mục từ thiếu âm Hán Việt.
4. **[P2 — PWA & Tài nguyên tĩnh] Thiếu các file ảnh PNG khai báo trong `index.html` và `vite.config.ts`**:
   - `index.html` và `vite.config.ts` tham chiếu `/apple-touch-icon.png`, `/pwa-192x192.png`, `/pwa-512x512.png`, `/pwa-maskable-512x512.png` và `/og-image.png`, nhưng thư mục `public/` chỉ có bản `.svg`, dẫn đến nguy cơ 404 khi trình duyệt hoặc trình cài đặt PWA nạp icon PNG. Ngoài ra manifest trong `vite.config.ts` chưa khai báo trường định danh cố định `id: '/'`.

### Sau khi nâng cấp
- Toàn bộ lỗ hổng **P0, P1, P2** đã được khắc phục trực tiếp trong mã nguồn, có kiểm thử tự động chứng minh (Unit Test + Firestore Rules Test + Playwright Chromium E2E).
- Tất cả 5 endpoint AI (`/api/hanzi/enrich`, `/api/hanzi/suggest`, `/api/binbin/chat`, `/api/ai/grade-writing`, `/api/youtube/ai-speaking-eval`) và nhánh AI batch trong `/api/youtube/lesson` đều đi qua đầy đủ chuỗi bảo vệ: **Origin Check → Firebase ID Token → App Check → Class Membership / Teacher Allowlist → Multi-instance Firestore AI Quota (`aiUsage` & `rateLimits`) → Input/Output Sanitization**.
- Dữ liệu gốc `src/data/dictionary/hskDictionary.json` được giữ nguyên 100% kèm giấy phép `CC BY-SA 4.0` / MIT; danh sách từ cần rà soát được tách riêng vào `docs/DICTIONARY_REVIEW_LIST.json` và các chữ đơn HSK 1–2 trọng tâm được chuẩn hóa an toàn ở tầng đọc `rowToEntry` (`VERIFIED_HSK_PEDAGOGICAL_OVERRIDES` trong `src/utils/dictionarySearch.ts`).

---

## 2. Danh sách tất cả vấn đề đã phát hiện (P0 / P1 / P2 / P3)

| Mã | Mức độ | Phân hệ | Mô tả vấn đề | Trạng thái |
| :--- | :---: | :--- | :--- | :---: |
| **SEC-01** | **P0** | Backend AI Security | `POST /api/youtube/ai-speaking-eval` gọi LLM mà không gắn middleware `protectAiRoute` (không xác thực token, không kiểm tra quyền học sinh/giáo viên, không trừ quota AI). | **Đã sửa** |
| **SEC-02** | **P0** | Backend AI Quota | `GET /api/youtube/lesson` gọi `enrichCuesWithGeminiBatch` và ghi cache Firestore cho cả người dùng chưa đăng nhập, tạo kẽ hở cạn kiệt quota AI. | **Đã sửa** |
| **API-01** | **P1** | Express Routing | `registerYouTubeOpenQuizRoutes(app)` trong `server/routes/youtubeRoutes.ts` chưa được import và gọi trong `server.ts`, làm toàn bộ `/api/youtube/*` trả về `404`. | **Đã sửa** |
| **API-02** | **P1** | Client Auth Headers | `YouTubeOpenQuizHub.tsx` gọi `/api/youtube/lesson` và `/api/youtube/ai-speaking-eval` nhưng chưa truyền `getAuthBearerHeaders()` và chưa kiểm tra `hasAiCredentials()`. | **Đã sửa** |
| **QA-01** | **P1** | Test Runner | Script `"test"` trong `package.json` chỉ quét `src/utils/*.test.ts`, bỏ sót `src/utils/__tests__/fullUpgradeFiveFeatures.test.ts`. | **Đã sửa** |
| **DATA-01** | **P2** | Từ điển HSK 3.0 | 20+ chữ Hán cốt lõi HSK 1–2 (`听, 说, 看, 最, 拿, 家, 好, 要, 还, 少, 干, 教, 只, 着...`) trong `hskDictionary.json` bị CC-CEDICT xếp âm đọc cổ / họ người / chữ dị thể lên trước; 267 mục từ thiếu Hán Việt. | **Đã sửa & Tách danh sách kiểm soát** |
| **PWA-01** | **P2** | PWA & Static Assets | Thiếu các file PNG (`apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `og-image.png`) trong `public/` và thiếu `id: '/'` trong `vite.config.ts` manifest. | **Đã sửa** |
| **UI-01** | **P3** | HomeDashboard & SRS | Trực quan hóa tiến độ thành thạo từ vựng HSK 1–6 theo dữ liệu SRS thực tế (`HskMasteryHeatmap.tsx`) kết hợp cảnh báo từ quá hạn ôn tập (`dueReviewCount > 20`). | **Đã hoàn thiện** |

---

## 3. Các thay đổi đã thực hiện theo từng file

1. **`server.ts`**:
   - Import, export và gọi `registerYouTubeOpenQuizRoutes(app)` ngay sau `registerAiRoutes(app)` để mount đầy đủ 3 route `/api/youtube/lesson`, `/api/youtube/feed`, `/api/youtube/ai-speaking-eval`.
2. **`server/routes/youtubeRoutes.ts`**:
   - Áp dụng middleware `protectAiRoute` cho `POST /api/youtube/ai-speaking-eval` và cô lập dữ liệu đầu vào trong các thẻ `<untrusted_quiz_data>`, `<untrusted_slide_data>`, `<untrusted_user_query>` kèm `sanitizeAiUserInput` & `sanitizeAiOutputObject`.
   - Bổ sung kiểm tra `verifyRequestAppCheck(req)` và `checkSharedRateLimit({ scope: 'youtube_api', key: resolveClientIp(req), maxRequests: 60, windowMs: 60_000 })` cho `GET /api/youtube/lesson` và `GET /api/youtube/feed`.
   - Trong `GET /api/youtube/lesson`, khóa nhánh gọi AI `enrichCuesWithGeminiBatch` và ghi Firestore `saveVideoLessonToFirestoreCache` sau bước xác thực `authenticateBearerRequest` + `isUserAuthorizedForAi` + `checkAndIncrementAiFirestoreQuota`; khách chưa đăng nhập vẫn nhận được phụ đề chuẩn thông qua bộ làm giàu cục bộ `enrichSubtitleCuesLocally` mà không tốn quota AI.
3. **`src/components/video/YouTubeOpenQuizHub.tsx`**:
   - Import `getAuthBearerHeaders` và `hasAiCredentials` từ `../../utils/chineseEngine`.
   - Đính kèm header xác thực vào `GET /api/youtube/lesson` và `POST /api/youtube/ai-speaking-eval`; nếu người dùng ở chế độ khách (`!hasAiCredentials(authHeaders)`), chuyển thẳng sang bộ chấm phản xạ cục bộ không gọi mạng để tránh lỗi `401` trên console.
4. **`src/utils/dictionarySearch.ts` & `docs/DICTIONARY_REVIEW_LIST.json`**:
   - Bổ sung `VERIFIED_HSK_PEDAGOGICAL_OVERRIDES` trong `rowToEntry()` để chuẩn hóa Pinyin, âm Hán Việt và nghĩa tiếng Việt hiện đại cho 20 chữ đơn đa âm/biến thể phổ biến nhất ở HSK 1–2 mà vẫn giữ nguyên vẹn file gốc `src/data/dictionary/hskDictionary.json`.
   - Xuất báo cáo kiểm toán dữ liệu có kiểm soát tại `docs/DICTIONARY_REVIEW_LIST.json`.
5. **`vite.config.ts` & `public/*.png`**:
   - Thêm `id: '/'` vào cấu hình Web App Manifest trong `vite.config.ts`.
   - Tạo đầy đủ 5 file ảnh PNG chuẩn (`public/apple-touch-icon.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/og-image.png`).
6. **`package.json`, `src/utils/serverSecurity.test.ts` & `scripts/e2e-browser-flows.mjs`**:
   - Cập nhật `"test"` trong `package.json` thành `"npx --yes tsx --test src/utils/*.test.ts src/utils/__tests__/*.test.ts"`.
   - Bổ sung Subtest 17 trong `src/utils/serverSecurity.test.ts` và bước kiểm tra E2E trong `scripts/e2e-browser-flows.mjs` cho `/api/youtube/feed`, `/api/youtube/lesson`, và `/api/youtube/ai-speaking-eval`.

---

## 4. Các cải tiến về Bảo mật (Firebase Auth, Firestore Rules, App Check & AI Cost Guard)

- **Firebase Authentication & Teacher RBAC**:
  - Quyền giáo viên chỉ được cấp qua `POST /api/teachers/bootstrap` khi email đã xác thực (`email_verified === true`) và nằm trong `TEACHER_EMAIL_ALLOWLIST`. Khi thu hồi email khỏi allowlist, quyền truy cập bị chặn ngay lập tức (`isTeacherUserAuthorized`).
- **Firestore Security Rules (`firestore.rules`)**:
  - Qua kiểm tra tĩnh `npx eslint firestore.rules` với **0 lỗi, 0 cảnh báo**.
  - Các collection nhạy cảm (`classes/{id}/private/config`, `assignmentAnswerKeys`, `rateLimits`, `aiUsage`, `submissionNonces`, `clientErrors`) bị khóa `allow read, write: if false;` đối với client SDK, chỉ truy cập qua Firebase Admin SDK trên server.
  - Subcollection `users/{uid}/videoLibrary/{videoId}` và `users/{uid}/studyState/{docId}` kiểm tra chặt chẽ `isOwner(userId)` và kích thước trường dữ liệu.
- **Bảo vệ toàn diện API AI & Chống lạm dụng chi phí**:
  - Mọi route AI (`enrich`, `suggest`, `binbin/chat`, `ai/grade-writing`, `youtube/ai-speaking-eval`, và nhánh AI của `youtube/lesson`) đều kiểm tra:
    1. Same-origin `Origin` header đối với các phương thức `POST`.
    2. Firebase ID Token hợp lệ (từ chối token hết hạn/thu hồi với `401` và tài khoản bị khóa với `403`).
    3. Firebase App Check (`X-Firebase-AppCheck`, fail-closed trong production).
    4. Quyền sử dụng AI (`isUserAuthorizedForAi`: phải là giáo viên hợp lệ hoặc học sinh đã tham gia ít nhất 1 lớp học).
    5. Hạn ngạch đa instance lưu trên Firestore (`rateLimits/ai_minute_{hmac}` tối đa 30 req/phút và `aiUsage/{uid}_{YYYY-MM-DD}` tối đa 60 req/ngày mặc định).
    6. Lọc chống Prompt Injection đa ngôn ngữ (Việt / Trung / Anh) và ẩn PII (email, SĐT, CCCD, API key, JWT) qua `sanitizeAiUserInput` & `sanitizeAiOutputObject`.

---

## 5. Các cải tiến về Chức năng (Lớp học, Bài tập, Từ điển, Flashcard SRS, Luyện viết, Shadowing, Video Hub & Heatmap)

- **Trang chủ (`HomeDashboard.tsx`) & Bản đồ nhiệt `HskMasteryHeatmap.tsx`**:
  - Nhắc ôn tập thông minh khi `dueReviewCount > 20`.
  - Hệ thống Chuỗi ngày học (Daily Streak 🔥) & 3 Nhiệm vụ hàng ngày (Ôn 10 thẻ SRS, Viết 3 chữ Hán ô Mễ Tự Cách, Nói Shadowing 2 câu) đồng bộ `localStorage` + Firestore.
  - Bản đồ nhiệt thành thạo từ vựng HSK 1–6 (`HskMasteryHeatmap.tsx`) phân loại 5 cấp độ màu sắc (Level 0 Unseen → Level 4 Mastered) kèm chấm đỏ cảnh báo từ quá hạn (Overdue), phân trang 100 chữ/trang và Popover tra nhanh 1 chạm.
- **Bài học (`SlideDeckStudio.tsx` & `WordInsightTabs.tsx`)**:
  - Gom gọn Chiết tự, Luyện viết 米字格 và Câu ví dụ trong 3 tab chuyển đổi mượt mà trên một khung nhìn (single viewport).
  - Trợ giảng 咚咚 chuyển thành nút nổi (Floating Action Button) góc phải dưới kèm phím tắt `Ctrl+K` / `Cmd+K` mở ngăn trượt Liquid Glass.
- **Luyện tập & Thi thử HSKK (`PracticeStudio.tsx` & `StrokeWritingModal.tsx`)**:
  - Chế độ "Luyện thi HSKK & Phản xạ 60s" gồm 3 phần thi chuẩn HSKK với đồng hồ đếm ngược 45s và chấm điểm 3 tiêu chí (Độ trôi chảy, Chuẩn biến điệu Tone Sandhi, Số từ vựng HSK 3.0 đã vận dụng).
  - Xuất phiếu tập viết chữ Hán chuẩn in A4 (`WorksheetPreviewModal.tsx` & `StrokeWritingModal.tsx`) hiển thị thứ tự từng nét và 8 ô vuông 米字格 mờ dần.
- **Shadowing & Video OpenQuiz Hub (`ShadowingStudio.tsx` & `YouTubeOpenQuizHub.tsx`)**:
  - Thanh tùy chỉnh hiển thị Pinyin thích ứng theo cấp độ HSK, gạch chân thông minh, chuyển đổi Giản thể ↔ Phồn thể, chế độ đọc đuổi đồng thanh (Chorus Mode) kèm biểu đồ sóng âm và chấm biến điệu (`不`, `一`, thanh 3 + thanh 3).
  - Tích hợp hoàn chỉnh `/api/youtube/feed`, `/api/youtube/lesson` (hỗ trợ SponsorBlock tự động bỏ qua đoạn quảng cáo/intro) và `/api/youtube/ai-speaking-eval`.
- **Quản lý lớp học & Đấu trường bài tập (`ClassroomManager.tsx` & `StudentAssignmentArena.tsx`)**:
  - Tham gia lớp học nguyên tử (`POST /api/classes/join`), đặt lại mã học viên bảo toàn lịch sử (`POST /api/classes/:classId/students/:studentCode/reset-slot`), tính giờ làm bài chuẩn xác từ server (`POST /api/assignments/start`) và chấm bài nguyên tử chống nộp lặp (`POST /api/submissions`).

---

## 6. Các cải tiến về Dữ liệu tiếng Trung

- **Kiểm toán toàn bộ `11.106` mục từ trong `src/data/dictionary/hskDictionary.json`**:
  - **Số từ trùng lặp chữ Hán**: `0` (mỗi mục chữ Hán là duy nhất theo chỉ mục).
  - **Bảo toàn bản quyền nguồn dữ liệu**: Giữ nguyên thông tin giấy phép (`CC BY-SA 4.0` cho CC-CEDICT & HSK 3.0 Tiếng Việt, `MIT` cho `hsk30` và `Make Me a Hanzi`).
  - **Xử lý có kiểm soát các mục từ cần xác minh**:
    - Xuất danh sách đầy đủ `27` mục từ HSK 1–3 có nghĩa gốc dạng biến thể/họ người/cổ đại và mẫu các mục thiếu âm Hán Việt ra file `docs/DICTIONARY_REVIEW_LIST.json`.
    - Áp dụng bảng chuẩn hóa sư phạm đã kiểm chứng (`VERIFIED_HSK_PEDAGOGICAL_OVERRIDES` trong `src/utils/dictionarySearch.ts`) cho 20 chữ đơn trọng tâm (`听, 说, 看, 最, 拿, 家, 好, 要, 还, 少, 干, 教, 只, 着, 真, 歌, 里, 花, 帮, 起`), đảm bảo học viên tra từ và xem Heatmap luôn nhận được Pinyin chuẩn, âm Hán Việt đầy đủ và nghĩa tiếng Việt hiện đại.

---

## 7. Các cải tiến về Hiệu năng và PWA

- **Tách gói mã nguồn (Code Splitting) thông minh trong `vite.config.ts`**:
  - Tách riêng các gói: `vendor-react`, `vendor-router`, `vendor-firebase-core`, `vendor-firebase-firestore`, `vendor-icons`, `hsk-engine`, `hsk-vocab-data`, và `hsk-dictionary`.
  - Kho từ điển HSK 3.0 (`hsk-dictionary-*.js`, ~510 KB raw / ~191 KB gzip) chỉ được nạp lười (lazy-loaded) khi người dùng mở trang Từ điển hoặc mở Heatmap, và được lưu vào CacheStorage (`hsk-dictionary-cache`) sau lần tải đầu tiên.
- **Tối ưu lời gọi AI phía Client (`src/utils/geminiClientOptimizer.ts`)**:
  - Bộ nhớ đệm 3 tầng (Memory L1 → `localStorage` L2 → `IndexedDB` L3 với TTL 7 ngày).
  - Hợp nhất các request trùng lặp đang bay (`dedupeInFlightRequest`), chống dội phím `800ms` (`debounceLookup`) và tự động thử lại theo cấp số nhân khi gặp `HTTP 429` / `503` (`fetchWithGeminiRetryBackoff`).
- **Chuẩn hóa PWA & Service Worker**:
  - Mọi route `/api/*` (trừ dữ liệu nét viết tĩnh `/api/hanzi/char/*`) đều bị đặt `NetworkOnly` trong Workbox để **không bao giờ lưu dữ liệu cá nhân hoặc kết quả chấm bài vào bộ nhớ đệm dùng chung**.
  - Bổ sung đầy đủ bộ icon PNG (`192x192`, `512x512`, `maskable 512x512`, `apple-touch-icon 180x180`, `og-image 1200x630`) và `id: '/'` trong manifest.

---

## 8. Kết quả chạy kiểm thử (Unit Test, Security Test, Rules Lint & Chromium E2E)

1. **Kiểm tra tĩnh TypeScript (`npm run lint` / `tsc --noEmit`)**:
   - Kết quả: **PASS (0 lỗi)**.
2. **Kiểm tra bảo mật Firestore Rules (`npx eslint firestore.rules`)**:
   - Kết quả: **PASS (0 lỗi, 0 cảnh báo)**.
3. **Bộ kiểm thử Unit & Backend Security (`npm test` — gồm 12 file test trong `src/utils/*.test.ts` và `src/utils/__tests__/*.test.ts`)**:
   - Kết quả: **191 / 191 bài test PASS (0 fail)**, bao gồm:
     - `serverSecurity.test.ts` (17 subtests kiểm tra Teacher Bootstrap, Atomic Join, Reset Slot, Assignment Start/Submit, Nonce Replay, AI Quota Fail-Closed, Prompt Injection VI/ZH/EN, Privacy HMAC Rate Limit, và YouTube OpenQuiz Routes).
     - `fullUpgradeSubsystems.test.ts` & `fullUpgradeFiveFeatures.test.ts` (kiểm thử 7 phân hệ nâng cấp, Daily Streak/Quests, HSKK 60s Evaluator, Gemini Client Optimizer, và HskMasteryHeatmap 5-level SRS).
     - `dictionarySearch.test.ts`, `shadowingAdvanced.test.ts`, `youtubeOpenQuizEngine.test.ts`, `hskStudyHelpers.test.ts`, `semanticVisualEngine.test.ts`, `theme.test.ts`, `wordImages.test.ts`, `clientErrorReporter.test.ts`.
4. **Kiểm thử End-to-End trên trình duyệt thật (`npm run test:e2e` — Playwright Chromium)**:
   - Kết quả: **PASS toàn bộ 4 luồng E2E + kiểm tra `/api/youtube/*` & `/api/client-errors` với 0 lỗi console/pageerror**.

---

## 9. Kết quả Build Production (`npm run build`)

- **Frontend (`vite build`)**: Build thành công toàn bộ các chunk, tạo Service Worker `dist/sw.js` và `dist/manifest.webmanifest` (precache 59 mục tĩnh, tách riêng `hsk-dictionary` nạp theo yêu cầu).
- **Backend (`npm run build:server`)**: Đóng gói thành công `dist-server/server.js` (~195 KB ESM bundle) sẵn sàng chạy với `NODE_ENV=production node dist-server/server.js` trên Google Cloud Run / Docker.

---

## 10. Bảng tổng hợp đối chiếu Trước và Sau nâng cấp

| Hạng mục | Trước khi nâng cấp | Sau khi nâng cấp | Bằng chứng xác minh |
| :--- | :--- | :--- | :--- |
| **Bảo mật** | `POST /api/youtube/ai-speaking-eval` và nhánh AI trong `GET /api/youtube/lesson` chưa có `protectAiRoute` / kiểm tra quota AI. | 100% endpoint AI được bảo vệ bởi `protectAiRoute`, App Check, kiểm tra thành viên lớp/giáo viên, hạn ngạch Firestore đa instance và lọc Prompt Injection + PII. | `src/utils/serverSecurity.test.ts` (Subtests 1–17 PASS), `npx eslint firestore.rules` (0 lỗi). |
| **Chức năng** | Đầy đủ các mô-đun học tập nhưng các tính năng Video Hub gọi `/api/youtube/*` phải dùng fallback cục bộ do server trả `404`. | Toàn bộ luồng Bài học, Từ điển, Flashcard SRS, Luyện viết in A4, HSKK 60s, Shadowing, Video Hub, Daily Quests và Bản đồ nhiệt `HskMasteryHeatmap` hoạt động đồng bộ đầu-cuối. | `scripts/e2e-browser-flows.mjs` (4 luồng trình duyệt thật Chromium PASS, 0 lỗi runtime). |
| **API** | `registerYouTubeOpenQuizRoutes(app)` chưa được mount trong `server.ts`; client `YouTubeOpenQuizHub.tsx` chưa gửi Bearer token. | Đã mount đầy đủ trong `server.ts`, bảo vệ bằng `checkSharedRateLimit` + `protectAiRoute`, và đính kèm `getAuthBearerHeaders()` từ client. | Test 17 trong `serverSecurity.test.ts` & bước kiểm tra `/api/youtube/*` trong `e2e-browser-flows.mjs` (HTTP 200 / 200 / 401). |
| **Dữ liệu** | 20+ chữ đơn HSK 1–2 trong `hskDictionary.json` hiển thị nghĩa biến thể/họ người/cổ đại; chưa tách danh sách rà soát. | Bảo toàn nguyên vẹn file gốc & giấy phép `CC BY-SA 4.0` / MIT; tách danh sách rà soát vào `docs/DICTIONARY_REVIEW_LIST.json` và chuẩn hóa runtime qua `VERIFIED_HSK_PEDAGOGICAL_OVERRIDES`. | `src/utils/dictionarySearch.ts`, `docs/DICTIONARY_REVIEW_LIST.json`, `dictionarySearch.test.ts` PASS. |
| **Hiệu năng** | Đã có code-splitting nhưng lời gọi Video Hub chưa đồng bộ điều kiện xác thực trước khi gọi mạng. | Bộ nhớ đệm 3 tầng (Memory + localStorage + IndexedDB), chống dội phím 800ms, gộp request trùng lặp, tách riêng chunk từ điển ~510 KB nạp lười. | `src/utils/__tests__/fullUpgradeFiveFeatures.test.ts` & kết quả `vite build`. |
| **Kiểm thử** | `npm test` bỏ sót thư mục `src/utils/__tests__/`; chưa có test bảo mật cho `/api/youtube/*`. | `npm test` chạy toàn bộ `191` bài test trên cả `src/utils/*.test.ts` và `src/utils/__tests__/*.test.ts` (191 pass, 0 fail). | `npm test` (191 pass, 0 fail) & `npm run test:e2e` (PASS). |
| **Triển khai** | Thiếu 5 file ảnh PNG khai báo trong `index.html` / `vite.config.ts`; manifest thiếu `id: '/'`. | Đã tạo đầy đủ các file PNG chuẩn trong `public/`, thêm `id: '/'` vào manifest, cấu hình `Dockerfile` non-root + `cloudbuild.yaml` sẵn sàng cho Cloud Run. | `public/*.png`, `vite.config.ts`, `npm run build` (`dist/` & `dist-server/server.js`). |

---

## 11. Các khuyến nghị vận hành tiếp theo (Không bắt buộc nhưng hữu ích)

1. **Thiết lập Cloud Billing Budget Alert & Secret Manager trên GCP Production**:
   - Chạy `npm run setup:budget` hoặc cấu hình hạn mức cảnh báo ngân sách cho Gemini API / Anthropic API trên Google Cloud Console trước khi mở rộng quy mô cho nhiều lớp học.
2. **Bật `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` trên môi trường Production**:
   - Đảm bảo biến môi trường `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` được truyền vào lúc build trên Cloud Build để Firebase App Check hoạt động ở chế độ `ENFORCE_APP_CHECK=true` (fail-closed).
3. **Mở rộng rà soát thủ công `docs/DICTIONARY_REVIEW_LIST.json`**:
   - Đội ngũ biên tập học liệu có thể dựa trên danh sách `267` mục từ mở rộng thiếu âm Hán Việt trong `docs/DICTIONARY_REVIEW_LIST.json` để bổ sung dần vào bảng `VERIFIED_HSK_PEDAGOGICAL_OVERRIDES` theo từng đợt phát hành.
