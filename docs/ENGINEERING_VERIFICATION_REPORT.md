# BÁO CÁO NGHIỆM THU KỸ THUẬT & CỨNG HÓA PHÁT HÀNH — DON DON HSK V10 (`ENGINEERING_VERIFICATION_REPORT`)

- **Dự án**: DonDon HSK (`汉萌羊 HSK` / `咚咚汉语`) — `tubinbin-sketch/Don-Don-hsk` (`package.json` v`1.0.0`)
- **Ngày nghiệm thu**: `2026-11-21` (Môi trường workspace container Linux; không có `.git` trong `/app/applet`, đối chiếu theo mã nguồn thực tế tại thời điểm kiểm chứng)
- **Nguyên tắc nghiệm thu**: Đọc mã nguồn thật, chạy lại toàn bộ lệnh kiểm thử trong cùng một lượt chạy, phân biệt rõ Static Analysis / Local Mirror / Live Emulator / Staging / Production, không bịa số liệu, không tuyên bố PASS cho hạng mục chưa chạy được.
- **Kết luận tổng thể (Release Gate)**: **CONDITIONAL GO** — Mã nguồn và toàn bộ kiểm thử tự động/trình duyệt trong sandbox đạt chuẩn; chỉ được phép phát hành sau khi chủ sở hữu hoàn tất các điều kiện hạ tầng & bảo mật Production nêu tại Mục 11–12.

---

## 1. Tóm tắt điều hành (Executive Summary)

Qua vòng nghiệm thu kỹ thuật V10, chúng tôi đã:
1. Đối chiếu **10 tài liệu báo cáo cũ**, phát hiện **8 nhóm sai lệch số liệu và tuyên bố chưa đúng thực tế mã nguồn** (299 vs 322 tests, số suite, bundle/precache size, việc ghi "PASS" `test:rules` nhưng thực chất là Local Mirror, việc thanh toán/tạm dừng AI trước đó vẫn dùng `Map`/`Set` RAM, và quyền Admin khóa tài khoản/thu hồi giáo viên trước đó chưa gọi Firebase Admin Auth).
2. Khắc phục tận gốc **toàn bộ các lỗi bảo mật & dữ liệu P0/P1** (Thanh toán Firestore transactional + raw Buffer HMAC; AI Gateway routing thống nhất + Firestore provider pause cache 30s + hạn mức theo gói dùng chung; Admin Auth `updateUser(disabled)` + `revokeRefreshTokens` + xóa claim `role: null` bảo toàn claim khác + khóa `SUPER_ADMIN_EMAIL_ALLOWLIST` nghiêm ngặt; `X-Request-Id` tracing; đồng nhất thương hiệu/SEO; đăng ký `storage.rules` vào `firebase.json`).
3. Chạy lại đồng bộ toàn bộ 8 lệnh kiểm tra và 48 tổ hợp kiểm định trình duyệt (`playwright-cli`), đồng thời lưu trữ lịch sử báo cáo cũ vào `docs/archive/v9-v10-pre-verification/` và đồng bộ 5 báo cáo lõi về cùng một bộ số liệu thực đo duy nhất (`329/329` tests, `13` suites, `0` lỗi lint, `4/4` E2E, `48/48` responsive checks).

---

## 2. Đối chiếu Tài liệu & Các điểm Không đồng nhất đã Phát hiện

