# DonDon HSK — Monitoring, Alerting & Incident Response Runbook

- **Phiên bản mã nguồn**: `don-don-hsk` `v1.0.0`
- **Ngày cập nhật**: `2026-11-21`
- **Trạng thái hiện tại**:
  - **Code-level Telemetry & Tracing**: `READY` (đã triển khai `X-Request-Id`, `sanitizeForLog`, `/api/client-errors`, `/api/health`, `/api/readiness`, circuit breaker & provider telemetry trên AI Gateway).
  - **Cloud Monitoring / Sentry / Uptime Checks / Billing Alerts**: `NEEDS CONFIGURATION` (operator cần tạo alert policies trên GCP Cloud Monitoring, Budget Alert và cấu hình `VITE_SENTRY_DSN` nếu bật Sentry).

---

## Phần 1 — Kiến trúc Quan sát & Giám sát (Phase H: Observability)

### 1.1. Các tín hiệu đã có sẵn trong mã nguồn

| Thành phần | Vị trí mã nguồn | Hành vi thực tế đã xác minh |
| --- | --- | --- |
| **Request Tracing (`X-Request-Id`)** | `server.ts` | Mọi request đều nhận hoặc kế thừa header `X-Request-Id` (tối đa 64 ký tự hợp lệ) và trả lại trong response header để đối chiếu log frontend ↔ backend. |
| **Structured Error & Redaction** | `server.ts`, `server/utils/securityHelpers.ts` | Mọi lỗi 500 trên Express đều đi qua `sanitizeForLog(...)` (che token, API key, email/chuỗi nhạy cảm) kèm `requestId`; không trả stack trace cho client ở Production. |
| **Health & Readiness Endpoints** | `server.ts` (`/api/health`, `/api/readiness`) | Phục vụ Cloud Run Startup/Liveness probes và Uptime Checks; kiểm tra cấu hình cốt lõi mà không lộ giá trị bí mật. |
| **Client Error Telemetry** | `server/routes/healthAndTelemetryRoutes.ts` (`/api/client-errors`), `src/utils/errorTelemetry.ts` | Thu thập lỗi runtime trình duyệt đã lọc thông tin nhạy cảm; hỗ trợ gửi kèm tới Sentry khi cấu hình `VITE_SENTRY_DSN`. |
| **AI Gateway Telemetry & Audit** | `server/services/aiGatewayService.ts`, `server/services/adminAndAuditService.ts` | Ghi nhận provider sử dụng, latency, fallback/circuit breaker, quota từng gói và nhật ký hành động Super Admin trong `adminAuditLogs`. |

### 1.2. Các Alert bắt buộc phải thiết lập trên GCP Cloud Monitoring

| # | Tên Alert | Điều kiện kích hoạt đề xuất | Mức độ | Kênh nhận cảnh báo |
| --- | --- | --- | --- | --- |
| 1 | **HTTP 5xx Spike** | Tỉ lệ `5xx > 2%` hoặc `>= 5` lỗi `500/503` trong `5 phút` | **SEV-1 / Critical** | Email + Telegram/Slack/PagerDuty |
| 2 | **Uptime Check Failed** | `/api/health` trả lỗi liên tiếp `2` lần từ `>= 2` vùng | **SEV-1 / Critical** | Email + SMS/Chat |
| 3 | **Firestore Fail-Closed (`503`)** | Xuất hiện log `QUOTA_STORE_UNAVAILABLE` hoặc `503` liên quan Firestore | **SEV-1 / Critical** | Email + Chat |
| 4 | **AI Provider Outage / Circuit Open** | Circuit breaker mở trên `gemini` hoặc tỉ lệ lỗi AI `> 15%` trong `5 phút` | **SEV-2 / High** | Email + Chat |
| 5 | **Auth / Abuse Storm (`401`/`403`/`429`)** | `429` vượt `100 req / 5 phút` hoặc `401/403` trên `/api/admin/*` `>= 10 lần / 5 phút` | **SEV-2 / High** | Email + Chat |
| 6 | **Webhook Signature Failure** | Bất kỳ lỗi `401` (sai chữ ký HMAC) hoặc `503` (`PAYMENT_WEBHOOK_SECRET` chưa cấu hình) trên `/api/payments/webhook` | **SEV-2 / High** | Email + Chat |
| 7 | **AI & GCP Budget Alerts** | Đạt `50%`, `80%`, `100%` ngân sách tháng trên GCP Billing & nhà cung cấp LLM (Gemini / Anthropic / Groq) | **SEV-2 / Warning → High** | Email Billing Admin |
| 8 | **High Latency (P95)** | Cloud Run P95 latency `> 3.000 ms` (non-AI) hoặc `> 15.000 ms` (AI) trong `10 phút` | **SEV-3 / Warning** | Chat |

