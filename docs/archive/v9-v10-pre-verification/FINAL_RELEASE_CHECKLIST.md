# Danh sách Kiểm tra Phát hành Cuối cùng (`FINAL_RELEASE_CHECKLIST`)

**Trạng thái đề xuất**: **CONDITIONAL GO**
Mã nguồn, kiểm thử tự động, quy tắc bảo mật và trải nghiệm trình duyệt trong môi trường cục bộ đã **ĐẠT 100%**. Việc phát hành chính thức lên Production được phép tiến hành ngay sau khi chủ sở hữu hoàn tất **5 điều kiện hạ tầng bên ngoài** ở Mục 2.

---

## 1. Các cổng chất lượng ĐÃ ĐẠT (Đã kiểm chứng trực tiếp)

- [x] **Biên dịch & Kiểu tĩnh (`npm run lint`)**: `tsc --noEmit` — **0 lỗi**.
- [x] **Kiểm thử tự động (`npm test`)**: **322 / 322 tests PASS** (bao gồm 6 bộ test mới cho Dashboard Engine, HSK Content Engine, AI Gateway Resilience, Teacher Classroom Full Flow, Super Admin Security, SaaS Commercialization + toàn bộ bộ test bảo mật/chấm bài cũ).
- [x] **Firestore Security Rules (`npm run test:rules`)**: `eslint firestore.rules` **0 lỗi**, **10 / 10 tests PASS**.
- [x] **Build Production Frontend + PWA (`npm run build`)**: Thành công (`3.45s`, `1880` modules, Workbox precache `189` entries).
- [x] **Build Production Backend (`npm run build:server`)**: Thành công (`dist-server/server.js`, `674.9 kB`, `49ms`).
- [x] **Kiểm thử E2E Chromium (`npm run test:e2e`)**: **4 / 4 luồng trọng yếu PASS**, `0` pageerrors.
- [x] **Kiểm định trực quan đa màn hình (`playwright-cli`)**: Desktop `1440×900` và Mobile `390×844` trên `/gioi-thieu`, `/`, `/van-hoc`, `/bang-gia`, `/ho-so`, `/admin` — **0 lỗi console, 0 tràn ngang**.
- [x] **Kiểm tra CSP & SEO**: 0 inline `<script>` trong `index.html`, canonical + Schema.org JSON-LD động, `noindex, nofollow` cho các tuyến riêng tư, `robots.txt` và `sitemap.xml` hợp lệ.
- [x] **Kiểm tra Trung thực sản phẩm**: Không có nhận xét học viên giả, không có số liệu học tập giả, không có nút thanh toán giả, minh bạch giới hạn chấm thanh điệu nói, không hard-code secret hay email quản trị.
- [x] **Tài liệu kỹ thuật đầy đủ**: Đã hoàn thiện toàn bộ 16 tài liệu trong `/docs/`.

---

## 2. Các điều kiện BẮT BUỘC trước khi mở Production (Do chủ sở hữu thực hiện)

- [ ] **Cấu hình Secret Manager & Biến môi trường Production**: Đặt `GEMINI_API_KEY`, `TEACHER_EMAIL_ALLOWLIST`, `SUPER_ADMIN_EMAIL_ALLOWLIST`, `RATE_LIMIT_HMAC_SECRET`, `ALLOWED_ORIGINS`, `STRICT_FIRESTORE_AI_QUOTA=true`, `STRICT_SHARED_RATE_LIMIT=true`, `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `ENFORCE_APP_CHECK=true`.
- [ ] **Triển khai & Kiểm thử trên Firebase Staging/Prod thật**: Chạy `npm run deploy:rules` và xác minh Firestore Database ID hoạt động bình thường với Cloud Run ADC.
- [ ] **Xử lý cảnh báo gói phụ thuộc bắc cầu (`bun audit --prod`)**: Rà soát và áp dụng override/nâng cấp `@grpc/grpc-js` (>= `1.14.7`) cùng các gói build tools (`glob`, `minimatch`) trong bước release CI.
- [ ] **Đo Lighthouse thực tế trên URL HTTPS đã triển khai**: Ghi nhận điểm thực tế Performance, Accessibility, Best Practices, SEO trên môi trường thật.
- [ ] **Kích hoạt thanh toán thật (chỉ khi thương mại hóa)**: Cấu hình `PAYMENT_WEBHOOK_SECRET`, kết nối sandbox nhà cung cấp thanh toán và kiểm thử thực tế luồng webhook HMAC-SHA256 trước khi bật nút mua gói trên `/bang-gia`.