| Hạng mục đối chiếu | Báo cáo cũ (V9 vs V10 trước nghiệm thu) | Sự thật trong mã nguồn / kết quả thực đo (`2026-11-21`) | Xử lý |
| :--- | :--- | :--- | :--- |
| Tổng số test & số suites | `FINAL_STABILIZATION_REPORT.md` / `MASTER_AUDIT_REPORT.md` / `FINAL_SECURITY_REVIEW.md` ghi **299/299 (6 suites)**; `PRODUCTION_READINESS_REPORT.md` / `FINAL_RELEASE_CHECKLIST.md` ghi **322/322 (12 suites)** | Sau bổ sung regression test V10: **329 / 329 tests, 13 suites, 0 fail, 0 skip (`25,83s`)** | Đã lưu bản cũ vào `docs/archive/` và đồng bộ tất cả về **329/329 (13 suites)** |
| Số lượng E2E tests | Thống nhất **4/4 luồng**, nhưng khác thời lượng | Thực đo `2026-11-21`: **4 / 4 luồng Chromium thật PASS (`48,94s`)**, `0` `pageerror` | Đã đồng bộ |
| Kết quả Firestore Rules | `FINAL_RELEASE_CHECKLIST.md` & `PRODUCTION_READINESS_REPORT.md` ghi bảng `PASS` mà không nêu rõ chỉ chạy Local Mirror | Thực tế container **không có Java JDK (`which java` rỗng)** nên chỉ chạy `eslint` + `FirestoreRulesLocalVerifier` (`10/10`), **KHÔNG phải Live Firebase Emulator** | Đã ghi nhãn rõ **PASS CỤC BỘ (CHƯA EMULATOR)** ở mọi tài liệu |
| Bundle & PWA Precache size | V9 ghi `index-*.js` `284,88 kB` (`79,96 kB` gzip), precache `183 entries (3.860,92 KiB)`, server `609,3 kB`; V10 cũ ghi precache `189 entries (4.025,95 KiB)`, server `674,9 kB` | Thực đo `2026-11-21`: `index-*.js` **`334,45 kB` (`92,31 kB` gzip)**, precache **`189 entries (4.026,14 KiB)`**, `dist-server/server.js` **`694,3 kB` (`64ms`)** | Đã đồng bộ số liệu mới nhất |
| Dependency vulnerabilities | Tài liệu V9 chỉ ghi `npm audit` lỗi `ENOLOCK`; `PRODUCTION_READINESS_REPORT.md` dẫn liên kết `SECURITY_FINAL_REPORT.md` (không tồn tại) | `bun audit --prod` chạy thật trả exit `1`: **5 lỗ hổng bắc cầu** (`1 high`, `2 moderate`, `2 low`) | Đã ghi chi tiết tại Mục 6 & sửa liên kết hỏng |
| Tuyên bố `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` | `FINAL_STABILIZATION_REPORT.md` dòng 69 ghi có `toilabin333@gmail.com` hard-code; `FINAL_SECURITY_REVIEW.md` ghi không có email hard-code | Kiểm tra thực tế `authAndRateLimitMiddleware.ts:403`: **không có email hard-code** (`TEACHER_EMAIL_ALLOWLIST` rỗng -> `[]`) | Đã sửa tài liệu khớp mã nguồn |
| Thanh toán & AI Gateway thực tế | `SAAS_COMMERCIALIZATION_REPORT.md` & `AI_IMPLEMENTATION_REPORT.md` mô tả hoạt động đa instance & raw webhook | Trước bản vá V10, thanh toán lưu `Map` RAM + HMAC trên `JSON.stringify(req.body)`; `callHybridAiModel` đi vòng khỏi `executeAiGatewayCall` và pause lưu `Set` RAM | **Đã sửa tận gốc (P0/P1)** + test hồi quy |
| Admin khóa tài khoản / Super Admin claim | `SUPER_ADMIN_REPORT.md` cho phép custom claim `super_admin` vượt allowlist; khóa tài khoản chỉ ghi Firestore `locked: true` | **Đã sửa tận gốc (P0/P1)**: khóa tài khoản gọi `updateUser(disabled: true)` + `revokeRefreshTokens`; thu hồi GV xóa `role: null` + `revokeRefreshTokens`; Super Admin chỉ từ `SUPER_ADMIN_EMAIL_ALLOWLIST` | Đã sửa mã nguồn + test + đồng bộ tài liệu |

---

## 3. Kết quả Chạy lại Toàn bộ Lệnh Kiểm chứng (Cùng 1 lượt chạy `2026-11-21`)

