# Hướng dẫn Triển khai Production — DonDon HSK (`DEPLOYMENT_GUIDE`)

Tài liệu quy trình triển khai chuẩn cho **DonDon HSK** trên **Google Cloud Run** (khuyến nghị vì chạy đồng nhất cả SPA, Express API, AI Gateway và Webhook) kết hợp **Firebase Auth + Cloud Firestore**.

---

## 1. Điều kiện tiên quyết

1. Dự án GCP / Firebase đã kích hoạt **Firebase Authentication** (Google Sign-In + Anonymous cho chế độ thử nghiệm nếu cần), **Cloud Firestore** (`firestoreDatabaseId` khớp `firebase-applet-config.json`), **App Check (reCAPTCHA Enterprise)** và **Secret Manager**.
2. Đã cài đặt `gcloud` CLI, `firebase-tools` và Node.js `>= 20`.
3. **Không bao giờ** lưu khóa bí mật vào kho Git hay tệp `.env` commit.

---

## 2. Cấu hình Biến môi trường & Secret Manager

| Biến | Bắt buộc ở Prod | Nơi lưu | Mô tả |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Có | Cloud Run Env | Đặt `production` |
| `GEMINI_API_KEY` | Có | Secret Manager | Khóa API Gemini cho trợ giảng & chấm nháp AI |
| `ANTHROPIC_API_KEY` | Tùy chọn | Secret Manager | Khóa Claude dự phòng khi Gemini quá tải |
| `TEACHER_EMAIL_ALLOWLIST` | Có | Cloud Run Env / Secret | Danh sách email giáo viên hợp lệ, cách nhau bằng dấu phẩy |
| `SUPER_ADMIN_EMAIL_ALLOWLIST` | Có | Secret Manager | Danh sách email Super Admin cho `/admin` và `/api/admin/*` |
| `RATE_LIMIT_HMAC_SECRET` | Có | Secret Manager | Chuỗi ngẫu nhiên >= 32 byte để băm khóa rate limit |
| `PAYMENT_WEBHOOK_SECRET` | Khi bật thanh toán | Secret Manager | Khóa HMAC-SHA256 xác thực `POST /api/payments/webhook` |
| `ALLOWED_ORIGINS` | Có | Cloud Run Env | Tên miền HTTPS chính thức (vd: `https://dondonhsk.vn`) |
| `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` | Khuyến nghị | Build Arg + Env | Site key cho Firebase App Check |
| `ENFORCE_APP_CHECK` | Khuyến nghị | Cloud Run Env | `true` khi đã gắn App Check |
| `STRICT_FIRESTORE_AI_QUOTA` | Có | Cloud Run Env | `true` để dùng quota đa instance trên Firestore |
| `STRICT_SHARED_RATE_LIMIT` | Có | Cloud Run Env | `true` để dùng rate limit dùng chung trên Firestore |

---

## 3. Quy trình Triển khai từng bước

### Bước 1: Kiểm tra cổng chất lượng cục bộ / CI
```bash
npm run lint
npm test
npm run test:rules
npm run build
```

### Bước 2: Triển khai Firestore Security Rules
```bash
npm run deploy:rules
```
Xác nhận `eslint firestore.rules` báo `0` lỗi trước khi đẩy lên Firebase.

### Bước 3: Triển khai ứng dụng lên Cloud Run
Sử dụng `Dockerfile` và script sẵn có `scripts/deploy-cloudrun.sh` (hoặc `cloudbuild.yaml`):
```bash
npm run deploy:cloudrun
```
Hoặc chạy thủ công:
```bash
gcloud run deploy don-don-hsk \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,STRICT_FIRESTORE_AI_QUOTA=true,STRICT_SHARED_RATE_LIMIT=true,ENFORCE_APP_CHECK=true
```
(Gắn các Secret tương ứng qua cờ `--set-secrets`).

### Bước 4: Thiết lập cảnh báo ngân sách (khuyến nghị)
```bash
MONTHLY_BUDGET_USD=20 npm run setup:budget
```

---

## 4. Kiểm tra Hậu triển khai (Post-Deploy Smoke Check)

1. Mở `/gioi-thieu` và `/bang-gia`: kiểm tra HTTP 200, tải danh mục gói từ `GET /api/plans`, kiểm tra `robots.txt` và `sitemap.xml`.
2. Gọi `GET /api/ai/capabilities`: xác nhận phản hồi JSON `ok: true`.
3. Kiểm tra bảo vệ trái phép: gọi `GET /api/admin/overview` không có token phải trả `401`; đăng nhập học viên gọi phải trả `403`.
4. Đăng nhập giáo viên hợp lệ → kiểm tra tạo lớp, giao bài, chấm nháp AI và duyệt bài.
5. Chạy Lighthouse kiểm tra Performance, Accessibility, Best Practices, SEO trên URL HTTPS thật.
