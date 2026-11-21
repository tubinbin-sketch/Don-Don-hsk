# Danh sách Kiểm tra Phát hành Cuối cùng (`FINAL_RELEASE_CHECKLIST`)

- **Ngày kiểm chứng đồng bộ**: `2026-11-21` (Phiên bản `1.0.0`)
- **Bản lưu lịch sử trước nghiệm thu V10**: [`docs/archive/v9-v10-pre-verification/FINAL_RELEASE_CHECKLIST.md`](./archive/v9-v10-pre-verification/FINAL_RELEASE_CHECKLIST.md)
- **Trạng thái đề xuất**: **CONDITIONAL GO** (Được phép mở thử nghiệm kín 10–30 người dùng sau khi chủ sở hữu hoàn tất nhóm cấu hình hạ tầng & bảo mật bắt buộc ở Mục 2; chưa mở rộng thương mại công khai trước khi hoàn tất Mục 3). Xem bản chi tiết vận hành tại [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md).

---

## 1. Các cổng chất lượng ĐÃ ĐẠT trong lượt kiểm chứng `2026-11-21`

- [x] **Lockfile (`bun install --frozen-lockfile`)**: Exit `0`, `735` installs verified (`54ms`).
- [x] **Biên dịch & Kiểu tĩnh (`npm run lint`)**: `tsc --noEmit` — Exit `0`, `0` lỗi.
- [x] **Kiểm thử tự động (`npm test`)**: **329 / 329 tests PASS**, `13` suites, `0` fail, `0` skip (`25,83s`).
- [x] **Firestore Security Rules cục bộ (`npm run test:rules`)**: `eslint firestore.rules` `0` lỗi + `10 / 10` tests PASS qua `FirestoreRulesLocalVerifier` (`1,29s`) *(chưa chạy Live Emulator do thiếu Java JDK trong sandbox)*.
- [x] **Build Production Frontend + PWA (`npm run build`)**: Exit `0`, `1.880` modules (`4,31s`), `index-*.js` `334,45 kB` (`92,31 kB` gzip), Workbox precache `189` entries (`4.026,14 KiB`).
- [x] **Build Production Backend (`npm run build:server`)**: Exit `0`, `dist-server/server.js` `694,3 kB` (`64ms`).
- [x] **Kiểm thử E2E Chromium (`npm run test:e2e`)**: **4 / 4 luồng PASS**, `0` pageerrors (`48,94s`).
- [x] **Kiểm định trực quan & responsive (`playwright-cli`)**: **48 / 48** tổ hợp (12 tuyến × 4 viewport `1440×900`, `1366×768`, `768×1024`, `390×844`) — `0` lỗi console, `0` tràn ngang.
- [x] **Cứng hóa bảo mật V10**: Webhook raw-body HMAC + Firestore transactional idempotency; AI Gateway Firestore pause (cache 30s) + shared plan quota; Admin Auth `updateUser(disabled)` + `revokeRefreshTokens` + strict `SUPER_ADMIN_EMAIL_ALLOWLIST`; `X-Request-Id` tracing; `storage.rules` đăng ký trong `firebase.json`.

---

## 2. Điều kiện BẮT BUỘC trước khi mở Pilot 10–30 người dùng (Chủ sở hữu thực hiện)

- [ ] **Chạy CI có Java 21 + Live Firestore Emulator** (`firebase-tools emulators:exec --only firestore "npm run test:rules"`).
- [ ] **Triển khai Rules thật lên Firebase Project**: `firebase deploy --only firestore:rules,storage`.
- [ ] **Cấu hình Secret Manager & Biến môi trường Production** (Cloud Run / Vercel): `GEMINI_API_KEY`, `TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`, `RATE_LIMIT_HMAC_SECRET`, `ALLOWED_ORIGINS`, `FIRESTORE_DATABASE_ID`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `ENFORCE_APP_CHECK=true`, `VITE_SITE_URL`.
- [ ] **Bật GCP Billing Budget Alert & Firestore TTL Policy** trên trường `expiresAt` (`rateLimits`, `aiUsage`).
- [ ] **Bật Firestore PITR & Scheduled Backup** trước khi nạp dữ liệu học viên thật.

---

## 3. Điều kiện BẮT BUỘC trước khi mở rộng 100–1.000 người dùng / Thương mại hóa

- [ ] **Xử lý cảnh báo `bun audit --prod`** (5 lỗ hổng bắc cầu gồm `1 high` ở `@grpc/grpc-js@1.9.16`) và thêm bước `bun audit --prod` vào `.github/workflows/ci.yml`.
- [ ] **Kiểm thử thực tế trên thiết bị di động thật** (iPhone Safari iOS, Android Chrome) và đo **Lighthouse** trên URL HTTPS thật.
- [ ] **Thiết lập giám sát & cảnh báo tập trung** (Sentry `VITE_SENTRY_DSN` / Cloud Logging alerts cho 5xx, 429, chi phí AI).
- [ ] **Tích hợp & nghiệm thu cổng thanh toán Sandbox thực** (`PAYMENT_WEBHOOK_SECRET`) nếu mở bán gói trả phí.