| # | Lệnh thực tế | Exit code | Tổng / PASS / FAIL / SKIP | Thời gian | Ghi chú / Nguyên nhân |
| :---: | :--- | :---: | :--- | :---: | :--- |
| 1 | `bun install --frozen-lockfile` | `0` | `735` installs verified across `830` packages | `54ms` | Khớp tuyệt đối `bun.lock` (`no changes`). Repo dùng `bun.lock`, không dùng `package-lock.json`. |
| 2 | `npm run lint` (`tsc --noEmit`) | `0` | `0` lỗi TypeScript (`strict: true`) | `~10s` | Kiểm tra toàn bộ `src/` và `server/`. |
| 3 | `npm test` | `0` | **329** total / **329** PASS / **0** FAIL / **0** SKIP (`13` suites) | `25,83s` | Bao gồm toàn bộ suite V9 + Prompt 04–09 + các test hồi quy V10 (billing raw HMAC, AI gateway Firestore pause & plan quota, Admin Auth lifecycle, SEO manager). |
| 4 | `npm run test:rules` | `0` | `eslint firestore.rules`: `0` lỗi; `10/10` PASS (`0` FAIL, `0` SKIP) | `1,29s` | **CẢNH BÁO PHẠM VI**: Chạy `FirestoreRulesLocalVerifier` (mô phỏng JS cục bộ). **Không thể chạy Live Firebase Emulator** trong container do thiếu Java JDK (`which java` rỗng). |
| 5 | `npm run build` (`vite build && npm run build:server`) | `0` | `1.880` modules; Workbox `189` entries (`4.026,14 KiB`); server `694,3 kB` | `4,31s` + `64ms` | Cảnh báo chunk > 500 kB đến từ `hsk-dictionary-*.js` (`1.206,58 kB` lazy) và `dictionaryWorker-*.js` (`1.213,10 kB` ngoài precache). |
| 6 | `npm run build:server` | `0` | `dist-server/server.js` `694,3 kB` | `64ms` | Đóng gói ESM chuẩn cho Cloud Run (`node dist-server/server.js`). |
| 7 | `npm run test:e2e` | `0` | **4** total / **4** PASS / **0** FAIL / **0** SKIP | `48,94s` | Chạy Chromium headless thật trên `http://localhost:3000`, `0` `pageerror`. |
| 8 | `bun audit --prod` | `1` | **5 vulnerabilities** (`1 high`, `2 moderate`, `2 low`) | `~1s` | Lỗ hổng bắc cầu trong `bun.lock` — phân tích chi tiết ở Mục 6. |

---

## 4. Kiểm tra Tính năng Thực tế (13 Phân hệ Cốt lõi)

