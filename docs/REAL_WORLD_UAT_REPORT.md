# DonDon HSK — PWA/Mobile Audit & Real-World UAT Report

- **Phiên bản mã nguồn**: `don-don-hsk` `v1.0.0`
- **Ngày kiểm chứng**: `2026-11-21`
- **Nguyên tắc trung thực**: Mọi hạng mục ghi rõ ranh giới giữa **(1) Đã xác minh thực tế trên Chromium / API / Unit Test trong sandbox** và **(2) Chưa thể xác minh trong sandbox (cần thiết bị thật, Live Firebase Auth/Firestore, hoặc nhà cung cấp AI/thanh toán thật)**.

---

## Phần 1 — Kiểm toán PWA & Trải nghiệm Di động (Phase G)

### 1.1. Những gì ĐÃ xác minh thực tế trong build & Chromium (`2026-11-21`)

| Hạng mục | Bằng chứng thực tế | Trạng thái |
| --- | --- | :---: |
| **PWA Build & Workbox Manifest** | `npm run build` sinh thành công `dist/sw.js` và `dist/manifest.webmanifest` với **Workbox precache `189` entries (`4.026,14 KiB`)**. | **PASS** |
| **Chiến lược Cache thông minh** | `dictionaryWorker-*.js` (`1.213,10 kB`) được loại khỏi precache và dùng runtime `CacheFirst`; toàn bộ `/api/*` dùng `NetworkOnly` để tránh trả dữ liệu cũ hoặc lỗi auth cache. | **PASS** |
| **Responsive Layout 4 Viewport** | Kiểm tra `playwright-cli` thực tế trên `12` tuyến × `4` kích thước (`1440×900`, `1366×768`, `768×1024`, `390×844`) = **`48 / 48` PASS**, `0` tràn ngang (`scrollWidth === innerWidth`), **`0` console errors, `0` warnings**. | **PASS** |
| **Ảnh chụp kiểm tra thị giác (Visual Inspection)** | Đã chụp và kiểm tra trực tiếp 4 ảnh: Landing (`1440`), Pricing (`1440`), Admin (`1440`), Mobile Dashboard (`390`) — bố cục sạch, không chồng chéo, không cắt chữ, thanh điều hướng di động hoạt động gọn gàng. | **PASS** |
| **SEO & Metadata nhất quán** | `index.html`, `src/utils/seoManager.ts`, `public/sitemap.xml`, `public/robots.txt` thống nhất tên miền cấu hình qua `VITE_SITE_URL`; `seoManager.test.ts` pass `3 / 3`. | **PASS** |

### 1.2. Những gì CHƯA xác minh được trong sandbox (Bắt buộc test trước/trong Pilot)

| Hạng mục | Lý do chưa thể kiểm chứng trong sandbox | Trạng thái |
| --- | --- | :---: |
| **iPhone Safari thật (iOS)** | Không có thiết bị iOS thật; cần kiểm tra `Add to Home Screen`, safe-area notch, Web Speech API / audio playback trên iOS Safari, cảm ứng viết chữ Hán (`HanziWriter`). | **NOT VERIFIED** |
| **Android Chrome thật** | Không có thiết bị Android thật; cần kiểm tra banner `Install App` (`beforeinstallprompt`), hành vi bàn phím ảo khi làm bài tập, ghi âm HSKK Speaking (`MediaRecorder`/micro). | **NOT VERIFIED** |
| **Chế độ Offline hoàn toàn (Airplane Mode)** | Cần cài PWA trên HTTPS thật, bật chế độ máy bay, reload ứng dụng, tra từ điển offline và kiểm tra thông báo rõ ràng cho các tính năng cần mạng (AI / nộp bài). | **NOT VERIFIED** |
| **Lighthouse Audit trên HTTPS thật** | Sandbox chạy `http://localhost:3000`; điểm Lighthouse thực tế (Performance, PWA, Accessibility, SEO) phải đo trực tiếp trên URL Production HTTPS sau khi deploy. | **NOT VERIFIED** |
| **Tối ưu kích thước từ điển (`4.026,14 KiB` precache)** | `hsk-dictionary-*.js` (`1.206,58 kB`) vẫn tách song song với `dictionaryWorker-*.js` (`1.213,10 kB`), khiến dung lượng tải khi tra từ lần đầu cao hơn mức tối ưu trên mạng 3G/4G yếu. | **PARTIAL / DEBT** |

---

## Phần 2 — Ma trận UAT Theo 3 Vai Trò Người Dùng (Phase J)

