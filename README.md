# Don Don HSK · 咚咚汉语 — Học tiếng Trung vui mỗi ngày

> Thương hiệu: tên **Don Don HSK** (咚咚 — tiếng trống "tùng tùng"), linh vật và trợ giảng AI là chú trống nhỏ **Don Don**. Màu chủ đạo cam trống `#B93C0B` trên nền giấy ấm `#FAF7F2`; chế độ tối dùng cam `#FB8C4E`. Logo: `public/icon.svg`.

Ứng dụng web học tiếng Trung HSK 1–9 dành cho lớp học (**React 19 + Vite + Tailwind CSS v4 + Express + Firebase Auth & Cloud Firestore + Gemini AI**), thiết kế sẵn sàng triển khai trên **Google Cloud Run**.

---

## 1. Kiến trúc & Tính năng chính

1. **Xác thực Tài khoản (Firebase Authentication)**:
   - **Giáo viên**: Đăng nhập bằng tài khoản Google (`GoogleAuthProvider`), tự động khởi tạo hồ sơ giáo viên và lớp học trên Firestore. (Đã loại bỏ hoàn toàn cơ chế mã PIN cũ).
   - **Học sinh**: Tham gia lớp bằng **Mã lớp (`joinCode`) + Mã học viên (`studentCode`, VD: `HV-001`)** do giáo viên cấp (sử dụng Firebase Anonymous Auth hoặc Google Auth để cấp `uid` riêng biệt cho từng học sinh). Học sinh không thể chọn tên của học sinh khác để làm bài hộ.
   - **Chế độ Bản Demo (`🧪 Xem bản demo`)**: Chạy dữ liệu mẫu 12 học viên hoàn toàn trong bộ nhớ tạm để trải nghiệm nhanh mà không ghi lên Firestore.

2. **Cơ sở dữ liệu thời gian thực & Offline Cache (Cloud Firestore)**:
   - `teachers/{uid}`: Hồ sơ giảng viên.
   - `classes/{classId}`: `{ teacherUid, name, hskLevel, joinCode }`.
   - `classes/{classId}/students/{studentUid}`: `{ name, studentCode, hskLevel, joinedAt }`.
   - `classes/{classId}/decks/{deckId}`: Bộ thẻ bài giảng từ vựng của giáo viên.
   - `classes/{classId}/assignments/{assignmentId}`: Đề bài tập về nhà đã giao.
   - `classes/{classId}/submissions/{submissionId}`: `{ studentUid, assignmentId, score, answersJson, submittedAt }` — học sinh chỉ được tạo bài nộp của chính mình, không sửa được điểm sau khi nộp và không đọc được bài làm của bạn khác.
   - `classes/{classId}/leaderboard/{studentUid}`: Bảng xếp hạng lớp chỉ công khai `{ name, studentCode, hskLevel, score, timeSeconds, streak }`.
   - `users/{studentUid}/srs/{wordId}`: Tiến độ ôn tập Flashcard SRS & trạng thái "đã thuộc" cá nhân của từng học sinh.
   - Bật sẵn **Firestore Offline Persistence (`persistentLocalCache`)** giúp học viên tra từ và ôn Flashcard ngay cả khi mất mạng.

3. **Công cụ Di chuyển Dữ liệu Cũ (`📂 Chuyển JSON cũ lên Firestore`)**:
   - Giáo viên bấm nút **`📂 Chuyển JSON cũ lên Firestore`** trong trang Quản lý lớp (`/giao-vien/lop/:classId`) và chọn file `classroom-state.json` hoặc `HANU_HSK3_Full_Backup_*.json` để tự động tạo lớp, danh sách học sinh, bài tập và bộ từ vựng trên Firestore.

4. **Định tuyến URL (`react-router-dom`)**:
   - `/hoc`: Học từ vựng, ngữ pháp & Luyện viết chữ Hán ô Mễ Tự Cách.
   - `/flashcard`: Ôn tập Flashcard SRS & Sổ tay từ khó (错题本).
   - `/bai-tap` & `/bai-tap/:id`: Đấu trường Bài tập HSK 3.0 (`/bai-tap/homework`, `/bai-tap/sentence-builder`, `/bai-tap/speedtest`, `/bai-tap/leaderboard`).
   - `/giao-vien/soan-bai`: Studio Soạn bài giảng của Giáo viên.
   - `/giao-vien/lop/:classId`: Quản lý lớp học, giao bài và sổ điểm.
   - `/dang-nhap`: Cổng đăng nhập Giáo viên / Học sinh.
   - Hỗ trợ đầy đủ nút Back / Forward của trình duyệt và trang `404` khi nhập sai URL.

