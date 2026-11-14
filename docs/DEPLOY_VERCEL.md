# Triển khai trên Vercel

Repo đã nối với Vercel: mỗi lần merge vào `main` sẽ tự deploy lên
**https://don-don-hsk.vercel.app**, còn mỗi PR có một bản xem trước riêng.

`vercel.json` lo phần cấu hình:

- **Web app**: build bằng `npm run build`, phục vụ tĩnh từ `dist/`. Mọi đường dẫn
  như `/hoc`, `/flashcard`, `/bai-tap/...` đều mở được app, kể cả khi tải lại trang.
- **API**: `/api/*` và `/healthz` chạy chính máy chủ Express (`server.ts`, bản
  bundle `dist-server/server.js`) trong hàm `api/index.js`.
- **Dữ liệu nét chữ**: `/hanzi-data/*` lấy từ CDN jsDelivr (gói `hanzi-writer-data@2.0.1`).

## Biến môi trường (Vercel → Project → Settings → Environment Variables)

Không cần biến nào thì web vẫn mở được; khi đó trợ giảng AI trả lời offline và
lớp học dùng dữ liệu trên máy. Để bật đủ tính năng máy chủ, thêm:

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `GEMINI_API_KEY` | có (cho AI) | Khoá Gemini. Đánh dấu *Sensitive*. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | có (cho lớp học, chấm bài) | Toàn bộ JSON của service account Firebase Admin, dán trên một dòng. *Sensitive*. |
| `TEACHER_EMAIL_ALLOWLIST` | có | Email giáo viên, cách nhau bằng dấu phẩy. |
| `ENFORCE_APP_CHECK` | có nếu chưa có reCAPTCHA | Đặt `false` khi chưa có `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, nếu không mọi lệnh `/api` bị từ chối 401. |
| `RATE_LIMIT_HMAC_SECRET` | nên có | Chuỗi ngẫu nhiên ≥ 16 ký tự. *Sensitive*. |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | không | Site key App Check (công khai, dùng lúc build). |
| `AI_DAILY_LIMIT`, `MAX_SUBMISSION_ATTEMPTS` | không | Mặc định giống Cloud Run (60 và 1). |

Sau khi thêm hoặc đổi biến, bấm **Redeploy** bản production để áp dụng.

## Firebase

Trong Firebase Console → Authentication → Settings → **Authorized domains**,
thêm `don-don-hsk.vercel.app` (và tên miền riêng nếu có), nếu không đăng nhập
Google sẽ báo `auth/unauthorized-domain`.

## Kiểm tra nhanh

- `https://don-don-hsk.vercel.app/healthz` trả về JSON.
- Mở thẳng `https://don-don-hsk.vercel.app/flashcard` không bị 404.

Cloud Run (`docs/DEPLOY_CLOUD_RUN.md`) vẫn dùng được song song nếu cần.