### 2.1. Vai trò Học sinh (Student Persona)

| # | Kịch bản người dùng | Bằng chứng đã chạy (`2026-11-21`) | Trạng thái | Ghi chú thực tế cần test trên Production |
| :-: | --- | --- | :---: | --- |
| S1 | Truy cập `/gioi-thieu` (Landing) và `/bang-gia` (Pricing) | `playwright-cli` `4/4` viewport PASS; Pricing hiển thị trung thực chế độ chưa mở thanh toán tự động | **PASS** | Kiểm tra tốc độ tải lần đầu trên 4G thật |
| S2 | Vào Dashboard `/`, điều hướng `/hoc`, `/tu-dien`, `/van-hoc`, `/shadowing`, `/ho-so`, `/cai-dat` | `npm run test:e2e` (`4/4` flow Chromium thật PASS) + `playwright-cli` `48/48` PASS | **PASS** | — |
| S3 | Học từ vựng HSK 1–6, Flashcard SRS, Daily Quests, Streak, Pomodoro nền | Unit/integration test trong `329/329` PASS + E2E trình duyệt PASS | **PASS** | Kiểm tra đồng bộ Firestore khi đăng nhập tài khoản thật trên 2 thiết bị |
| S4 | Tra từ điển & luyện viết chữ Hán (`HanziWriter`) | E2E trình duyệt + Web Worker dictionary PASS | **PASS** | Kiểm tra thao tác vẽ tay trên màn hình cảm ứng iOS/Android thật |
| S5 | Đăng nhập Google OAuth / Email thật & tham gia lớp bằng mã lớp | Logic auth/rules đã kiểm thử qua unit test & Local Rules Mirror (`10/10`) | **BLOCKED (Live Firebase)** | Phải chạy trên Firebase Auth + Firestore thật sau deploy |
| S6 | Làm bài tập lớp học, nộp bài, chấm tự động (`answerKeys` server-only) & xem điểm | Integration test submission/grading + `firestore.rules` khóa `answerKeys` PASS | **PARTIAL** | Cần chạy end-to-end với tài khoản học sinh & giáo viên thật trên Live Firestore |
| S7 | Hỏi AI trợ giảng, YouTube OpenQuiz, HSKK Speaking chấm điểm AI | Route auth, quota theo gói, prompt sanitization, AI Gateway routing đã test (`aiGatewayService.test.ts` + `hskStudyHelpers.test.ts` PASS) | **BLOCKED (Live LLM & Mic)** | Cần kiểm tra chất lượng phản hồi tiếng Việt/Trung với `GEMINI_API_KEY` thật & micro thật trên trình duyệt |
| S8 | Nâng cấp gói trả phí trên `/bang-gia` | Chế độ tự mua chưa nối cổng thanh toán trực tuyến; backend webhook HMAC raw-body & Firestore idempotency đã test (`saasCommercialization.test.ts` `5/5` PASS) | **BLOCKED (Payment Gateway)** | Chỉ khả dụng khi tích hợp cổng thanh toán thực tế ở giai đoạn Scale |

### 2.2. Vai trò Giáo viên (Teacher Persona)

| # | Kịch bản người dùng | Bằng chứng đã chạy (`2026-11-21`) | Trạng thái | Ghi chú thực tế cần test trên Production |
| :-: | --- | --- | :---: | --- |
| T1 | Truy cập `/giao-vien` khi chưa được cấp quyền | `playwright-cli` + auth middleware kiểm tra chặn truy cập trái phép | **PASS** | — |
| T2 | Ủy quyền giáo viên qua `TEACHER_EMAIL_ALLOWLIST` hoặc được Super Admin duyệt (`approvedBy`) | `superAdminSecurity.test.ts` (`3/3` PASS) xác minh cả 2 đường ủy quyền và từ chối ngay khi `role === 'revoked'` | **PASS (API/Unit)** | Cần kiểm tra trên Firebase Auth thật (custom claim + refresh ID token) |
| T3 | Tạo lớp học, quản lý học sinh, soạn bài tập, chấm bài trong Teacher Studio | Server route tests & UI rendering PASS | **PARTIAL** | Cần chạy kịch bản đầy đủ Tạo lớp → Học sinh nộp bài → Giáo viên chấm điểm trên Live Firestore |
| T4 | Tải lên tài liệu / tạo bài tập tự động bằng AI | Validate tệp, auth giáo viên, AI Gateway quota đã kiểm thử bằng unit/integration | **BLOCKED (Live Storage & LLM)** | Cần test upload tệp PDF/DOCX thật lên Firebase Storage (kiểm tra `storage.rules`) và tạo đề với `GEMINI_API_KEY` thật |