### 1.3. Truy vấn Cloud Logging nhanh khi điều tra sự cố

```text
# Tra cứu toàn bộ log của một request cụ thể từ X-Request-Id của người dùng
resource.type="cloud_run_revision"
textPayload:"<REQUEST_ID>"

# Lọc tất cả lỗi 5xx và lỗi fail-closed Firestore
resource.type="cloud_run_revision"
(httpRequest.status>=500 OR textPayload:"QUOTA_STORE_UNAVAILABLE")

# Lọc các nỗ lực gọi Admin API bị từ chối (401/403)
resource.type="cloud_run_revision"
httpRequest.requestUrl:"/api/admin/"
httpRequest.status>=400

# Lọc sự cố webhook thanh toán
resource.type="cloud_run_revision"
httpRequest.requestUrl:"/api/payments/webhook"
httpRequest.status>=400
```

---

## Phần 2 — Quy trình Phản ứng Sự cố & Rollback (Phase K: 9 Kịch bản Thực chiến)

### Nguyên tắc xử lý sự cố chung
1. **Giảm thiểu tác động trước (Mitigate first)**: ưu tiên rollback bản deploy, bật công tắc tạm dừng AI, hoặc khóa tài khoản xâm nhập trước khi tìm nguyên nhân sâu.
2. **Bảo toàn bằng chứng**: lưu lại `X-Request-Id`, revision ID, log từ Cloud Logging và `adminAuditLogs` trước khi dọn dẹp.
3. **Không lộ bí mật**: tuyệt đối không dán API key, token, service account JSON vào chat sự cố hoặc GitHub issue.

---

### Kịch bản 1 — Lỗi sau khi Deploy Frontend hoặc Backend (Bad Release Rollback)

- **Dấu hiệu**: `5xx` tăng đột biến ngay sau deploy, màn hình trắng, lỗi tải chunk JS/SW, hoặc lỗi API `/api/readiness`.
- **Xử lý ngay (Cloud Run — RTO < 2 phút)**:
  ```bash
  # 1. Xem danh sách revision gần nhất
  gcloud run revisions list \
    --service="dondon-hsk" \
    --region="<REGION>" \
    --project="<PROJECT_ID>"

  # 2. Chuyển 100% traffic về revision ổn định trước đó
  gcloud run services update-traffic "dondon-hsk" \
    --region="<REGION>" \
    --project="<PROJECT_ID>" \
    --to-revisions="<LAST_GOOD_REVISION>=100"
  ```
- **Xử lý trên Vercel (nếu dùng Vercel serverless)**: Mở Vercel Dashboard → Deployments → chọn bản deploy xanh trước đó → **Instant Rollback**.
- **Lưu ý PWA Service Worker**: Nếu bản lỗi nằm trong Service Worker (`sw.js`), sau khi rollback server cần phát hành bản vá mới có build hash mới để Workbox `skipWaiting` + `clientsClaim` thay thế cache cũ trên trình duyệt người dùng.

---

### Kịch bản 2 — Lỗi `firestore.rules` hoặc `storage.rules` gây chặn người dùng hợp lệ hoặc hở quyền

- **Dấu hiệu**: Học sinh/giáo viên bị `PERMISSION_DENIED` hàng loạt sau khi deploy rules, hoặc kiểm tra phát hiện quyền truy cập sai.
- **Xử lý ngay**:
  1. Checkout phiên bản `firestore.rules` / `storage.rules` ổn định gần nhất trong Git.
  2. Chạy kiểm tra tối thiểu trước khi deploy lại:
     ```bash
     npm run test:rules
     ```
  3. Deploy bản rules ổn định:
     ```bash
     firebase deploy --only firestore:rules,storage --project "<PROJECT_ID>"
     ```
- **Hậu kiểm**: Xác minh lại trên CI có Live Firebase Emulator (`firebase emulators:exec --only firestore "npm run test:rules"`) trước khi phát hành lại bản sửa.

---

### Kịch bản 3 — Nhà cung cấp AI sập, chậm kéo dài hoặc bị Rate-Limit hàng loạt

