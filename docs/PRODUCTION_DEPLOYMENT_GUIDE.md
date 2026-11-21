# HƯỚNG DẪN TRIỂN KHAI PRODUCTION — DON DON HSK (`PRODUCTION_DEPLOYMENT_GUIDE`)

- **Phiên bản áp dụng**: `don-don-hsk` v`1.0.0` (`2026-11-21`)
- **Mục tiêu**: Hướng dẫn từng bước triển khai an toàn trên **Google Cloud Run** (khuyến nghị chính cho máy chủ Express bền vững) hoặc **Vercel Serverless**, đi kèm Firebase Auth, Cloud Firestore (named database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`), Firebase Storage và Firebase App Check.
- **Lưu ý**: Tài liệu này phục vụ chủ sở hữu dự án tự vận hành triển khai; không chứa khóa bí mật thật.

---

## 1. Kiến trúc Triển khai & Tách biệt Môi trường

| Môi trường | Nền tảng đề xuất | Firebase Project | Firestore Database | Mục đích |
| :--- | :--- | :--- | :--- | :--- |
| **Development** | Local (`npm run dev`, port `3000`) | Project dev hoặc Firebase Emulator | Emulator / Dev DB | Phát triển tính năng, chạy `npm test`, `npm run test:e2e` |
| **Staging** | Cloud Run service `don-don-hsk-staging` hoặc Vercel Preview | **Khuyến nghị project tách riêng** (VD: `dondon-hsk-staging`) | Named DB staging riêng | UAT với giáo viên/học viên thử nghiệm, test App Check, test Webhook Sandbox |
| **Production** | Cloud Run service `don-don-hsk` (`asia-southeast1`) hoặc Vercel Prod | Project Production (`gen-lang-client-0729047629` hoặc project prod riêng) | `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` | Lưu lượng người học & lớp học thật |

---

## 2. Bước 1 — Chuẩn bị Firebase Project & Bảo mật (Bắt buộc trước Deploy App)

### 2.1. Bật các dịch vụ trên Firebase Console
1. **Authentication**:
   - Bật nhà cung cấp **Google** và **Email/Password** (bật yêu cầu xác minh email khi đăng ký giáo viên/admin).
   - Thêm domain Staging/Production vào **Authorized Domains** (ví dụ `don-don-hsk.vercel.app`, domain Cloud Run `*.run.app`, hoặc custom domain).
   - **Tắt hoặc hạn chế Anonymous Auth** cho các tính năng nhạy cảm (server đã chặn anonymous trên `/api/admin/*`, `/api/teachers/bootstrap`, AI routes).
2. **Cloud Firestore**:
   - Xác minh named database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` tồn tại và trùng với `firebase.json`.
   - Bật **Point-in-Time Recovery (PITR)** và **Scheduled Backups** (xem `docs/DATABASE_BACKUP_RESTORE.md`).
   - Bật **Firestore TTL Policy** trên trường `expiresAt` cho 2 collection:
     - `rateLimits`
     - `aiUsage`
3. **Firebase App Check (reCAPTCHA Enterprise)**:
   - Tạo khóa reCAPTCHA Enterprise trong GCP Console cho đúng domain Production/Staging.
   - Đăng ký khóa trong **Firebase Console → App Check → Web App**.
   - Lưu lại Site Key để nạp vào `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` ở **cả lúc build (`vite build`) lẫn runtime**.

### 2.2. Chạy kiểm thử Live Firestore Emulator & Triển khai Security Rules
> **Bắt buộc**: Không triển khai `firestore.rules` nếu chưa vượt qua Live Emulator (yêu cầu Java 17/21+).

```bash
# 1. Cài đúng lockfile
bun install --frozen-lockfile

# 2. Kiểm tra Rules trên Live Firebase Firestore Emulator
npx --yes firebase-tools emulators:exec --only firestore --project demo-hanu-hsk-test "npm run test:rules"

# 3. Triển khai cả Firestore Rules và Storage Rules lên project đích
npx --yes firebase-tools use <FIREBASE_PROJECT_ID>
npx --yes firebase-tools deploy --only firestore:rules,storage
```

---

## 3. Bước 2 — Nạp Secret & Biến Môi trường (Không lưu trong Git)

### 3.1. Tạo secrets trong Google Cloud Secret Manager (cho Cloud Run)
```bash
# Tạo bí mật (nhập giá trị thật qua stdin hoặc tệp cục bộ đã bảo vệ, không commit vào repo)
gcloud secrets create gemini-api-key --replication-policy="automatic"
gcloud secrets create rate-limit-hmac-secret --replication-policy="automatic"
# Tùy chọn dự phòng AI & thanh toán:
gcloud secrets create anthropic-api-key --replication-policy="automatic"
gcloud secrets create groq-api-key --replication-policy="automatic"
gcloud secrets create payment-webhook-secret --replication-policy="automatic"
```
Cấp quyền `roles/secretmanager.secretAccessor` cho Service Account chạy Cloud Run, cùng quyền `roles/datastore.user` và `roles/firebaseauth.admin` (để gọi `verifyIdToken(token, true)`, `updateUser(disabled)`, `revokeRefreshTokens`, `setCustomUserClaims`).

> Tham khảo danh sách đầy đủ biến bắt buộc/tùy chọn tại [`docs/ENVIRONMENT_CONFIGURATION.md`](./ENVIRONMENT_CONFIGURATION.md).

---

## 4. Bước 3 — Triển khai Backend & Frontend

### Phương án A — Google Cloud Run (Khuyến nghị cho vận hành ổn định)
1. Kiểm tra `cloudbuild.yaml` và `.github/workflows/deploy-cloud-run.yml`.
2. **Cập nhật quan trọng cần bổ sung vào `deploy-cloud-run.yml` trước khi chạy**:
   - Thêm `SUPER_ADMIN_EMAIL_ALLOWLIST` và `FIRESTORE_DATABASE_ID` vào `env.yaml`.
   - Truyền `_VITE_SITE_URL` nếu dùng custom domain.
   - Gắn thêm secret `ANTHROPIC_API_KEY` / `GROQ_API_KEY` nếu muốn bật fallback đa nhà cung cấp AI.
3. Chạy build & deploy (hoặc kích hoạt thủ công GitHub Actions **Deploy to Cloud Run**):
   - Cấu hình khuyến nghị giai đoạn Pilot (10–30 người dùng): `--cpu 1 --memory 512Mi --min-instances 0 --max-instances 5 --concurrency 80 --timeout 60s`.
   - Cấu hình khuyến nghị giai đoạn 100–1.000 người dùng: `--cpu 1 --memory 1Gi --min-instances 1 --max-instances 20 --concurrency 80 --timeout 60s`.

### Phương án B — Vercel Serverless (`vercel.json` + `api/index.js`)
1. Kết nối repo trên Vercel Dashboard, giữ `buildCommand: "npm run build"`, `outputDirectory: "dist"`.
2. Nạp toàn bộ biến môi trường (Production / Preview tách riêng) trong **Project Settings → Environment Variables**, đặc biệt bắt buộc có `FIREBASE_SERVICE_ACCOUNT_JSON` (vì Vercel không có GCP Application Default Credentials tự động như Cloud Run).
3. Đảm bảo `NODE_ENV=production` và `ALLOWED_ORIGINS` chứa đúng domain Vercel (ví dụ `https://don-don-hsk.vercel.app`).

---

## 5. Bước 4 — Kiểm tra Sau Triển khai (Post-Deploy Smoke Test)

Chạy ngay sau khi deploy thành công (thay `<APP_URL>` bằng URL HTTPS thật):

```bash
# 1. Health check & X-Request-Id header
curl -iS "<APP_URL>/healthz"

# 2. Danh mục gói dịch vụ công khai từ server
curl -fsS "<APP_URL>/api/plans"

# 3. Xác nhận API bảo vệ từ chối khách chưa đăng nhập (kỳ vọng HTTP 401)
curl -i -s "<APP_URL>/api/admin/overview" | head -n 15

# 4. Xác nhận webhook từ chối chữ ký sai hoặc chưa cấu hình (kỳ vọng 401 hoặc 503)
curl -i -s -X POST "<APP_URL>/api/payments/webhook" \
  -H "Content-Type: application/json" \
  -d '{"eventId":"smoke_1"}' | head -n 15

# 5. Xác nhận robots.txt & sitemap.xml trả về đúng domain
curl -fsS "<APP_URL>/robots.txt"
curl -fsS "<APP_URL>/sitemap.xml"
```

Sau smoke test CLI:
1. Mở trình duyệt ẩn danh truy cập `<APP_URL>/gioi-thieu`, `/`, `/tu-dien`, `/bang-gia`.
2. Đăng nhập Google bằng tài khoản trong `SUPER_ADMIN_EMAIL_ALLOWLIST` -> vào `/admin`, xác nhận tải được tổng quan và **không có lỗi 401/403/500**.
3. Đăng nhập tài khoản trong `TEACHER_EMAIL_ALLOWLIST` -> vào `/giao-vien`, tạo lớp thử, lấy mã lớp.
4. Đăng nhập tài khoản học viên thường -> tham gia lớp, mở `/bai-tap`, làm & nộp bài -> xác nhận bảng xếp hạng và điểm số cập nhật.
5. Chạy **Google Lighthouse** trên Chrome DevTools với URL HTTPS thật và lưu kết quả đối chuẩn.
