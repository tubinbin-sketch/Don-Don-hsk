# Báo cáo Sẵn sàng Sản xuất — DonDon HSK (`PRODUCTION_READINESS_REPORT`)

- **Ngày kiểm chứng đồng bộ**: `2026-11-21` (Phiên bản `package.json`: `1.0.0`)
- **Bản lưu lịch sử trước nghiệm thu V10**: [`docs/archive/v9-v10-pre-verification/PRODUCTION_READINESS_REPORT.md`](./archive/v9-v10-pre-verification/PRODUCTION_READINESS_REPORT.md)
- **Phán quyết tổng thể**: **CONDITIONAL GO** — Mã nguồn đạt chất lượng cao và đã vượt qua toàn bộ kiểm thử tự động trong sandbox; **CHƯA được phép mở Production công khai** trước khi chủ sở hữu hoàn tất các hạng mục hạ tầng, bảo mật và cấu hình môi trường bên ngoài ở Mục 2 (xem chi tiết tại [`PRODUCTION_DEPLOYMENT_REPORT.md`](./PRODUCTION_DEPLOYMENT_REPORT.md) và [`ENGINEERING_VERIFICATION_REPORT.md`](./ENGINEERING_VERIFICATION_REPORT.md)).

---

## 1. Tổng hợp Kết quả Kiểm định Thực tế (Cùng 1 lượt chạy ngày `2026-11-21`)

| Hạng mục kiểm định | Lệnh thực thi | Exit code | Kết quả thực tế | Trạng thái |
| :--- | :--- | :---: | :--- | :---: |
| Khóa gói phụ thuộc (`bun.lock`) | `bun install --frozen-lockfile` | `0` | `Checked 735 installs across 830 packages (no changes)` (`54ms`) | **PASS** |
| Kiểm tra kiểu tĩnh TypeScript (`strict`) | `npm run lint` (`tsc --noEmit`) | `0` | `0` lỗi trên cả Frontend (`src/`) và Backend (`server/`) | **PASS** |
| Kiểm thử đơn vị, tích hợp & bảo mật | `npm test` | `0` | **329 / 329** tests PASS, `13` suites, `0` fail, `0` skip (`25,83s`) | **PASS** |
| Kiểm tra Firestore Security Rules | `npm run test:rules` | `0` | `eslint firestore.rules`: `0` lỗi; `10 / 10` tests PASS qua `FirestoreRulesLocalVerifier` (`1,29s`) — **KHÔNG phải Live Firebase Emulator** (container không có Java JDK) | **PASS CỤC BỘ (CHƯA EMULATOR)** |
| Đóng gói Production Frontend + PWA | `npm run build` (`vite build && npm run build:server`) | `0` | `1.880` modules (`4,31s`); `index-*.js` `334,45 kB` (`92,31 kB` gzip); Workbox precache `189` entries (`4.026,14 KiB`) | **PASS** |
| Đóng gói Production Backend | `npm run build:server` (`esbuild`) | `0` | `dist-server/server.js` (`694,3 kB`) trong `64ms` | **PASS** |
| Kiểm thử E2E trình duyệt thật (Chromium) | `npm run test:e2e` | `0` | **4 / 4** luồng trọng yếu PASS, `0` pageerrors (`48,94s`) | **PASS** |
| Kiểm định giao diện & responsive (`playwright-cli`) | 12 tuyến × 4 viewport (`1440×900`, `1366×768`, `768×1024`, `390×844`) | `0` | **48 / 48** tổ hợp: `0` tràn ngang (`scrollWidth === innerWidth`), `0` lỗi console | **PASS** |
| Kiểm toán gói phụ thuộc Production | `bun audit --prod` | `1` | **5 lỗ hổng bắc cầu** (`1 high`: `@grpc/grpc-js@1.9.16`, `2 moderate`: `glob`, `minimatch`, `2 low`: `@grpc/grpc-js`, `fast-xml-parser`) | **CẦN XỬ LÝ / THEO DÕI** |

---

## 2. Những hạng mục CHƯA thể tự xác minh trong Sandbox (Điều kiện Bắt buộc trước Go-Live)

1. **Live Firebase Firestore Emulator & Triển khai Rules thật**: Container không có Java JDK nên `firestore.rules` và `storage.rules` mới kiểm tra bằng phân tích tĩnh (`eslint`) + bộ mô phỏng cục bộ (`FirestoreRulesLocalVerifier`). Bắt buộc chạy GitHub Actions CI (có Java 21 + `firebase-tools emulators:exec`) và triển khai `firebase deploy --only firestore:rules,storage` trên Firebase Project thật.
2. **Biến môi trường & Secret Manager Production**: Thiết lập đầy đủ `GEMINI_API_KEY` (khuyến nghị thêm `ANTHROPIC_API_KEY`/`GROQ_API_KEY`), `TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`, `RATE_LIMIT_HMAC_SECRET`, `ALLOWED_ORIGINS`, `FIRESTORE_DATABASE_ID=ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `ENFORCE_APP_CHECK=true`, `VITE_SITE_URL`.
3. **Cập nhật workflow Cloud Run (`deploy-cloud-run.yml`)**: Hiện workflow chưa truyền `SUPER_ADMIN_EMAIL_ALLOWLIST`, `FIRESTORE_DATABASE_ID`, `ANTHROPIC_API_KEY`/`GROQ_API_KEY` và `PAYMENT_WEBHOOK_SECRET`.
4. **Rà soát lỗ hổng bắc cầu (`bun audit --prod`)**: `@grpc/grpc-js@1.9.16` (`high`) xuất phát từ nhánh `firebase > @firebase/firestore-compat > @firebase/firestore` (còn `firebase-admin` đang dùng `1.14.7` đã vá). Cần theo dõi bản nâng cấp `firebase` hoặc kiểm tra loại bỏ nhánh compat trong vòng phát hành tiếp theo.
5. **Kiểm thử trên thiết bị thật & URL HTTPS thật**: Chưa kiểm chứng iPhone Safari thực tế, Android Chrome thực tế, Lighthouse trên URL HTTPS thật, GCP Billing Budget Alert, Firestore PITR/Backup & TTL Policy trên `expiresAt`.
6. **Cổng thanh toán thực tế (chỉ khi bật thương mại hóa)**: Hiện hệ thống chỉ sẵn sàng hạ tầng webhook HMAC-SHA256 trên raw body + lưu Firestore transactional (`subscriptions/{uid}`, `paymentEvents/{eventId}`), chưa kết nối đối tác thanh toán live; trang `/bang-gia` công khai trung thực trạng thái này.