- **Dấu hiệu**: Các endpoint AI (`/api/ai/*`, `/api/youtube/open-quiz`, chấm nói HSKK) trả `502/503/504` hoặc độ trễ tăng vọt; circuit breaker mở.
- **Xử lý ngay (Không cần redeploy)**:
  1. Đăng nhập Super Admin (`/admin`, email phải thuộc `SUPER_ADMIN_EMAIL_ALLOWLIST` + đã verify).
  2. Trong bảng **AI Providers**, bấm **Tạm dừng (Pause)** nhà cung cấp đang gặp sự cố (ví dụ `gemini` hoặc `anthropic`).
  3. Trạng thái được ghi ngay vào Firestore `platformSettings/aiProviders` và đồng bộ toàn bộ instance Cloud Run/Vercel trong tối đa **30 giây** (`PROVIDER_PAUSE_CACHE_TTL_MS = 30_000`).
  4. AI Gateway tự động chuyển lưu lượng sang nhà cung cấp dự phòng còn hoạt động (nếu đã cấu hình `ANTHROPIC_API_KEY` / `GROQ_API_KEY`). Nếu tạm dừng toàn bộ AI, các tính năng lõi không cần AI (Từ vựng, SRS Flashcards, Tra từ điển offline, Viết chữ Hán, Ngữ pháp, Đọc hiểu, Shadowing, Pomodoro, Quản lý lớp) vẫn hoạt động bình thường.

---

### Kịch bản 4 — Chi phí AI tăng đột biến hoặc bị lạm dụng tự động (Abuse / Cost Spike)

- **Dấu hiệu**: Nhận cảnh báo Budget `50%`/`80%`, hoặc một số tài khoản tiêu thụ quota AI bất thường.
- **Xử lý ngay**:
  1. **Khóa tài khoản lạm dụng ngay lập tức**: Vào `/admin` → khóa tài khoản (`PATCH /api/admin/users/:uid/status` với `disabled: true`). Backend gọi `admin.auth().updateUser(uid, { disabled: true })` và `revokeRefreshTokens(uid)`; mọi request tiếp theo bị từ chối tức thì nhờ `verifyIdToken(token, true)`.
  2. **Siết hạn mức toàn hệ thống**: Cập nhật biến môi trường `AI_DAILY_LIMIT` (ví dụ hạ từ `15` xuống `5` cho gói Free) trên Cloud Run/Vercel, hoặc tạm dừng AI provider trong `/admin` nếu nguồn lạm dụng lan rộng.
  3. **Kiểm tra App Check**: Bật `APP_CHECK_ENFORCE=true` (nếu đang ở chế độ chưa enforce) để chặn script headless gọi trực tiếp API.
  4. **Đánh giá lại giới hạn gói**: Kiểm tra `subscriptions/{uid}` và `aiUsage` xem có gói nào được kích hoạt bất thường không.

---

### Kịch bản 5 — Nghi ngờ lộ API Key hoặc Secret (`GEMINI_API_KEY`, `PAYMENT_WEBHOOK_SECRET`, Service Account)

- **Dấu hiệu**: Secret xuất hiện trong log, repo, ảnh chụp màn hình, hoặc xuất hiện lưu lượng AI không khớp với log server.
- **Xử lý ngay (Trong vòng 15 phút)**:
  1. **Thu hồi (Revoke) ngay khóa cũ** trên Google AI Studio / Anthropic / Groq / cổng thanh toán / GCP IAM.
  2. **Tạo khóa mới** và cập nhật vào GCP Secret Manager / Vercel Environment Variables.
  3. **Deploy revision mới** để nạp secret mới (không truyền qua client `VITE_*`).
  4. **Kiểm toán**: Rà soát `adminAuditLogs`, Cloud Logging và bảng hóa đơn nhà cung cấp AI để xác định phạm vi ảnh hưởng.
  5. Nếu lộ `PAYMENT_WEBHOOK_SECRET`: rà soát toàn bộ `paymentEvents/*` và `subscriptions/*` tạo mới từ thời điểm nghi lộ để thu hồi các gói kích hoạt gian lận.

---

### Kịch bản 6 — Nghi ngờ tài khoản Giáo viên hoặc Super Admin bị chiếm đoạt

- **Dấu hiệu**: Hoạt động bất thường trong `adminAuditLogs`, tạo/xóa lớp hàng loạt, hoặc thông báo lộ mật khẩu từ giáo viên/admin.
- **Xử lý ngay**:
  - **Với tài khoản Giáo viên bị chiếm đoạt**:
    1. Super Admin thực hiện **Thu hồi quyền giáo viên** (`POST /api/admin/teachers/:uid/revoke`) và **Khóa tài khoản** (`PATCH /api/admin/users/:uid/status` với `disabled: true`).
    2. Hệ thống đồng thời xóa custom claim `role: null` (giữ các claim khác), đánh dấu `teachers/{uid}.role = 'revoked'`, vô hiệu hóa user và gọi `revokeRefreshTokens(uid)`.
    3. Nếu email nằm trong `TEACHER_EMAIL_ALLOWLIST`, xóa email đó khỏi biến môi trường và cập nhật revision ngay lập tức.
  - **Với tài khoản Super Admin bị chiếm đoạt**:
    1. Gỡ ngay email khỏi biến môi trường `SUPER_ADMIN_EMAIL_ALLOWLIST` trên Cloud Run/Vercel và redeploy.
    2. Vô hiệu hóa tài khoản đó trực tiếp trong Firebase Console → Authentication → Disable user.
    3. Rà soát toàn bộ `adminAuditLogs` và các thay đổi trong `teachers/*`, `platformSettings/*`, `subscriptions/*`.