| # | Phân hệ | Entry point (UI) | API / Service / DB | Phân quyền & Bảo vệ | Trạng thái xác minh thực tế | Khoảng trống / Ghi chú |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Public Landing & SEO** | `/gioi-thieu`, `/huong-dan`, `/dieu-khoan`, `/chinh-sach-rieng-tu` (`PublicLandingPage.tsx`, `LegalAndGuidePages.tsx`) | Static + `seoManager.ts`, `robots.txt`, `sitemap.xml` | Public `index, follow`; CSP `0` inline script | **VERIFIED** (Unit + Browser 4 viewports) | `PublicLayout` hiển thị chữ `DonDon HSK`, `AppSidebar` & `<title>` hiển thị `汉萌羊 HSK` (tên song ngữ chủ đích, có `alternateName` trong JSON-LD). |
| 2 | **Authentication** | `/dang-nhap` (`AuthModal.tsx`) | `firebase.ts`, `authAndRateLimitMiddleware.ts`, `verifyIdToken(token, true)` | Fail-closed; chặn anonymous & unverified email ở route nhạy cảm | **PARTIAL** (Form validation + Token/Revocation Unit Test PASS; Google OAuth thật cần kiểm thử trên domain thật) | Không còn chế độ Demo mode giả. |
| 3 | **Learning Dashboard** | `/` (`HomeDashboard.tsx`) | `dashboardEngine.ts`, `hskStudyHelpers.ts`, Firestore `users/{uid}/srs` | Tự học cục bộ hoặc đồng bộ owner `uid` | **VERIFIED** (Unit + E2E + Mobile 390px) | Không số liệu ảo; hiển thị Daily Quests + Heatmap HSK 1–6 thật. |
| 4 | **HSK Content Engine** | `/hoc`, `/viet-chu`, `/tu-dien`, `/flashcard`, `/van-hoc`, `/shadowing`, `/luyen-tap` | `hskContentEngine.ts`, `public/dict/v2/`, `hanzi-writer-data`, `readingLibrary.ts`, `YouTubeOpenQuizHub.tsx` | Public / Auth cho AI mở rộng | **VERIFIED** (Unit + E2E 4/4 + Browser) | Từ điển `1,2 MB` vẫn còn tồn tại song song bản worker + main chunk (nợ kỹ thuật hiệu năng, đã tối ưu ngoài precache). |
| 5 | **AI Gateway** | Trợ giảng 咚咚 (`DonDonAssistant.tsx`), `/api/binbin/chat`, `/api/hanzi/enrich`, `/api/ai/*`, `/api/youtube/ai-speaking-eval` | `aiGatewayService.ts`, `geminiAiService.ts`, `hanziAndAiRoutes.ts`, `youtubeRoutes.ts`; Firestore `platformSettings/aiProviders`, `aiUsage/{uid}_{date}` | `protectAiRoute` (Origin + App Check + Bearer + Classroom/Teacher + Plan Quota) + Prompt Injection filter | **VERIFIED (Logic/Mocked LLM)** — Chưa gọi live trả phí tới Gemini/Anthropic/Groq trong sandbox | Đã sửa `callHybridAiModel` đi qua `executeAiGatewayCall` + pause lưu Firestore (cache 30s). |
| 6 | **Teacher Workspace** | `/giao-vien`, `/giao-vien/soan-bai` (`ClassroomManager.tsx`, `SlideDeckStudio.tsx`) | `teacherPlatformRoutes.ts`, `classroomRoutes.ts`; Firestore `teachers/{uid}`, `classes/*` | `isTeacherUserAuthorized` (allowlist hoặc Super Admin `approvedByEmail`) + kiểm tra `teacherUid` | **VERIFIED (API Integration + Unit)** — UI quản trị lớp với Firestore live cần UAT với tài khoản GV thật | Đã kiểm chứng chặn IDOR giáo viên chéo lớp (`403`). |
| 7 | **Classroom** | `/giao-vien/lop/:classId`, `/dang-nhap` (vào lớp bằng mã) | `POST /api/classes/join`, `reset-slot`, `notifications`, `archive`; Firestore `classes/*`, `joinCodes/*`, `studentCodeLocks/*` | Transaction nguyên tử chống race condition + cô lập thông báo cá nhân | **VERIFIED (API Integration + Unit)** | Kiểm thử đồng thời `Promise.all` xác nhận 1 `200`, 1 `409`. |
| 8 | **Assignment & Grading** | `/bai-tap` (`StudentAssignmentArena.tsx`) | `POST /api/assignments/start`, `POST /api/submissions`, `POST /api/ai/grade-assignment`, `/review`; Firestore `assignments/*`, `answerKeys/*`, `submissions/*`, `leaderboard/*` | Server-authoritative timer & grading; `answerKeys` khóa đọc từ client; `gradingToken` AES-256-GCM; `submissionNonce` | **VERIFIED (Unit + API Integration + E2E)** | Điểm AI chỉ là bản nháp niêm phong, giáo viên có quyền duyệt/ghi đè kèm `gradingHistory`. |
| 9 | **Super Admin** | `/admin` (`SuperAdminConsole.tsx`) | `adminRoutes.ts`, `adminAndAuditService.ts`; Firestore `platformUsers/*`, `adminAuditLogs/*`, `platformSettings/*` | Strictly `SUPER_ADMIN_EMAIL_ALLOWLIST` + `emailVerified === true` + non-anonymous; `ConfirmDialog` bắt buộc | **VERIFIED (Unit + API Integration + UI Access-Denied)** — Chưa UAT thao tác live với tài khoản Super Admin thật trên Staging | Đã sửa khóa tài khoản gọi `updateUser(disabled: true)` + `revokeRefreshTokens`, thu hồi GV xóa `role: null` bảo toàn claim khác. |
| 10 | **Subscription & Plans** | `/bang-gia` (`PricingPage`), `GET /api/plans`, `GET /api/subscriptions/me` | `saasRoutes.ts`, `saasBillingService.ts`; Firestore `subscriptions/{uid}` | Server-defined plan catalog; fail-closed auth trên `/me` | **VERIFIED (Unit + API + UI)** | UI minh bạch trạng thái chưa kích hoạt cổng thanh toán live; không có nút mua giả. |
| 11 | **Multi-Tenant** | Tầng dịch vụ & báo cáo Admin (`organizations`) | `assertTenantIsolation()` trong `saasBillingService.ts` | Kiểm tra ranh giới `organizationId` ở server | **PARTIAL (Service + Unit Test)** — Chưa có UI tự phục vụ quản trị trung tâm (Org Portal) riêng ngoài tổng quan Admin | Phù hợp cho giai đoạn hiện tại; cần làm rõ khi bán gói `center`. |
| 12 | **Payment Webhook** | `POST /api/payments/webhook` | `saasRoutes.ts` (`express.raw`) + `saasBillingService.ts`; Firestore `paymentEvents/{eventId}`, `subscriptions/{uid}` | HMAC-SHA256 trên **raw Buffer** (`timingSafeEqual`) + replay 5 phút + transactional idempotency | **VERIFIED (Unit + HTTP Integration)** — Chưa test webhook sandbox từ nhà cung cấp thật (PayOS/Stripe) | Fail-closed `503` khi thiếu `PAYMENT_WEBHOOK_SECRET`. |
| 13 | **PWA & Offline** | Service Worker (`dist/sw.js`), `manifest.webmanifest`, `Offline` | `vite-plugin-pwa 2.0.0`, Workbox `NetworkOnly` cho `/api/*`, `CacheFirst` cho từ điển | Không cache dữ liệu `/api/*` nhạy cảm trong SW | **PARTIAL (Build + Chromium)** — Chưa kiểm thử cài đặt thực tế trên iPhone Safari & Android Chrome | Precache `4.026,14 KiB` (`189` entries); nên tối ưu tiếp xuống `< 2 MiB` ở phase sau. |

