# DonDon HSK — CI/CD Audit & Production Release Checklist

- **Phiên bản mã nguồn**: `don-don-hsk` `v1.0.0`
- **Mốc chạy kiểm chứng thống nhất**: `2026-11-21`
- **Phán quyết phát hành hiện tại**: **`CONDITIONAL GO`**
  - **Pilot 10–30 người dùng (Miễn phí / Không bật thu phí tự động)**: Sẵn sàng mở sau khi hoàn tất **Cổng A (Bắt buộc trước Pilot)**.
  - **Mở rộng 100–1.000+ người dùng & SaaS thương mại**: **CHƯA ĐẠT** cho tới khi hoàn tất toàn bộ **Cổng B (Bắt buộc trước Scale & Thương mại hóa)**.

---

## Phần 1 — Kiểm toán CI/CD & Cấu hình Triển khai (Phase I)

Đọc trực tiếp mã nguồn `.github/workflows/ci.yml`, `.github/workflows/deploy-cloud-run.yml`, `package.json`, `firebase.json`, `vercel.json`:

| Tệp cấu hình | Những gì đã làm tốt | Khoảng trống phát hiện (Cần bổ sung trước Scale) | Trạng thái |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | Chạy `bun install --frozen-lockfile`, cài Java 21 + chạy **Live Firebase Firestore Emulator** (`firebase-tools emulators:exec --only firestore "npm run test:rules"`), chạy `npm test`, `npm run lint && npm run build`, và `npm run test:e2e`. | **Thiếu bước kiểm tra lỗ hổng dependency** (`bun audit --prod`); nên bổ sung bước báo cáo `bun audit --prod` (tối thiểu cảnh báo hoặc chặn Critical/High mới). | `NEEDS CONFIGURATION` |
| `.github/workflows/deploy-cloud-run.yml` | Build container, cấu hình `env.yaml` và deploy Cloud Run tự động, có smoke check `/api/health`. | **Thiếu nhiều biến môi trường quan trọng trong `env.yaml`**: chưa thấy khai báo `SUPER_ADMIN_EMAIL_ALLOWLIST`, `FIRESTORE_DATABASE_ID`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `PAYMENT_WEBHOOK_SECRET`, `VITE_SITE_URL`, `APP_CHECK_ENFORCE`. Phải bổ sung (ưu tiên Secret Manager) trước khi chạy deploy tự động. | `BLOCKED` (chưa dùng thẳng cho Prod nếu chưa cập nhật secret/env) |
| `firebase.json` | Đã cấu hình `firestore.rules`, `firestore.indexes.json` và **đã đăng ký `"storage": { "rules": "storage.rules" }`** trong vòng hardening `2026-11-21`. | Cần chạy `firebase deploy --only firestore:rules,firestore:indexes,storage` lên dự án Production thực tế. | `READY` (mã nguồn) / `NEEDS CONFIGURATION` (deploy thực) |
| `vercel.json` | Đã cấu hình rewrite SPA & `/api/*` tương thích Express serverless. | Nếu triển khai trên Vercel, phải cài đầy đủ env vars trong Vercel Project Settings và kiểm tra giới hạn timeout hàm serverless cho các route AI nặng (ưu tiên **Cloud Run** cho Production). | `READY` (dự phòng) |
| `package.json` | Đủ script `dev`, `build`, `build:server`, `start`, `lint`, `test`, `test:rules`, `test:e2e`; `bun.lock` đồng bộ (`bun install --frozen-lockfile` pass `54ms`). | `bun audit --prod` còn **5 lỗ hổng bắc cầu** (`1 high` ở `@grpc/grpc-js@1.9.16` qua client `firebase`, `2 moderate`, `2 low`). Cần lên lịch nâng cấp minor/patch `firebase` và theo dõi bản vá. | `NEEDS ATTENTION` |

---

## Phần 2 — Bằng chứng Kiểm thử Đã Đạt Trong Mã Nguồn (`2026-11-21`)

Tất cả các chỉ số dưới đây chạy trực tiếp trong một vòng kiểm chứng thống nhất, không chỉnh sửa thủ công:

