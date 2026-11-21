# DonDon HSK — Production Deployment & Real-World Validation Report

- **Dự án**: `don-don-hsk` (`tubinbin-sketch/Don-Don-hsk`, **汉萌羊 HSK / DonDon HSK**)
- **Phiên bản mã nguồn**: `v1.0.0` (`package.json`)
- **Ngày hoàn thành kiểm chứng thống nhất**: `2026-11-21`
- **Cơ sở dữ liệu mục tiêu**: Cloud Firestore Named Database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`
- **Phán quyết phát hành (Release Verdict)**: **`CONDITIONAL GO`**
  - **Pilot 10–30 người dùng đầu tiên (chế độ miễn phí / không thu phí tự động)**: **Đủ điều kiện mở sau khi operator hoàn tất cấu hình môi trường, chạy CI Live Emulator và Smoke Test thực tế**.
  - **Mở rộng 100–1.000+ người dùng & SaaS thu phí**: **CHƯA SẴN SÀNG** cho đến khi hoàn thành Cổng B (App Check enforce, Backup/PITR + Restore drill, cập nhật CI/CD deploy workflow, đa AI provider dự phòng, load test + Lighthouse HTTPS, vá `@grpc/grpc-js` high vuln, và tích hợp cổng thanh toán thật).

---

## 1. Bảng Kiểm Toán Môi Trường Production (Phase A — Production Environment Audit)

| Khu vực / Hệ thống | Trạng thái | Tóm tắt thực tế & bằng chứng (`2026-11-21`) | Tài liệu chi tiết |
| --- | :---: | --- | --- |
| **Frontend SPA & Design System** | `READY` | Vite 8 + React 19 build sạch (`1.880` modules, `4,31s`), `0` lỗi TS, `4/4` E2E Chromium PASS, `48/48` route-viewport (`1440`/`1366`/`768`/`390`) `0` overflow & `0` console error. | `docs/ENGINEERING_VERIFICATION_REPORT.md` |
| **Backend Express API (Cloud Run / Vercel)** | `READY` | Build `dist-server/server.js` (`694,3 kB`, `64ms`), `329/329` unit/integration tests PASS (`13` suites, `25,83s`), có `X-Request-Id`, `sanitizeForLog`, `/api/health`, `/api/readiness`. | `docs/PRODUCTION_DEPLOYMENT_GUIDE.md` |
| **Authentication & Admin RBAC** | `READY` (mã nguồn) / `NEEDS CONFIGURATION` (Prod env) | Super Admin khóa cứng bằng `SUPER_ADMIN_EMAIL_ALLOWLIST` + `emailVerified`; chặn nâng quyền `admin`/`super_admin` (`400`); khóa tài khoản gọi `updateUser(disabled:true)` + `revokeRefreshTokens` + `verifyIdToken(token, true)`; thu hồi giáo viên xóa claim `role: null` (giữ các claim khác) + đánh dấu `revoked`. | `docs/SECURITY_HARDENING_REPORT.md` |
| **Firestore Rules & Storage Rules** | `NEEDS CONFIGURATION` / `NOT VERIFIED` (Live Emulator) | `eslint firestore.rules` `0` lỗi + `10/10` Local Mirror PASS; `storage.rules` đã đăng ký trong `firebase.json`. **Chưa chạy Live Firebase Firestore Emulator** trong sandbox do thiếu Java — bắt buộc chạy trên GitHub Actions CI và deploy rules lên Production. | `docs/SECURITY_HARDENING_REPORT.md` |
| **Firebase App Check (reCAPTCHA Enterprise)** | `NEEDS CONFIGURATION` | Middleware server đã hỗ trợ; chưa provision reCAPTCHA Enterprise site key và chưa bật `APP_CHECK_ENFORCE=true` trên Production. | `docs/ENVIRONMENT_CONFIGURATION.md` |
| **AI Gateway, Quota & Cost Control** | `READY` (mã nguồn) / `NEEDS CONFIGURATION` (Budget & Keys) | `callHybridAiModel` đã đi qua `executeAiGatewayCall`; trạng thái tạm dừng AI lưu trên Firestore `platformSettings/aiProviders` (cache `30s`); quota theo gói đếm bằng Firestore dùng chung (fail-closed `503`), tôn trọng `AI_DAILY_LIMIT` cho gói Free. Operator cần nạp API keys và tạo GCP Billing Alerts. | `docs/AI_COST_CONTROL_REPORT.md` |
| **SaaS Billing & Payment Webhook** | `PARTIAL` (`READY` backend / `NOT IMPLEMENTED` checkout UI) | Backend webhook kiểm tra HMAC-SHA256 trên `express.raw` Buffer gốc, lưu `subscriptions/{uid}` & khóa trùng `paymentEvents/{eventId}` trong Firestore transaction (`5/5` tests PASS). **Chưa tích hợp cổng thanh toán trực tuyến thực tế** (Stripe/PayOS/VNPay); `/bang-gia` đã ghi rõ trạng thái trung thực. | `docs/SECURITY_HARDENING_REPORT.md` |
| **Database Backup, PITR & TTL** | `NEEDS CONFIGURATION` | Đã lập đầy đủ runbook lệnh `gcloud` cho PITR (7d), Daily/Weekly Backups, GCS Export, TTL `rateLimits.expiresAt` và diễn tập Restore sang Staging; chưa cấu hình trên GCP Production. | `docs/DATABASE_BACKUP_RESTORE.md` |
| **Monitoring, Logging & Incident Response** | `NEEDS CONFIGURATION` | Đã có `X-Request-Id`, `/api/client-errors`, log redaction và runbook xử lý đủ 9 kịch bản sự cố/rollback; chưa cấu hình Cloud Monitoring Alerts, Uptime Checks & `VITE_SENTRY_DSN` trên GCP. | `docs/MONITORING_AND_INCIDENT_RESPONSE.md` |
| **CI/CD Pipelines (`.github/workflows/*`)** | `BLOCKED` (Auto-deploy) | `ci.yml` đã có Live Emulator + test + build + E2E nhưng **thiếu `bun audit --prod`**; `deploy-cloud-run.yml` **thiếu các biến môi trường quan trọng** (`SUPER_ADMIN_EMAIL_ALLOWLIST`, `FIRESTORE_DATABASE_ID`, `PAYMENT_WEBHOOK_SECRET`, `VITE_SITE_URL`, fallback AI keys). | `docs/RELEASE_CHECKLIST.md` |
| **Dependency Security (`bun audit --prod`)** | `NEEDS CONFIGURATION` | Còn **5 lỗ hổng bắc cầu** (`1 high` `@grpc/grpc-js@1.9.16` qua client `firebase`, `2 moderate` `glob`/`minimatch`, `2 low` `@grpc/grpc-js`/`fast-xml-parser`). Lưu ý server `firebase-admin` đang dùng bản đã vá `@grpc/grpc-js@1.14.7`. | `docs/SECURITY_HARDENING_REPORT.md` |
| **Real-Device Mobile, PWA Offline & Load Test** | `NOT VERIFIED` | Chromium responsive `48/48` PASS; **chưa kiểm thử** trên iPhone Safari thật, Android Chrome thật, chế độ máy bay offline thực tế, Lighthouse HTTPS và Load Test (`k6`). | `docs/REAL_WORLD_UAT_REPORT.md` |

---

## 2. Kiểm Toán Hiệu Năng & Khả Năng Mở Rộng (Phase F — Performance & Scalability)

### 2.1. Chỉ số Build & Bundle Thực tế (`2026-11-21`)

| Tài nguyên | Kích thước thực (Raw) | Kích thước Gzip | Ghi chú kỹ thuật |
| --- | ---: | ---: | --- |
| `dist/index.html` | `3,23 kB` | `1,13 kB` | Điểm vào nhẹ, meta SEO chuẩn hóa |
| `dist/assets/index-*.css` | `208,64 kB` | `33,91 kB` | Tailwind CSS tổng hợp toàn ứng dụng |
| `dist/assets/index-*.js` | `334,45 kB` | `92,31 kB` | Entry bundle chính (hợp lý cho SPA đầy đủ tính năng) |
| `vendor-react-*.js` | `399,33 kB` | `121,13 kB` | Vendor React core được cache dài hạn |
| `vendor-firebase-firestore-*.js` | `415,93 kB` | `121,56 kB` | Tách chunk riêng, lazy-load |
| `PublicLandingPage-*.js` | `32,24 kB` | `6,69 kB` | Lazy-load cho trang giới thiệu công khai |
| `SuperAdminConsole-*.js` | `16,31 kB` | `4,47 kB` | Lazy-load tách biệt hoàn toàn cho Admin |
| `hsk-dictionary-*.js` | `1.206,58 kB` | `496,76 kB` | **Nợ kỹ thuật**: từ điển HSK trên main thread (lazy + CacheFirst) |
| `dictionaryWorker-*.js` | `1.213,10 kB` | — | **Nợ kỹ thuật**: bản sao từ điển trong Web Worker (loại khỏi precache, CacheFirst) |
| **Workbox PWA Precache** | **`4.026,14 KiB`** | — | `189` entries (chấp nhận được cho Pilot, cần giảm xuống `< 2.500 KiB` trước Scale) |
| **Server Bundle (`dist-server/server.js`)** | **`694,3 kB`** | — | Build `64ms`, khởi động nhanh cho Cloud Run cold start |

### 2.2. Đánh giá Mở rộng (10–30 vs 100–1.000+ người dùng)

- **Kiến trúc đa instance (Stateless Server)**: Đã loại bỏ các `Map` bộ nhớ nguy hiểm cho billing, quota AI và công tắc tạm dừng AI — toàn bộ trạng thái chia sẻ nằm trên Cloud Firestore (`subscriptions`, `paymentEvents`, `aiUsage`, `rateLimits`, `platformSettings/aiProviders`). Do đó Cloud Run có thể tự co giãn nhiều instance mà không lệch dữ liệu.
- **Nút thắt cần lưu ý khi vượt 100+ người dùng đồng thời**:
  1. **Trùng lặp dữ liệu từ điển (~2,4 MB raw tổng giữa main chunk và worker)**: cần gộp về 1 tệp JSON tĩnh tải chung có `CacheFirst` để tiết kiệm băng thông di động và dung lượng precache.
  2. **Firestore read/write từ `rateLimits` và `aiUsage`**: mỗi request AI tạo thêm thao tác đọc/ghi Firestore; bắt buộc bật **TTL Policy** cho `expiresAt` và theo dõi chi phí Firestore ops khi lưu lượng tăng.
  3. **Chưa có bài kiểm tải (Load Test)**: chưa chạy `k6`/Artillery cho kịch bản 100–300 học sinh nộp bài hoặc gọi AI cùng lúc (ví dụ trong giờ kiểm tra lớp học).
  4. **Đề xuất cấu hình Cloud Run**:
     - **Pilot (10–30 người dùng)**: `min-instances=0` (hoặc `1` trong giờ học để tránh cold start), `max-instances=3`, `memory=512Mi`, `cpu=1`, `concurrency=40`, `timeout=60s`.
     - **Scale (100–1.000 người dùng)**: `min-instances=1` (hoặc `2` giờ cao điểm), `max-instances=15`, `memory=1Gi`, `cpu=2`, `concurrency=60`, `timeout=90s`.

---

## 3. Bộ 9 Tài Liệu Giao Nộp Đầy Đủ (Phase A–L)

| # | Tài liệu | Phạm vi bao phủ |
| :-: | --- | --- |
| 1 | `docs/PRODUCTION_DEPLOYMENT_GUIDE.md` | Quy trình triển khai Cloud Run (khuyến nghị) & Vercel, cấu hình Firebase, domain HTTPS, Smoke Test |
| 2 | `docs/ENVIRONMENT_CONFIGURATION.md` | Danh mục toàn bộ biến môi trường Client/Server, Secret Manager, giá trị mẫu an toàn |
| 3 | `docs/SECURITY_HARDENING_REPORT.md` | Kiểm toán Auth, RBAC, Firestore/Storage Rules, App Check, Webhook HMAC, `bun audit --prod` |
| 4 | `docs/AI_COST_CONTROL_REPORT.md` | Kiến trúc AI Gateway, hạn mức theo gói, công tắc tạm dừng 30s, kịch bản chi phí & Budget Alerts |
| 5 | `docs/DATABASE_BACKUP_RESTORE.md` | Kiểm kê 14 nhóm collection, PITR 7 ngày, Scheduled Backups, TTL Policy, quy trình Restore Staging |
| 6 | `docs/MONITORING_AND_INCIDENT_RESPONSE.md` | Observability (`X-Request-Id`, logging, alerts) và Runbook 9 kịch bản sự cố & rollback |
| 7 | `docs/RELEASE_CHECKLIST.md` | Kiểm toán CI/CD (`.github/workflows/*`) và Cổng duyệt Pilot vs Scale |
| 8 | `docs/REAL_WORLD_UAT_REPORT.md` | Kiểm toán PWA/Mobile trung thực và ma trận UAT 3 vai trò (Student, Teacher, Super Admin) |
| 9 | `docs/PRODUCTION_DEPLOYMENT_REPORT.md` | Báo cáo tổng hợp điều hành này (Phase A, F, tổng hợp kết quả & phán quyết) |

*(Kèm báo cáo nghiệm thu kỹ thuật chi tiết: `docs/ENGINEERING_VERIFICATION_REPORT.md` và 5 báo cáo lõi đã đồng bộ hoàn toàn cùng bộ số liệu `2026-11-21`.)*

---

## 4. Trả Lời Trực Tiếp 8 Câu Hỏi Cốt Lõi Cho Người Vận Hành

1. **DonDon HSK hiện đã sẵn sàng triển khai chưa?**
   - **Phán quyết: `CONDITIONAL GO`**. Mã nguồn và kiến trúc bảo mật/đồng bộ đa instance đã vượt qua toàn bộ kiểm thử tự động khả thi trong sandbox (`329/329` test, `4/4` E2E, `48/48` viewport, `0` lỗi lint/build). Tuy nhiên **chưa thể nhấn nút mở công khai ngay** nếu chưa chạy CI Live Firestore Emulator và chưa cấu hình đầy đủ hạ tầng Production (Firebase rules/storage, Secrets, Billing Alerts, App Check).
2. **Những tính năng nào đã được xác minh?**
   - Giao diện responsive 12 tuyến × 4 viewport (`48/48`), 4 luồng E2E Chromium thật (`0` pageerror), luồng học tập client (HSK 1–6, SRS Flashcards, Tra từ điển, Viết chữ Hán, Ngữ pháp, Đọc hiểu, Shadowing, Pomodoro, Quests/Streak, SEO), toàn bộ logic server về **AI Gateway** (routing `callHybridAiModel`, tạm dừng provider qua Firestore cache 30s, hạn mức theo gói), **Thanh toán backend** (HMAC trên raw Buffer + khóa trùng `paymentEvents/{eventId}` trong Firestore transaction), **Admin RBAC** (allowlist Super Admin cứng, khóa user + thu hồi refresh token + `verifyIdToken(token, true)`, duyệt/thu hồi giáo viên giữ nguyên custom claim khác), `X-Request-Id` tracing và build PWA/server.
3. **Những tính năng nào mới chỉ được kiểm tra một phần?**
   - **Firestore Rules** (mới pass `10/10` Local Mirror + `0` lỗi ESLint, chưa chạy Live Firebase Emulator vì sandbox thiếu Java); **Firebase Storage (`storage.rules`)** (đã đăng ký trong `firebase.json`, chưa test upload tệp thật); **Google OAuth & luồng Lớp học/Chấm bài trên Live Firestore**; **AI thật (Gemini/Anthropic/Groq)** & chấm nói HSKK bằng micro thật; **PWA/Mobile trên iPhone Safari & Android Chrome thật**; **Lighthouse HTTPS & Load Test**; **Thanh toán trực tuyến** (chưa nối cổng thanh toán ở UI `/bang-gia`).
4. **Những rủi ro bảo mật còn tồn tại?**
   - `firestore.rules` và `storage.rules` chưa được kiểm chứng trên Live Firebase Emulator và chưa deploy lên Production; **App Check** chưa bật enforce (`APP_CHECK_ENFORCE=true`); **`bun audit --prod`** còn 5 lỗ hổng bắc cầu (gồm `1 high` `@grpc/grpc-js@1.9.16` qua client `firebase` SDK); workflow `.github/workflows/deploy-cloud-run.yml` đang thiếu nhiều biến bảo mật quan trọng (`SUPER_ADMIN_EMAIL_ALLOWLIST`, `FIRESTORE_DATABASE_ID`, `PAYMENT_WEBHOOK_SECRET`).
5. **Chi phí vận hành cần quan tâm?**
   - **Chi phí biến đổi lớn nhất là LLM API (Gemini / Anthropic / Groq)** — cần đặt `AI_DAILY_LIMIT=15` cho Free tier, theo dõi hạn mức gói và bật Budget Alerts `50%/80%/100%` ngay từ ngày đầu.
   - **Cloud Firestore**: chi phí đọc/ghi từ `rateLimits`, `aiUsage`, và lịch sử học tập (cần bật TTL Policy trên `expiresAt` để tránh phình lưu trữ).
   - **Cloud Run & Cloud Storage**: chi phí thấp ở quy mô Pilot (`min-instances=0` hoặc `1`), tăng tuyến tính theo lưu lượng tải từ điển/tài liệu giáo viên.
6. **Những việc bạn phải tự cấu hình?**
   - Chạy GitHub Actions CI để xác minh Live Firebase Emulator; cấu hình Firebase Auth (Google/Email + Authorized Domains); deploy `firestore.rules`, `firestore.indexes.json`, `storage.rules` lên named DB `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`; nạp toàn bộ biến môi trường & bí mật lên GCP Secret Manager / Cloud Run (đặc biệt `GEMINI_API_KEY`, `TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`, `ALLOWED_ORIGINS`, `VITE_SITE_URL`); bật GCP Billing Alerts, Uptime Check, Daily Firestore Backup + TTL; và cập nhật `.github/workflows/deploy-cloud-run.yml` trước khi dùng auto-deploy.
7. **Có thể mở thử nghiệm với 10–30 người dùng đầu tiên chưa?**
   - **CÓ — ngay sau khi hoàn tất Cổng A (`docs/RELEASE_CHECKLIST.md`)** (mất khoảng 1–2 giờ cấu hình + 45 phút Smoke Test với 3 tài khoản thật + iPhone/Android thật), với điều kiện vận hành ở chế độ **miễn phí / Pilot không thu tiền tự động** và bật sẵn Budget Alerts cho API AI.
8. **Những việc nào bắt buộc hoàn thành trước khi mở rộng lên 100–1.000 người dùng?**
   - (1) Bật `APP_CHECK_ENFORCE=true`; (2) Bật Firestore **PITR (7 ngày)** + Weekly Backup + chạy **ít nhất 1 lần diễn tập Restore** sang Staging; (3) Nạp thêm AI provider dự phòng (`ANTHROPIC_API_KEY` hoặc `GROQ_API_KEY`); (4) Cập nhật đầy đủ `.github/workflows/ci.yml` (`bun audit --prod`) và `deploy-cloud-run.yml`; (5) Gộp file từ điển trùng lặp để giảm PWA precache/bundle, đo **Lighthouse HTTPS** và chạy **Load Test (`k6`)**; (6) Nâng cấp dependency xử lý lỗ hổng `high` `@grpc/grpc-js@1.9.16`; (7) Nếu thu phí: tích hợp cổng thanh toán thật + test webhook/hoàn tiền end-to-end + bổ sung điều khoản pháp lý/quyền riêng tư.