---

## 5. Xác minh Bảo mật Firebase (Phân tách Rạch ròi Từng Cấp độ)

| Tầng kiểm chứng | Công cụ / Môi trường | Kết quả | Minh bạch phạm vi |
| :--- | :--- | :---: | :--- |
| **1. Phân tích tĩnh (Static Analysis)** | `eslint firestore.rules` (`@firebase/eslint-plugin-security-rules`) + đọc thủ công `firestore.rules` (405 dòng) & `storage.rules` (38 dòng) | **PASS (`0` lỗi)** | Đã xác nhận `default deny` (`match /{document=**} { allow read, write: if false; }`) ở cả hai tệp; `subscriptions`, `paymentEvents`, `platformSettings`, `platformUsers`, `adminAuditLogs`, `organizations`, `answerKeys`, `rateLimits`, `aiUsage`, `submissionNonces` bị khóa hoàn toàn với Client SDK. Đã sửa `firebase.json` bổ sung `"storage": { "rules": "storage.rules" }`. |
| **2. Bộ mô phỏng cục bộ (Local Mirror Tests)** | `npx tsx --test src/utils/firestore.rules.test.ts` (`FirestoreRulesLocalVerifier`) | **PASS (`10/10`)** | Mô phỏng lại predicate bằng JavaScript; có giá trị phát hiện lệch logic sớm nhưng **KHÔNG thay thế được engine đánh giá CEL thật của Firebase**. |
| **3. Live Firebase Firestore Emulator** | `firebase emulators:exec --only firestore` | **KHÔNG THỂ CHẠY (BLOCKED IN SANDBOX)** | Container thiếu Java JDK (`which java` rỗng). Đã cấu hình sẵn trong `.github/workflows/ci.yml` (Java 21 + `firebase-tools emulators:exec`), **bắt buộc xác nhận xanh trên GitHub Actions CI trước khi phát hành**. |
| **4. Staging / Production Firebase Project** | `gen-lang-client-0729047629` (`ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`) | **CHƯA KIỂM CHỨNG** | Chưa chạy `firebase deploy --only firestore:rules,storage` từ sandbox (không triển khai Production theo đúng phạm vi). |

---

## 6. Kiểm toán Bảo mật Phụ thuộc (`bun audit --prod`)

Lệnh thực thi: `bun audit --prod` — **Exit code `1`** — Phát hiện **5 lỗ hổng bắc cầu** (`1 high`, `2 moderate`, `2 low`). Không có lỗ hổng trực tiếp nào do code nội bộ viết ra; **không xóa gói và không override mù quáng** làm hỏng `bun.lock`:

| Gói bị cảnh báo | Mức độ | Phiên bản cài đặt / Khoảng ảnh hưởng | Chuỗi phụ thuộc (Parent chain) | Đánh giá rủi ro thực tế & Hướng xử lý an toàn |
| :--- | :---: | :--- | :--- | :--- |
| `@grpc/grpc-js` (`GHSA-m9gg-hp2v-232j`) | **HIGH** | `1.9.16` (ảnh hưởng `< 1.13.6`); nhánh server `firebase-admin` đang dùng `1.14.7` (đã vá) | `firebase > @firebase/firestore-compat > @firebase/firestore > @grpc/grpc-js` | Rủi ro trực tiếp trên production server **thấp** vì server dùng `firebase-admin` (`@grpc/grpc-js@1.14.7`, đã vá) và client trình duyệt không chạy Node gRPC server (`getAuthContext`). Tuy nhiên vẫn là cảnh báo `HIGH` trong chuỗi dependency — cần nâng cấp `firebase` lên bản vá tương thích hoặc kiểm thử loại bỏ nhánh `compat` trong PR riêng có CI đầy đủ. |
| `@grpc/grpc-js` (`GHSA-f596-whhp-79r4`) | **LOW** | `1.9.16` (`< 1.13.6`) | Như trên (`firebase-admin` đã ở `1.14.7`) | Chỉ ảnh hưởng gRPC server tự vận hành; giải quyết đồng thời khi nâng `firebase`. |
| `fast-xml-parser` (`GHSA-474x-hrwr-fgx4`) | **LOW** | `5.11.2` (`<= 5.11.2`) | `firebase-admin > @google-cloud/storage > fast-xml-parser` | App hiện không phân tích XML không tin cậy từ người dùng bằng `@google-cloud/storage`. Nâng cấp theo bản cập nhật `firebase-admin`/`@google-cloud/storage`. |
| `glob` (`GHSA-3g3m-2fjr-6pw4`) | **MODERATE** | `10.5.0`, `11.1.0` (`>=9.0.0 <=14.0.1`) | `vite-plugin-pwa > workbox-build > glob` và `firebase-admin > @google-cloud/firestore > google-gax > rimraf > glob` | Công cụ build-time / xóa file nội bộ, không nhận glob pattern từ input người dùng. Theo dõi bản vá từ `workbox-build` & `google-gax`. |
| `minimatch` (`GHSA-g3hv-75wg-m249`) | **MODERATE** | `5.1.9`, `9.0.9`, `10.2.6` (`>=7.0.0 <11.0.1`) | `eslint`, `@firebase/eslint-plugin-security-rules`, `vite-plugin-pwa > workbox-build > glob > minimatch`, `google-gax > rimraf > glob > minimatch` | Không có đường dẫn runtime nhận input người dùng vào `minimatch`. Bổ sung bước `bun audit --prod` vào `.github/workflows/ci.yml` để theo dõi tự động. |