### 2.3. Vai trò Quản trị viên tối cao (Super Admin Persona)

| # | Kịch bản người dùng | Bằng chứng đã chạy (`2026-11-21`) | Trạng thái | Ghi chú thực tế cần test trên Production |
| :-: | --- | --- | :---: | --- |
| A1 | Truy cập `/admin` khi không thuộc `SUPER_ADMIN_EMAIL_ALLOWLIST` (kể cả khi giả mạo claim `role: 'super_admin'`) | `superAdminSecurity.test.ts` xác nhận trả `403`; UI `/admin` hiển thị đúng chính sách `SUPER_ADMIN_EMAIL_ALLOWLIST` | **PASS** | — |
| A2 | Chặn nâng quyền `admin` / `super_admin` qua API | `superAdminSecurity.test.ts` xác nhận `PATCH /api/admin/users/:uid/role` trả `400` | **PASS** | — |
| A3 | Khóa & mở khóa tài khoản người dùng | `superAdminSecurity.test.ts` xác minh gọi `updateUser(uid, { disabled: true })` + `revokeRefreshTokens(uid)`, và `verifyIdToken(token, true)` chặn token đã thu hồi | **PASS (Adapter/API)** | Cần kiểm tra thu hồi phiên thật trên Firebase Authentication Live |
| A4 | Duyệt & thu hồi quyền giáo viên | `superAdminSecurity.test.ts` xác minh giữ nguyên các custom claim khác khi set `role: 'teacher'` hoặc `role: null`, đồng thời thu hồi refresh token và ghi `adminAuditLogs` | **PASS (Adapter/API)** | Cần kiểm tra end-to-end trên Live Firebase Auth + Firestore |
| A5 | Tạm dừng / mở lại nhà cung cấp AI toàn hệ thống | `aiGatewayService.test.ts` xác minh lưu `platformSettings/aiProviders` trên Firestore, cache tối đa `30s`, áp dụng thật cho `callHybridAiModel` | **PASS (API/Unit)** | Cần kiểm tra đồng bộ giữa 2 instance Cloud Run sau khi deploy |
| A6 | Xem số liệu SaaS & nhật ký audit | `saasCommercialization.test.ts` xác minh đọc dữ liệu thật từ Firestore thay vì Map bộ nhớ | **PASS (API/Unit)** | Cần xác minh tốc độ truy vấn khi có >1.000 document |

---

## Phần 3 — Hướng dẫn hoàn tất UAT Thực tế (45 phút sau khi deploy Pilot)

Operator nên dùng đúng 3 tài khoản Google thật (1 Admin trong `SUPER_ADMIN_EMAIL_ALLOWLIST`, 1 Teacher trong `TEACHER_EMAIL_ALLOWLIST`, 1 Student thường) và 2 thiết bị di động (1 iPhone Safari, 1 Android Chrome) để đóng toàn bộ các mục `BLOCKED` / `PARTIAL` ở trên trước khi gửi link cho nhóm 10–30 người dùng đầu tiên:

1. **15 phút — Luồng Học sinh**: Đăng nhập Google → Học 5 từ HSK 1 → Lật Flashcard → Tra từ điển → Vẽ chữ Hán trên màn hình cảm ứng → Hỏi AI 1 câu → Reload trình duyệt xác nhận dữ liệu giữ nguyên.
2. **15 phút — Luồng Giáo viên**: Đăng nhập Teacher → Tạo 1 lớp thử nghiệm → Học sinh tham gia bằng mã lớp → Giao 1 bài tập có đáp án → Học sinh nộp bài → Xác nhận học sinh không đọc được `answerKeys` → Giáo viên xem & chấm bài → Upload 1 tệp tài liệu nhỏ xác nhận `storage.rules` hoạt động.
3. **10 phút — Luồng Super Admin**: Đăng nhập Admin → Vào `/admin` → Tạm dừng 1 provider AI và mở lại → Duyệt thử 1 tài khoản phụ làm giáo viên rồi thu hồi ngay → Khóa tài khoản phụ xác nhận bị đăng xuất/chặn API ngay.
4. **5 phút — PWA & Mobile**: Cài đặt icon ra màn hình chính trên iOS & Android → Bật chế độ máy bay kiểm tra mở app & tra từ điển offline → Chạy Lighthouse trên Chrome DevTools đối với domain HTTPS thật.