| Lệnh kiểm chứng | Exit Code | Kết quả thực tế | Thời gian |
| --- | :---: | --- | :---: |
| `bun install --frozen-lockfile` | `0` | `735 installs across 830 packages (no changes)` | `54ms` |
| `npm run lint` (`tsc --noEmit`) | `0` | `0` lỗi TypeScript | — |
| `npm test` | `0` | **`329 / 329` PASS** (`13` suites, `0` FAIL, `0` SKIP) | `25,83s` |
| `npm run test:rules` | `0` | `eslint firestore.rules` `0` lỗi + `10 / 10` PASS (**Local Mirror — CHƯA chạy Live Emulator do sandbox không có Java**) | `1,29s` |
| `npm run build` (`vite build && npm run build:server`) | `0` | `1.880` modules (`4,31s`); `index-*.js` `334,45 kB` (`92,31 kB` gzip); PWA precache `189` entries (`4.026,14 KiB`); `dist-server/server.js` `694,3 kB` (`64ms`) | `~4,4s` |
| `npm run test:e2e` | `0` | **`4 / 4` flow Chromium thật PASS**, `0` `pageerror` | `48,94s` |
| `playwright-cli` (`12` routes × `4` viewports) | `0` | **`48 / 48` PASS**, `0` tràn ngang, `0` console error, `0` warning | — |
| `bun audit --prod` | `1` | `5` lỗ hổng bắc cầu (`1 high`, `2 moderate`, `2 low`) | — |

---

## Phần 3 — Cổng A: Bắt buộc hoàn tất TRƯỚC KHI mở Pilot (10–30 người dùng)

Mọi mục có ký hiệu `[ ]` đều là việc **operator phải tự thực hiện trên GCP / Firebase / DNS / CI**:

### A1. Xác minh tự động trên CI thật
- [ ] Chạy GitHub Actions `.github/workflows/ci.yml` trên nhánh phát hành và xác nhận **Live Firebase Firestore Emulator** (`firebase-tools emulators:exec --only firestore "npm run test:rules"`) **PASS 100%**.
- [ ] Xác nhận toàn bộ `npm test` (`329/329`), `npm run lint`, `npm run build`, `npm run test:e2e` đều xanh trên CI.

### A2. Cấu hình Firebase & Security Rules Production
- [ ] Bật Google Sign-In và Email/Password (cùng Anonymous nếu dùng chế độ học thử) trên Firebase Authentication.
- [ ] Thêm domain Production vào **Authorized Domains** của Firebase Authentication.
- [ ] Deploy `firestore.rules`, `firestore.indexes.json` và `storage.rules` lên đúng dự án & named DB `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`.
- [ ] Cấu hình **Firebase App Check** với reCAPTCHA Enterprise (tối thiểu bật monitoring ngay ngày đầu Pilot; bật `APP_CHECK_ENFORCE=true` sau 48–72 giờ xác nhận token ổn định).

### A3. Cấu hình Biến môi trường & Bí mật Production
- [ ] Nạp toàn bộ bí mật qua GCP Secret Manager / Cloud Run (không commit vào Git): `GEMINI_API_KEY`, `FIRESTORE_DATABASE_ID=ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`, `ALLOWED_ORIGINS`, `APP_ORIGIN`, `VITE_SITE_URL`, `TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`, `AI_DAILY_LIMIT` (khuyến nghị `15` cho Pilot).
- [ ] Kiểm tra `NODE_ENV=production` và xác nhận `ALLOW_ANONYMOUS_AI` là `false` (mặc định tắt).
- [ ] Xác nhận `/bang-gia` vẫn hiển thị rõ chế độ chưa bật cổng thanh toán tự động (hoặc chỉ kích hoạt thủ công), không thu tiền trực tuyến trong giai đoạn Pilot.

### A4. Kiểm soát chi phí & Giám sát tối thiểu cho Pilot
- [ ] Thiết lập **GCP Billing Budget Alerts** ở mức `50%`, `80%`, `100%` ngân sách dự kiến và giới hạn chi tiêu trên Google AI Studio / Gemini API.
- [ ] Tạo **Uptime Check** cho `GET /api/health` và cảnh báo HTTP `5xx` trên Cloud Monitoring.
- [ ] Bật lịch **Daily Firestore Backup** (7 ngày) và TTL policy cho `rateLimits.expiresAt`.