---

## 7. Xác minh Nền tảng AI (`AI Gateway`)

- **Fallback & Circuit Breaker**: Đã xác minh bằng unit test (`aiGatewayService.test.ts`, `aiProviderFallback.test.ts`): tự động chuyển sang provider dự phòng khi lỗi/timeout; mở mạch sau 3 lỗi liên tiếp, hồi phục sau 60s; trả mã `504` chuẩn khi provider timeout.
- **Điều phối thống nhất**: Đã khắc phục lỗ hổng kiến trúc cũ — `callHybridAiModel` trong `hanziAndAiRoutes.ts` nay đi qua `executeAiGatewayCall`, giúp số liệu, circuit breaker và nút tạm dừng áp dụng thật cho toàn bộ tuyến AI.
- **Tạm dừng khẩn cấp đa instance**: Trạng thái tạm dừng provider được lưu bền vững trên Firestore (`platformSettings/aiProviders`) với bộ nhớ đệm tối đa `30s` (hỗ trợ nhiều instance Vercel / Cloud Run).
- **Hạn mức nguyên tử theo gói**: `resolveUserPlanAiDailyQuota` đọc gói đăng ký thật từ Firestore `subscriptions/{uid}` (`free`: 20 hoặc theo `AI_DAILY_LIMIT` nếu cấu hình tường minh; `student_pro`: 120; `teacher`: 250; `center`: 1.000) và trừ bằng transaction Firestore dùng chung `aiUsage/{uid}_{YYYY-MM-DD}`, fail-closed `503` trên Production khi Firestore lỗi.
- **Chống Prompt Injection & Cô lập bí mật**: Lọc đa ngôn ngữ Việt/Trung/Anh, bọc input trong `<untrusted_*>`, ẩn danh PII trước khi gửi LLM, xác minh `/api/admin/ai-status` và `/api/admin/overview` không bao giờ trả về chuỗi API key.
- **Giáo viên duyệt bản nháp**: `POST /api/ai/teacher-generate-draft` luôn gắn `requiresTeacherReview: true`, `status: 'draft'`; điểm chấm tự luận AI được niêm phong AES-256-GCM (`gradingToken`).

---

## 8. Xác minh SaaS & Multi-Tenant

- **Danh mục gói từ máy chủ**: `GET /api/plans` trả 4 gói (`free`, `student_pro`, `teacher`, `center`) kèm cờ `paymentGatewayConfigured`.
- **Lưu trữ bền vững trên Firestore**: Toàn bộ `subscriptions/{uid}` và `paymentEvents/{eventId}` đã gỡ khỏi `Map` RAM, lưu vào Firestore thông qua `getActiveServerStore()`.
- **Bảo mật Webhook Thanh toán (`POST /api/payments/webhook`)**:
  - Đăng ký `express.raw({ type: 'application/json', limit: '256kb' })` **trước** `express.json()` trong `server.ts`.
  - Tính HMAC-SHA256 trên **Buffer gốc** bằng `crypto.timingSafeEqual` trước khi gọi `JSON.parse` (đã test HTTP thực tế: chữ ký đúng -> `200`, sửa 1 byte trong body -> `401`, timestamp quá 5 phút -> `401`).
  - Chống xử lý trùng (idempotency): tạo `paymentEvents/{eventId}` trong cùng Firestore transaction với `subscriptions/{uid}`; gửi lặp `eventId` -> `200 { duplicate: true }` mà không ghi đè hay kích hoạt lặp.