5. **Bảo vệ API Gemini AI & Dữ liệu Nét chữ / Hình minh họa Nội bộ**:
   - Các endpoint `/api/hanzi/enrich`, `/api/hanzi/suggest`, `/api/binbin/chat` yêu cầu header `Authorization: Bearer <Firebase ID Token>`, được xác thực phía server bằng `firebase-admin` và giới hạn lượt gọi theo `uid` (theo phút & theo ngày qua `AI_DAILY_LIMIT`).
   - Dữ liệu nét viết chữ Hán được phục vụ trực tiếp từ gói `hanzi-writer-data` tại `/hanzi-data/:char.json` (không phụ thuộc `cdn.jsdelivr.net`).
   - Tranh từ vựng WebP trong `public/illustrations/` được lưu vào bộ nhớ đệm khi xem. Với từ chưa có tranh riêng, ứng dụng tìm thêm ảnh trên Wikipedia tiếng Trung và hiển thị nguồn Wikimedia.

---

## 2. Hướng dẫn tạo Firebase Project từ đầu (Từng bước)

1. Truy cập [Firebase Console](https://console.firebase.google.com/) và bấm **Add project** (hoặc chọn Google Cloud project hiện có).
2. **Bật Authentication**:
   - Vào **Build → Authentication → Get started**.
   - Trong tab **Sign-in method**, bật:
     - **Google** (dành cho Giáo viên và Học sinh đăng nhập bằng Google).
     - **Anonymous** (dành cho Học sinh tham gia nhanh bằng Mã lớp + Mã học viên).
   - Trong tab **Settings → Authorized domains**, thêm tên miền Cloud Run của bạn (ví dụ: `your-service-xyz.a.run.app`).
3. **Tạo Cloud Firestore Database**:
   - Vào **Build → Firestore Database → Create database**.
   - Chọn vị trí (ví dụ `asia-southeast1` hoặc `nam5`) và khởi tạo ở chế độ **Production mode**.
4. **Triển khai Firestore Security Rules**:
   - Sao chép nội dung file `firestore.rules` trong repo vào tab **Rules** trên Firebase Console và bấm **Publish** (hoặc chạy `firebase deploy --only firestore:rules`).
5. **Lấy cấu hình Web App**:
   - Vào **Project Settings → General → Your apps → Web app (`</>`)**.
   - Điền các giá trị vào file `.env` (theo mẫu `.env.example`) hoặc cập nhật `firebase-applet-config.json`.
6. **Cấu hình Firebase App Check (reCAPTCHA Enterprise) — Bắt buộc trên Production**:
   - **Điều gì xảy ra nếu `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` bị để trống trên Production (`NODE_ENV=production`)?**:
     1. Ở **Frontend (`src/firebase.ts`)**: Khi `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` rỗng (hoặc ngắn hơn 20 ký tự), `initializeAppCheck(app, ...)` không được khởi tạo (`appCheckInstance = null`), dẫn tới mọi request gửi lên `/api/*` chỉ đính kèm header rỗng `X-Firebase-AppCheck: ""`.
     2. Ở **Backend (`server/middleware/authAndRateLimitMiddleware.ts`)**: Khi `NODE_ENV=production`, hàm `shouldEnforceAppCheck()` mặc định bật chế độ **fail-closed (`true`)**. Hàm `verifyRequestAppCheck()` sẽ từ chối mọi request thiếu token App Check hợp lệ và trả về **`HTTP 401 Unauthorized: Missing or invalid Firebase App Check token`** cho tất cả các API (`/api/teachers/bootstrap`, `/api/classes/join`, `/api/assignments/start`, `/api/submissions`, `/api/hanzi/*`, `/api/binbin/chat`), đồng thời in cảnh báo `[SECURITY CONFIG WARNING]` ra log server.
   - **Cách cấu hình chuẩn trên Production (Khuyến nghị)**:
     1. Vào [Google Cloud Console → reCAPTCHA Enterprise](https://console.cloud.google.com/security/recaptcha) và tạo một **Web Site Key (Score-based /無 checkbox)** cho tên miền Cloud Run / custom domain của bạn.
     2. Vào **Firebase Console → Build → App Check → Apps**, chọn ứng dụng Web của bạn, bấm **Register** với **reCAPTCHA Enterprise** và dán Site Key vừa tạo.
     3. Truyền biến `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=<SITE_KEY_CỦA_BẠN>` **cả lúc `vite build` (build-time)** lẫn trong môi trường chạy Cloud Run, giữ `ENFORCE_APP_CHECK=true`.
   - **Chế độ chuyển tiếp tạm thời (Chỉ dùng khi chưa kịp cấp reCAPTCHA Enterprise Site Key)**:
     - Đặt tường minh `ENFORCE_APP_CHECK=false` trong biến môi trường Cloud Run để tạm tắt kiểm tra App Check (server sẽ ghi `[SECURITY WARNING]` vào log để nhắc quản trị viên bật lại ngay khi có Site Key).

---

## 3. Chạy thử tại máy cục bộ (Local Development & Firebase Emulator)

CI dùng Node.js 22 và Bun 1.4.4. Dùng `bun.lock` để cài đúng bộ thư viện của dự án.

```bash
bun install --frozen-lockfile
npm run dev
```

Nếu chỉ có npm, dùng `npm install` thay cho bước cài bằng Bun. Mở `http://localhost:3000`. Có thể thử bài học, tra từ và xem tranh bằng dữ liệu cục bộ. Khi cần dịch vụ thật, tạo `.env` từ `.env.example` nếu chưa có, điền cấu hình phù hợp rồi khởi động lại máy chủ. Giữ các khóa bí mật ngoài Git.

### Chạy kiểm thử tự động (`npm test`), Firestore Rules & E2E Trình duyệt thật (`npm run test:e2e`):

```bash
# 1. Chạy toàn bộ unit & security tests (Tone Sandhi, SRS, AI Auth/UID Quota, Hanzi Data, Client Error Sanitizer)
npm test

# 2. E2E dùng máy chủ phát triển trên cổng 3000 hoặc tự chạy máy chủ nếu cổng trống
# Nếu máy chưa có Playwright và Chromium, cài cho môi trường kiểm thử
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:e2e

# Có thể dùng Chromium đã cài sẵn trên Linux
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="$(command -v chromium)" npm run test:e2e

# 3. Kiểm thử Firestore Security Rules với Emulator:
npx firebase-tools emulators:exec --only firestore "npm run test:rules"
```

---

## 4. Vận hành Production: Triển khai Cloud Run, Firestore Rules, App Check & Giám sát

### 4.1. Cho web chạy đủ chức năng (Gộp PR #7 + Đăng `firestore.rules` + Bật App Check + Deploy Cloud Run)

Dự án cung cấp sẵn script tự động `scripts/deploy-cloudrun.sh` thực hiện trọn gói 5 bước:
1. Gộp PR #7 (đã bao gồm PR #6) vào nhánh `main` nếu đang mở.
2. Kiểm tra hoặc tự động khởi tạo khóa **reCAPTCHA Enterprise Web Site Key** (`gcloud recaptcha keys create`) cho `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. (Server cũng cung cấp endpoint `GET /api/public-config` để client tự động kích hoạt `ReCaptchaEnterpriseProvider` ngay cả khi khóa được cấu hình ở biến môi trường runtime).
3. Kiểm tra cú pháp và đăng file `firestore.rules` lên Firebase (`npm run deploy:rules`).
4. Chạy `npm test` và build bản Production.
5. Deploy lên Google Cloud Run với `ENFORCE_APP_CHECK=true`.

```bash
# Chạy trọn gói: Gộp PR #7 + Đăng firestore.rules + Bật App Check + Deploy Cloud Run
VITE_RECAPTCHA_ENTERPRISE_SITE_KEY="6Lc..." \
TEACHER_EMAIL_ALLOWLIST="teacher@example.edu.vn" \
npm run deploy:cloudrun

# Hoặc chỉ đăng riêng file firestore.rules lên Firebase:
npm run deploy:rules
```

**Cách nhanh trong Google Cloud Shell:** `TEACHER_EMAIL_ALLOWLIST="giao.vien@gmail.com" bash scripts/deploy-cloud-run.sh`: tự bật dịch vụ, lưu Gemini key vào Secret Manager, build bằng Cloud Build (`Dockerfile`, `cloudbuild.yaml`) rồi deploy. Hướng dẫn đầy đủ: [docs/DEPLOY_CLOUD_RUN.md](docs/DEPLOY_CLOUD_RUN.md).

### 4.2. Biết ngay khi web hỏng (Giám sát lỗi trình duyệt, Cảnh báo ngân sách 5 USD & E2E CI)

1. **Ghi lỗi phía trình duyệt về Google Cloud Logging / Error Reporting & Sentry (`src/utils/clientErrorReporter.ts` + `POST /api/client-errors`)**:
   - Mọi lỗi không bắt được trên trình duyệt (`window.onerror`, `unhandledrejection`) và lỗi render trong `AppErrorBoundary` / `LazyErrorBoundary` đều được tự động lọc bỏ thông tin nhạy cảm (email, SĐT, token, API key), chống trùng lặp trong 60 giây và gửi về `POST /api/client-errors`.
   - Server ghi bản ghi chuẩn **Google Cloud Error Reporting** (`severity: "ERROR"`, `@type: ".../ReportedErrorEvent"`) để Google Cloud tự động gom nhóm stack trace và gửi cảnh báo khi người dùng gặp lỗi. Nếu cấu hình thêm `VITE_SENTRY_DSN`, lỗi cũng được chuyển tiếp đồng thời lên Sentry.
2. **Bật cảnh báo ngân sách Google Cloud (Mặc định 5 USD/tháng)**:
   ```bash
   # Tạo cảnh báo ngân sách ở các ngưỡng 50%, 90% và 100% của mức 5 USD/tháng:
   MONTHLY_BUDGET_USD=5 npm run setup:budget
   ```
3. **Kiểm thử E2E trên trình duyệt thật trong CI (`.github/workflows/ci.yml`)**:
   - Bên cạnh kiểm tra kiểu tĩnh, unit test và luật Firestore, pipeline CI khởi chạy trình duyệt Chromium thật (`npm run test:e2e`) để bấm thử 3 luồng cốt lõi như người dùng thật: **Đăng nhập (`/dang-nhap`) → Học Flashcard SRS (`/flashcard`) → Làm & Nộp bài tập (`/bai-tap`)**.

---

## 5. Tài liệu Kỹ thuật, Bảo mật & Báo cáo Kiểm toán (`docs/`)

Toàn bộ tài liệu kiến trúc bảo mật, báo cáo ổn định hệ thống V9 và bộ kiểm toán tổng thể sản phẩm V1 được lưu tại:

- **Báo cáo Ổn định Hệ thống Cuối cùng (V9)**: [`FINAL_STABILIZATION_REPORT.md`](./FINAL_STABILIZATION_REPORT.md)
- **Bộ Kiểm toán Tổng thể Sản phẩm & Lộ trình Nâng cấp (Master Project Audit V1 — 9 tài liệu)**: [`docs/product-audit/MASTER_AUDIT_REPORT.md`](./docs/product-audit/MASTER_AUDIT_REPORT.md)
- **Đặc tả Kiến trúc Bảo mật & Phân quyền (Hợp nhất)**: [`docs/SECURITY_SPEC.md`](./docs/SECURITY_SPEC.md)
- **Báo cáo Rà soát Bảo mật Cuối cùng**: [`docs/FINAL_SECURITY_REVIEW.md`](./docs/FINAL_SECURITY_REVIEW.md)
- **Báo cáo Kiểm toán & Nâng cấp Hệ thống**: [`docs/UPGRADE_AUDIT.md`](./docs/UPGRADE_AUDIT.md)
- **Chính sách Bảo vệ Dữ liệu & Tuân thủ**: [`docs/DATA_PROTECTION.md`](./docs/DATA_PROTECTION.md)
- **Chính sách Quyền riêng tư**: [`docs/PRIVACY_POLICY.md`](./docs/PRIVACY_POLICY.md)
- **Hệ thống Thiết kế Giao diện (Design System)**: [`docs/DESIGN.md`](./docs/DESIGN.md)
- **Nhật ký Thay đổi (Changelog)**: [`docs/CHANGELOG.md`](./docs/CHANGELOG.md)

> **Lưu ý kiểm toán gói phụ thuộc**: Repository sử dụng `bun.lock` (không kèm `package-lock.json`), vì vậy lệnh `npm audit` sẽ báo `ENOLOCK`. Trong CI/CD hoặc máy phát triển, dùng `bun audit` hoặc `npm i --package-lock-only && npm audit --omit=dev`.



