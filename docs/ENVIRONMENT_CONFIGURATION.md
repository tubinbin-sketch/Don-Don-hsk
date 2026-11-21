# CẤU HÌNH MÔI TRƯỜNG & BÍ MẬT — DON DON HSK (`ENVIRONMENT_CONFIGURATION`)

- **Cập nhật**: `2026-11-21` (khớp `.env.example`, `server.ts`, `authAndRateLimitMiddleware.ts`, `storeAndGradingService.ts`, `aiGatewayService.ts`, `saasBillingService.ts`, `seoManager.ts`).
- **Quy tắc bảo mật**: **Tuyệt đối không commit tệp `.env` thật** và không đưa bất kỳ khóa bí mật máy chủ nào vào biến có tiền tố `VITE_` (vì Vite nhúng toàn bộ `VITE_*` vào bundle JS gửi xuống trình duyệt).

---

## 1. Bảng Biến Môi trường Bắt buộc cho Production

| Tên biến | Phạm vi | Mức bắt buộc | Vai trò & Hành vi Fail-Closed | Giá trị mẫu an toàn (KHÔNG phải thật) |
| :--- | :---: | :---: | :--- | :--- |
| `NODE_ENV` | Server | **Bắt buộc** | Đặt `production` để bật HSTS, CSP nghiêm ngặt, App Check fail-closed, Firestore AI Quota & Rate Limit fail-closed (không thể tắt bằng `=false`) | `production` |
| `GEMINI_API_KEY` | Server (Secret) | **Bắt buộc** | Khóa gọi Google Gemini cho trợ giảng 咚咚, chiết tự, gợi ý từ, đọc đề HSK | *(lấy từ Secret Manager)* |
| `FIREBASE_PROJECT_ID` | Server | **Bắt buộc** | Khớp project ID Firebase Auth/Firestore để xác thực `aud`/`iss` của ID Token | `gen-lang-client-0729047629` |
| `FIRESTORE_DATABASE_ID` | Server | **Bắt buộc** | Named Firestore Database ID (tránh lỗi `5 NOT_FOUND` nếu mặc định rơi về `(default)`) | `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Server (Secret) | **Bắt buộc trên Vercel** (tùy chọn trên Cloud Run nếu dùng ADC) | JSON Service Account cho Firebase Admin SDK (`firestore` + `auth` + `app-check`) | *(lưu trong Vercel Encrypted Env / Secret Manager)* |
| `TEACHER_EMAIL_ALLOWLIST` | Server | **Bắt buộc** | Danh sách email giáo viên (phân tách dấu phẩy). Để trống = `[]` (không ai bootstrap được quyền giáo viên) | `teacher1@school.edu.vn,teacher2@school.edu.vn` |
| `SUPER_ADMIN_EMAIL_ALLOWLIST` | Server | **Bắt buộc** | Nguồn xác thực **duy nhất** cho `/admin` và `/api/admin/*` (kèm `emailVerified === true`). Để trống = chặn toàn bộ | `admin@school.edu.vn` |
| `RATE_LIMIT_HMAC_SECRET` | Server (Secret) | **Bắt buộc** | Chuỗi bí mật `>= 16` ký tự dùng băm HMAC-SHA256 khóa IP/UID trong `rateLimits/*` (không lưu IP thô) | *(chuỗi ngẫu nhiên 32 byte hex từ `openssl rand -hex 32`)* |
| `ALLOWED_ORIGINS` | Server | **Bắt buộc** | Danh sách Origin được phép gọi các tuyến POST AI & lớp học (chống CSRF cross-site) | `https://don-don-hsk.vercel.app,https://dondon.example.vn` |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | Build-time + Server | **Bắt buộc khi bật App Check** | Site key reCAPTCHA Enterprise. Nếu `NODE_ENV=production` và `ENFORCE_APP_CHECK=true` mà thiếu khóa này, mọi request `/api/*` sẽ trả `401` | *(Site Key từ GCP reCAPTCHA Enterprise)* |
| `ENFORCE_APP_CHECK` | Server | **Bắt buộc** | Mặc định `true` trên Production. Chỉ tạm đặt `false` trong giai đoạn Staging chưa gắn reCAPTCHA (sẽ in cảnh báo bảo mật) | `true` |
| `VITE_SITE_URL` | Build-time (Client) | **Khuyến nghị bắt buộc** | Origin dùng cho `<link rel="canonical">` và OpenGraph URL trong `seoManager.ts` | `https://don-don-hsk.vercel.app` |

---

## 2. Biến Tùy chọn — AI Fallback, Thanh toán & Giám sát

| Tên biến | Phạm vi | Mặc định | Mục đích |
| :--- | :---: | :---: | :--- |
| `ANTHROPIC_API_KEY` | Server (Secret) | *(trống)* | Nhà cung cấp AI dự phòng 1 (Claude). Bỏ trống = tự dùng Gemini. |
| `GROQ_API_KEY` | Server (Secret) | *(trống)* | Nhà cung cấp AI dự phòng 2 (Groq). |
| `AI_PROVIDER_MODE` | Server | `fallback` | `fallback` \| `anthropic-first` \| `parallel`. |
| `AI_DAILY_LIMIT` | Server | Theo gói (`free`: `20`) | Ghi đè trần số lượt gọi AI/ngày cho gói **miễn phí (`free`)** (hữu ích để siết chi phí khẩn cấp). Các gói trả phí (`student_pro`: `120`, `teacher`: `250`, `center`: `1000`) lấy theo bảng gói server. |
| `GEMINI_CHAT_MODELS` / `GEMINI_FAST_MODELS` | Server | `aiModelConfig.ts` | Ghi đè danh sách model theo thứ tự thử mà không cần sửa code khi nhà cung cấp ngừng model cũ. |
| `PAYMENT_WEBHOOK_SECRET` | Server (Secret) | *(trống)* | Khóa bí mật `>= 16` ký tự xác thực HMAC-SHA256 trên raw Buffer cho `POST /api/payments/webhook`. Bỏ trống -> webhook trả `503` fail-closed và `/api/plans` báo `paymentGatewayConfigured: false`. |
| `MAX_SUBMISSION_ATTEMPTS` | Server | `1` | Số lượt nộp tối đa mặc định cho mỗi bài tập nếu giáo viên không cấu hình riêng. |
| `STRICT_FIRESTORE_AI_QUOTA` | Server | `true` ở Prod | Trên Production **luôn cưỡng chế `true`** (bỏ qua nếu đặt `false`). |
| `STRICT_SHARED_RATE_LIMIT` | Server | `true` ở Prod | Trên Production **luôn cưỡng chế `true`** (bỏ qua nếu đặt `false`). |
| `VITE_SENTRY_DSN` | Build-time (Client) | *(trống)* | DSN Sentry để nhận lỗi trình duyệt ngoài kênh `/api/client-errors`. Bỏ trống = tắt sạch, không cảnh báo. |
| `PORT` | Server | `3000` | Cloud Run tự đặt `8080`. |

---

## 3. Phân tách Cấu hình Giữa 3 Môi trường

| Thuộc tính | Development | Staging | Production |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` | `production` |
| `ENFORCE_APP_CHECK` | `false` | `true` (với debug token hoặc site key staging) | `true` (bắt buộc) |
| `STRICT_FIRESTORE_AI_QUOTA` | `false` (cho phép RAM fallback cục bộ) | `true` | `true` (cưỡng chế cứng trong code) |
| `STRICT_SHARED_RATE_LIMIT` | `false` | `true` | `true` (cưỡng chế cứng trong code) |
| `AI_DAILY_LIMIT` (gói Free) | `20`–`60` | `20` | `15`–`20` (khuyến nghị `15` trong giai đoạn Pilot) |
| `PAYMENT_WEBHOOK_SECRET` | Trống hoặc khóa test | Khóa Sandbox riêng | Khóa Production riêng (hoặc để trống nếu chưa thu phí) |
| Firebase Project & DB | Local Emulator / Dev | Project Staging riêng | Project Production riêng (tuyệt đối không dùng chung dữ liệu test) |

---

## 4. Checklist Xác minh Biến Môi trường Trước Khi Khởi chạy

- [ ] Không có biến bí mật nào (`*_API_KEY`, `*_SECRET`, `*_SERVICE_ACCOUNT_*`) mang tiền tố `VITE_`.
- [ ] `VITE_FIRESTORE_DATABASE_ID` **không bị gán nhầm** tên Storage bucket (`*.firebasestorage.app`).
- [ ] `SUPER_ADMIN_EMAIL_ALLOWLIST` và `TEACHER_EMAIL_ALLOWLIST` chỉ chứa các email thực tế đã xác minh (`emailVerified: true`), không dùng email mẫu `@example.com`.
- [ ] `RATE_LIMIT_HMAC_SECRET` có độ dài tối thiểu 32 ký tự ngẫu nhiên, khác nhau giữa Staging và Production.
- [ ] `ALLOWED_ORIGINS` khớp chính xác giao thức `https://` và hostname của domain triển khai (không dư dấu `/` cuối).