- **Cô lập Multi-Tenant**: `assertTenantIsolation()` chặn truy cập chéo `organizationId` ở tầng dịch vụ; dữ liệu lớp học cô lập theo `teacherUid` và `classes/{classId}/students/{uid}`.
- **Không thanh toán ảo**: Chưa kết nối đối tác thanh toán live; không có nút thanh toán giả hay giao dịch bịa trên `/bang-gia`.

---

## 9. Xác minh UI/UX & Responsive (Trình duyệt Chromium thật)

Thực hiện bằng `playwright-cli` (headless Chromium) trên `http://localhost:3000`:
- **12 tuyến kiểm tra**: `/gioi-thieu`, `/`, `/hoc`, `/tu-dien`, `/van-hoc`, `/shadowing`, `/giao-vien`, `/admin`, `/bang-gia`, `/ho-so`, `/cai-dat`, `/dang-nhap`.
- **4 kích thước màn hình**: `1440×900` (Desktop lớn), `1366×768` (Laptop chuẩn), `768×1024` (Tablet), `390×844` (Mobile iPhone).
- **Kết quả thực đo**:
  - **48 / 48 tổ hợp**: `overflow: false` (`document.documentElement.scrollWidth === window.innerWidth`).
  - **Lỗi console / runtime**: `0` Errors, `0` Warnings.
  - **SEO & Bảo vệ tuyến riêng tư**: Tuyến công khai trả `index, follow` + `<title>` thống nhất `汉萌羊 HSK` + `<link rel="canonical">` khớp pathname; tuyến riêng tư (`/admin`, `/giao-vien`, `/ho-so`, `/cai-dat`) trả `noindex, nofollow`.
  - **Kiểm tra thị giác qua ảnh chụp màn hình**: Landing (`1440×900`), Pricing (`1440×900`), Super Admin access-denied (`1440×900`), Mobile Dashboard (`390×844`) — bố cục gọn, rõ thứ bậc chữ, không che khuất nút bấm, không tràn khung.

---

## 10. Các lỗi P0/P1 đã Xác nhận & Khắc phục trong Vòng Nghiệm thu V10

| Mã lỗi | Mức độ | Nguyên nhân gốc | Cách khắc phục đã áp dụng | Kiểm thử hồi quy |
| :--- | :---: | :--- | :--- | :--- |
| **V10-P0-01** | **P0** | Thanh toán lưu trong `Map` RAM (mất dữ liệu giữa các instance Vercel/Cloud Run) và tính HMAC sau `JSON.stringify(req.body)` | Chuyển sang Firestore `subscriptions/{uid}` & `paymentEvents/{eventId}` trong transaction nguyên tử; mount `express.raw` trước `express.json` và xác thực HMAC trên `Buffer` gốc | `saasCommercialization.test.ts` (5/5 PASS: raw HMAC, 1-byte tamper -> 401, duplicate eventId -> `duplicate: true`) |
| **V10-P0-02** | **P0** | Khóa tài khoản chỉ ghi Firestore `locked: true` (token Firebase cũ vẫn dùng được); thu hồi giáo viên không xóa custom claim `role` hay thu hồi refresh token | Gọi `admin.auth().updateUser(uid, { disabled })` + `revokeRefreshTokens(uid)` khi khóa; thu hồi GV gọi `setCustomUserClaims({ ...existing, role: null })` + `revokeRefreshTokens(uid)` | `superAdminSecurity.test.ts` (3/3 PASS) |
| **V10-P0-03** | **P0** | `isSuperAdminAuthorized` cho phép custom claim `super_admin` vượt `SUPER_ADMIN_EMAIL_ALLOWLIST`; `/api/admin/users/:uid/role` cho phép gán `admin`/`super_admin` | Khóa Super Admin tuyệt đối theo `SUPER_ADMIN_EMAIL_ALLOWLIST` + `emailVerified: true`; giới hạn `/role` chỉ chuyển đổi giữa `student` và `teacher` (`400` cho `admin`/`super_admin`) | `superAdminSecurity.test.ts` |
| **V10-P1-01** | **P1** | `callHybridAiModel` không đi qua `executeAiGatewayCall`; trạng thái tạm dừng AI lưu `Set` RAM; hạn mức gói AI dùng `Map` cục bộ | Đi tuyến qua `executeAiGatewayCall`; lưu trạng thái pause tại Firestore `platformSettings/aiProviders` (cache 30s); nối `checkAndIncrementAiFirestoreQuota` vào `resolveUserPlanAiDailyQuota` (có hỗ trợ `AI_DAILY_LIMIT` cho gói free) | `aiGatewayService.test.ts`, `hskStudyHelpers.test.ts`, `serverSecurity.test.ts` |
| **V10-P1-02** | **P1** | Giáo viên được Super Admin phê duyệt qua `/api/admin/teachers/approve` bị `isTeacherUserAuthorized` từ chối nếu không sửa tay env `TEACHER_EMAIL_ALLOWLIST` | Cho phép `isTeacherUserAuthorized` công nhận hồ sơ `teachers/{uid}` có `approvedByEmail` thuộc `SUPER_ADMIN_EMAIL_ALLOWLIST` (không thể giả mạo từ client nhờ `firestore.rules`), đồng thời chặn ngay nếu `role === 'revoked'` | `superAdminSecurity.test.ts`, `serverSecurity.test.ts` |
| **V10-P1-03** | **P1** | Lệch tên thương hiệu/canonical tĩnh (`dondonhsk.vn/gioi-thieu`) trong `index.html`, `seoManager.ts`, `sitemap.xml`, `robots.txt` | Đồng nhất `汉萌羊 HSK`, bỏ canonical tĩnh trong `index.html`, đọc `VITE_SITE_URL` mặc định `https://don-don-hsk.vercel.app` | `seoManager.test.ts` (3/3 PASS) |
| **V10-P1-04** | **P1** | `firebase.json` thiếu khai báo `"storage": { "rules": "storage.rules" }` và máy chủ thiếu `X-Request-Id` truy vết sự cố | Đăng ký `storage.rules` vào `firebase.json`; thêm middleware `X-Request-Id` và làm sạch log lỗi (`sanitizeForLog`) trong `server.ts` | `superAdminSecurity.test.ts`, `npm run build` |