---

### Kịch bản 7 — Cloud Firestore gián đoạn hoặc hệ thống trả `503` (Fail-Closed Quota / Rate Limit)

- **Dấu hiệu**: Log xuất hiện lỗi kết nối Firestore hoặc mã `503` từ middleware rate limit / AI quota (hệ thống cố ý **fail-closed** thay vì mở toang API khi không ghi được bộ đếm).
- **Xử lý ngay**:
  1. Kiểm tra [Google Cloud Service Health](https://status.cloud.google.com/) cho dịch vụ Cloud Firestore tại region của dự án.
  2. Xác minh biến môi trường `FIRESTORE_DATABASE_ID` đúng bằng `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` và Service Account Cloud Run có quyền `roles/datastore.user`.
  3. Không tắt cơ chế fail-closed ở Production để tránh lỗ hổng vượt quota AI vô hạn; thay vào đó thông báo trạng thái bảo trì ngắn cho người dùng nếu Firestore gặp sự cố diện rộng.

---

### Kịch bản 8 — Tấn công giả mạo Webhook thanh toán / Replay Event

- **Dấu hiệu**: Cảnh báo nhiều HTTP `401` trên `/api/payments/webhook` hoặc nhiều event `duplicate: true`.
- **Cơ chế bảo vệ sẵn có**:
  - `server.ts` gắn `express.raw({ type: 'application/json' })` riêng cho `/api/payments/webhook` trước global JSON parser; HMAC-SHA256 kiểm tra trên raw `Buffer` bằng `timingSafeEqual`.
  - `saasBillingService.ts` khóa idempotency bằng Firestore transaction tạo `paymentEvents/{eventId}` — gửi lại cùng `eventId` luôn trả `duplicate: true` và không ghi đè subscription.
- **Xử lý ngay**:
  1. Nếu chỉ xuất hiện `401`: xác nhận kẻ tấn công không có `PAYMENT_WEBHOOK_SECRET`; chặn IP nguồn trên Cloud Armor / WAF nếu lượng request lớn.
  2. Nếu có `200` đáng ngờ không khớp bảng sao kê cổng thanh toán: xoay vòng `PAYMENT_WEBHOOK_SECRET` ngay lập tức (Kịch bản 5) và đối soát `paymentEvents/*` với đối tác thanh toán.

---

### Kịch bản 9 — Mất dữ liệu hoặc hỏng dữ liệu do thao tác nhầm / lỗi logic

- **Dấu hiệu**: Lớp học, bài tập, bài nộp hoặc hồ sơ người dùng bị xóa hoặc ghi sai hàng loạt.
- **Xử lý ngay**:
  1. **Dừng ghi tiếp**: nếu lỗi do bản deploy mới, rollback ngay theo Kịch bản 1.
  2. **Chụp snapshot hiện trạng** lên GCS trước mọi thao tác sửa dữ liệu (`docs/DATABASE_BACKUP_RESTORE.md`, Mục 4).
  3. **Khôi phục về database Staging** từ PITR hoặc Managed Backup gần nhất trước mốc sự cố.
  4. **Đối soát & phục hồi chọn lọc** những collection/document bị hỏng về Production; ghi nhận đầy đủ vào báo cáo hậu kiểm (Postmortem).

---

## Phần 3 — Mẫu Postmortem bắt buộc cho mọi sự cố SEV-1 / SEV-2

Sau khi khắc phục ổn định trong vòng 48 giờ, lập báo cáo ngắn gồm:
1. Thời gian bắt đầu – phát hiện – giảm thiểu – khôi phục hoàn toàn (TTD / TTM / TTR).
2. Phạm vi ảnh hưởng (số người dùng, tính năng, dữ liệu, chi phí AI phát sinh).
3. Nguyên nhân gốc (Root Cause) kèm `X-Request-Id` / revision liên quan.
4. Hành động khắc phục vĩnh viễn + test hồi quy bổ sung để lỗi không tái diễn.