### A5. Smoke Test thực tế sau Deploy trên domain thật (HTTPS)
- [ ] Đăng nhập thật bằng tài khoản **Học sinh** (Google OAuth / Email), học từ vựng, tạo/nhớ tiến độ sau khi reload trang.
- [ ] Đăng nhập thật bằng tài khoản **Giáo viên** (trong `TEACHER_EMAIL_ALLOWLIST`), tạo lớp học, lấy mã lớp, để tài khoản học sinh tham gia lớp, giao bài, chấm bài.
- [ ] Đăng nhập thật bằng tài khoản **Super Admin** (trong `SUPER_ADMIN_EMAIL_ALLOWLIST`), kiểm tra `/admin`, thử tạm dừng và mở lại 1 AI provider, thử duyệt & thu hồi 1 giáo viên thử nghiệm.
- [ ] Kiểm tra tối thiểu 1 điện thoại **iPhone (Safari)** và 1 điện thoại **Android (Chrome)** thực tế: đăng nhập, phát âm TTS/Shadowing, viết chữ Hán cảm ứng, cài đặt PWA.

---

## Phần 4 — Cổng B: Bắt buộc hoàn tất TRƯỚC KHI mở rộng 100–1.000+ người dùng & Thu phí

- [ ] **Bảo vệ API đầy đủ**: Bật `APP_CHECK_ENFORCE=true` cho mọi tuyến AI và API nhạy cảm sau khi xác minh App Check không gây false-positive trên Safari/Android.
- [ ] **Cập nhật CI/CD hoàn chỉnh**: Bổ sung `bun audit --prod` vào `.github/workflows/ci.yml` và cập nhật đầy đủ biến môi trường/Secret Manager vào `.github/workflows/deploy-cloud-run.yml`.
- [ ] **Đa nhà cung cấp AI dự phòng**: Nạp thêm `ANTHROPIC_API_KEY` hoặc `GROQ_API_KEY` để AI Gateway thực sự có fallback khi Gemini quá tải/gián đoạn.
- [ ] **Backup & Restore đã diễn tập**: Bật **PITR (7 ngày)**, lịch **Weekly Backup (12 tuần)**, và chạy **ít nhất 1 lần diễn tập Restore sang database Staging** theo `docs/DATABASE_BACKUP_RESTORE.md`.
- [ ] **Tối ưu hiệu năng & PWA**: Xử lý nợ kỹ thuật trùng lặp dữ liệu từ điển (`hsk-dictionary-*.js` `1.206,58 kB` và `dictionaryWorker-*.js` `1.213,10 kB`), đo **Lighthouse thật trên HTTPS** (Performance, Accessibility, Best Practices, SEO, PWA) và chạy **Load Test (`k6` / Artillery)** mô phỏng 100–300 người dùng đồng thời.
- [ ] **Xử lý lỗ hổng dependency**: Nâng cấp các gói phụ thuộc để xử lý lỗ hổng `high` `@grpc/grpc-js@1.9.16` (qua client `firebase` SDK) và 4 lỗ hổng moderate/low khi có phiên bản tương thích.
- [ ] **Hoàn thiện hạ tầng thanh toán thương mại (nếu bật thu phí)**: Kết nối cổng thanh toán thật (Stripe / PayOS / SePay / VNPay), cấu hình `PAYMENT_WEBHOOK_SECRET` trên Production, kiểm thử luồng thanh toán → webhook HMAC raw-body → cấp gói `subscriptions/{uid}` → đối soát hoàn tiền/hủy gói trên môi trường sandbox của cổng thanh toán.
- [ ] **Pháp lý & vận hành**: Công bố Điều khoản sử dụng, Chính sách quyền riêng tư (xử lý dữ liệu học sinh/email/âm thanh luyện nói), kênh hỗ trợ người dùng và quy trình xử lý sự cố theo `docs/MONITORING_AND_INCIDENT_RESPONSE.md`.

---

## Phần 5 — Quyết định Ký duyệt (Release Sign-Off)

| Vai trò | Điều kiện ký duyệt | Trạng thái |
| --- | --- | --- |
| **Engineering / QA Lead** | Mã nguồn pass `329/329` unit/integration, `4/4` E2E, `48/48` UI viewport, `0` lỗi lint/build | **SIGNED (`2026-11-21`)** |
| **Security / DevSecOps** | Đã vá nhóm lỗi thanh toán, AI Gateway, Admin RBAC, `storage.rules`; chờ Live Emulator CI + App Check + xử lý `@grpc/grpc-js` | **CONDITIONAL (Chờ CI + Config)** |
| **Product / Operations Owner** | Tự cấu hình GCP/Firebase/Secrets/Billing Alerts, chạy Smoke Test & Real-Device UAT | **PENDING OPERATOR** |