---

## 11. Các Hạng mục Còn thiếu / Rủi ro Tồn đọng

1. **Live Firebase Firestore Emulator chưa chạy trong sandbox** (thiếu Java JDK) — phải xác minh trên GitHub Actions CI.
2. **5 lỗ hổng bắc cầu trong `bun audit --prod`** (1 high `@grpc/grpc-js@1.9.16`, 2 moderate `glob`/`minimatch`, 2 low) — cần kế hoạch nâng cấp `firebase`/`firebase-admin` và thêm bước `bun audit --prod` vào CI.
3. **Workflow `.github/workflows/deploy-cloud-run.yml` chưa truyền đầy đủ biến V10**: thiếu `SUPER_ADMIN_EMAIL_ALLOWLIST`, `FIRESTORE_DATABASE_ID`, `ANTHROPIC_API_KEY`/`GROQ_API_KEY` (nếu bật dự phòng), `PAYMENT_WEBHOOK_SECRET` (nếu bật thanh toán).
4. **Chưa kiểm thử thực tế trên thiết bị thật** (iPhone Safari, Android Chrome), chưa đo **Lighthouse** trên URL HTTPS thật, chưa kiểm thử **Google OAuth + App Check reCAPTCHA Enterprise** trên domain Production thật.
5. **PWA precache `4.026,14 KiB`** và trùng lặp bộ từ điển `1,2 MB` giữa `hsk-dictionary-*.js` và `dictionaryWorker-*.js` vẫn là nợ hiệu năng cần tối ưu trước khi mở rộng lớn.

---

## 12. Phán quyết Phát hành Cuối cùng (Release Verdict)

- **Phán quyết**: **CONDITIONAL GO**
- **Diễn giải rõ ràng**:
  - **Mã nguồn ứng dụng**: **Sẵn sàng** cho giai đoạn **Pilot kín (10–30 người dùng đầu tiên)** ngay sau khi chủ sở hữu hoàn tất cấu hình hạ tầng & bảo mật bắt buộc (CI Live Emulator, `firebase deploy --only firestore:rules,storage`, Secret Manager/env vars Production, GCP Billing Budget Alert, Firestore PITR & TTL Policy).
  - **Mở rộng quy mô công khai (100–1.000+ người dùng) hoặc thu phí SaaS**: **CHƯA ĐẠT (NO GO cho commercial launch)** cho đến khi xử lý `bun audit --prod`, kiểm thử thiết bị thật + Lighthouse, hoàn thiện giám sát/cảnh báo tập trung và nghiệm thu cổng thanh toán Sandbox thật.
