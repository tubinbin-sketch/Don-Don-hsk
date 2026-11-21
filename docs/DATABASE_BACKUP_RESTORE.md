# DonDon HSK — Database Backup, Recovery & Data Lifecycle Runbook

- **Phiên bản mã nguồn**: `don-don-hsk` `v1.0.0`
- **Ngày lập tài liệu**: `2026-11-21`
- **Cơ sở dữ liệu Cloud Firestore mục tiêu**: Named Database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` (không dùng `(default)` trừ khi được cấu hình chủ đích qua `FIRESTORE_DATABASE_ID`)
- **Trạng thái xác minh hiện tại**: `NEEDS CONFIGURATION` (các lệnh cấu hình PITR, Scheduled Backups, GCS Export Bucket và TTL Policy phải được operator chạy trực tiếp trên GCP Project Production; sandbox không có quyền thao tác GCP Production).

---

## 1. Kiểm kê Collection & Mức độ quan trọng dữ liệu (Data Inventory)

Toàn bộ dữ liệu ứng dụng được lưu trên named Firestore database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7` cùng tệp đính kèm trên Firebase Storage (bảo vệ bởi `storage.rules` đã đăng ký trong `firebase.json`).

| Collection / Path | Dữ liệu chứa bên trong | Mức độ quan trọng | Chiến lược Backup | Ghi chú bảo mật / vòng đời |
| --- | --- | --- | --- | --- |
| `users/{uid}` | Hồ sơ người dùng, vai trò hiển thị, trạng thái `disabled`, tiến độ học tập, XP, streak, SRS metadata | **P0 — Critical** | PITR + Daily/Weekly Backup + GCS Export | Chứa PII (email, displayName). Chỉ chủ sở hữu và Admin/Backend được truy cập. |
| `teachers/{uid}` | Danh sách giáo viên đã duyệt (`role`, `approvedBy`, `approvedByEmail`, `revokedAt`) | **P0 — Critical** | PITR + Daily/Weekly Backup | Nguồn ủy quyền kết hợp `TEACHER_EMAIL_ALLOWLIST` và custom claim `role: 'teacher'`. |
| `classes/{classId}` & subcollections | Lớp học, danh sách thành viên (`members`), mã tham gia lớp | **P0 — Critical** | PITR + Daily/Weekly Backup | Quyền truy cập theo `teacherId` và thành viên lớp. |
| `assignments/{assignmentId}` | Bài tập, đề kiểm tra, hướng dẫn, thời hạn | **P0 — Critical** | PITR + Daily/Weekly Backup | Không chứa đáp án gốc. |
| `answerKeys/{assignmentId}` | Đáp án chấm điểm tự động (Server-only) | **P0 — Critical** | PITR + Daily/Weekly Backup | `firestore.rules` khóa hoàn toàn client (`allow read, write: if false`). |
| `submissions/{submissionId}` | Bài nộp học sinh, điểm số, nhận xét giáo viên | **P0 — Critical** | PITR + Daily/Weekly Backup | Cần lưu giữ để kiểm toán học tập và chống khiếu nại điểm. |
| `subscriptions/{uid}` | Gói SaaS (`free`, `student_pro`, `teacher_pro`, `center_team`), trạng thái kích hoạt, chu kỳ | **P0 — Critical** | PITR + Daily/Weekly Backup | Đọc/ghi duy nhất qua Server Admin SDK (`saasBillingService.ts`). |
| `paymentEvents/{eventId}` | Nhật ký sự kiện webhook thanh toán, chống xử lý trùng (idempotency lock) | **P0 — Critical** | PITR + Daily/Weekly Backup | **Không bao giờ xóa tự động** trong vòng tối thiểu 1 năm để đối soát tài chính & chống replay. |
| `organizations/{orgId}` | Dữ liệu tổ chức / trung tâm (multi-tenant) | **P1 — High** | PITR + Daily/Weekly Backup | Gắn với gói `center_team` / quản trị đa lớp. |
| `platformSettings/aiProviders` | Trạng thái tạm dừng khẩn cấp nhà cung cấp AI (`gemini`, `anthropic`, `groq`, ...) | **P1 — High** | PITR + Daily/Weekly Backup | Server cache tối đa 30s giữa các instance Cloud Run/Vercel. |
| `adminAuditLogs/{logId}` | Nhật ký thao tác Super Admin (khóa/mở khóa, duyệt/thu hồi giáo viên, tạm dừng AI) | **P1 — High** | PITR + Weekly Export | Append-only từ server; phục vụ điều tra sự cố bảo mật. |
| `leaderboard/{entryId}` | Bảng xếp hạng học tập công khai theo lớp/hệ thống | **P2 — Medium** | Daily Backup | Có thể tái tính toán từ tiến độ người dùng nếu cần. |
| `aiUsage/{key}` | Bộ đếm hạn mức AI theo ngày/user (`expiresAt`) | **P2 — Operational** | Không cần giữ dài hạn | Nên bật **Firestore TTL Policy** trên trường `expiresAt` (giữ 30 ngày cho đối soát chi phí). |
| `rateLimits/{key}` | Bộ đếm giới hạn tốc độ API đa instance (`expiresAt`) | **P3 — Ephemeral** | Không cần backup dài hạn | **Bắt buộc bật Firestore TTL Policy** trên `expiresAt` để tránh phình dung lượng và chi phí lưu trữ. |

---

## 2. Mục tiêu phục hồi (RPO & RTO)

| Phân khúc vận hành | RPO (Mất dữ liệu tối đa chấp nhận được) | RTO (Thời gian khôi phục dịch vụ mục tiêu) | Cơ chế đạt mục tiêu |
| --- | --- | --- | --- |
| **Pilot (10–30 người dùng)** | `<= 24 giờ` (ưu tiên `<= 1 phút` nếu bật PITR) | `<= 2 giờ` | Daily Scheduled Backup + Export định kỳ GCS |
| **Production mở rộng (100–1.000+ người dùng)** | `<= 1 phút` (Point-in-Time Recovery) | `<= 60 phút` | **Bắt buộc bật PITR (7 ngày)** + Daily/Weekly Scheduled Backups + Quarterly Restore Drill |

---

## 3. Hướng dẫn bật PITR, Scheduled Backups & TTL Policy (Operator thực thi)

> **Lưu ý**: Thay `<PROJECT_ID>`, `<REGION>` (ví dụ `asia-southeast1`), và `<BACKUP_BUCKET>` bằng giá trị thực tế của môi trường Production. Tên database cố định của dự án là `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`.

### 3.1. Bật Point-in-Time Recovery (PITR — cửa sổ 7 ngày)

```bash
gcloud firestore databases update \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --enable-pitr
```

Kiểm tra trạng thái PITR sau khi bật:

```bash
gcloud firestore databases describe \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --format="value(pointInTimeRecoveryEnablement,earliestVersionTime)"
```

### 3.2. Tạo lịch Backup tự động (Daily & Weekly Managed Backups)

```bash
# Backup hằng ngày, lưu giữ 7 ngày
gcloud firestore backups schedules create \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --recurrence=daily \
  --retention=7d

# Backup hằng tuần vào Chủ Nhật, lưu giữ 12 tuần (~84 ngày)
gcloud firestore backups schedules create \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --recurrence=weekly \
  --day-of-week=SUN \
  --retention=12w
```

Liệt kê các lịch backup đang hoạt động:

```bash
gcloud firestore backups schedules list \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7"
```

### 3.3. Tạo GCS Bucket & Export thủ công trước mỗi đợt release lớn / migration

```bash
# 1. Tạo bucket riêng có bật Object Versioning và chặn truy cập công khai
gcloud storage buckets create "gs://<BACKUP_BUCKET>" \
  --project="<PROJECT_ID>" \
  --location="<REGION>" \
  --uniform-bucket-level-access \
  --public-access-prevention

# 2. Export toàn bộ named database trước khi deploy thay đổi schema hoặc security rules lớn
gcloud firestore export "gs://<BACKUP_BUCKET>/manual/$(date -u +%Y%m%d-%H%M%S)" \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7"
```

### 3.4. Bật TTL Policy tự dọn `rateLimits` và `aiUsage`

```bash
# Tự động xóa document rateLimits đã hết hạn theo trường expiresAt
gcloud firestore fields ttls update expiresAt \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --collection-group=rateLimits \
  --enable-ttl

# Tự động xóa bộ đếm aiUsage đã hết hạn (nếu có đặt trường expiresAt)
gcloud firestore fields ttls update expiresAt \
  --project="<PROJECT_ID>" \
  --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7" \
  --collection-group=aiUsage \
  --enable-ttl
```

### 3.5. Bảo vệ Firebase Storage (Tệp tài liệu giáo viên tải lên)

- Bật **Soft Delete** (mặc định 7 ngày trên Cloud Storage) và **Object Versioning** (giữ tối đa 3 phiên bản gần nhất qua Lifecycle Rule) trên bucket Firebase Storage để chống xóa nhầm đề thi / tệp audio / tài liệu lớp học.
- Đảm bảo đã deploy `storage.rules` cùng lúc với `firestore.rules`:
  ```bash
  firebase deploy --only firestore:rules,storage --project "<PROJECT_ID>"
  ```

---

## 4. Quy trình Khôi phục (Restore Procedure) — Nguyên tắc KHÔNG ghi đè trực tiếp Production

**Nguyên tắc bắt buộc**: Không bao giờ chạy `import` hoặc `restore` đè thẳng lên database Production đang chạy khi chưa chụp snapshot trạng thái hiện tại và chưa xác minh trên database Staging/Recovery.

### Kịch bản A — Khôi phục toàn bộ database từ Managed Backup sang Database Staging để kiểm chứng

```bash
# 1. Xem danh sách backup khả dụng
gcloud firestore backups list \
  --project="<PROJECT_ID>" \
  --location="<REGION>"

# 2. Restore bản backup vào một named database tạm thời (ví dụ: recovery-YYYYMMDD)
gcloud firestore databases restore \
  --project="<PROJECT_ID>" \
  --source-backup="projects/<PROJECT_ID>/locations/<REGION>/backups/<BACKUP_ID>" \
  --destination-database="recovery-$(date -u +%Y%m%d)"
```

### Kịch bản B — Khôi phục chọn lọc một collection (ví dụ `assignments` hoặc `users`) từ GCS Export

1. Chụp snapshot hiện trạng Production trước:
   ```bash
   gcloud firestore export "gs://<BACKUP_BUCKET>/pre-restore/$(date -u +%Y%m%d-%H%M%S)" \
     --project="<PROJECT_ID>" \
     --database="ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7"
   ```
2. Import vào database Staging trước để kiểm tra số lượng document và tính toàn vẹn:
   ```bash
   gcloud firestore import "gs://<BACKUP_BUCKET>/manual/<TIMESTAMP>" \
     --project="<PROJECT_ID>" \
     --database="staging-verify" \
     --collection-ids="assignments,answerKeys"
   ```
3. Sau khi xác minh dữ liệu chính xác trên `staging-verify`, thực hiện import có kiểm soát hoặc chạy script đồng bộ những document bị mất về Production trong cửa sổ bảo trì.

### Kịch bản C — Khôi phục điểm thời gian (PITR) khi bị xóa/sửa nhầm trong vòng 7 ngày

- Sử dụng Cloud Firestore PITR client read ở mốc `readTime` trước thời điểm sự cố (qua script Admin SDK có xác thực) để xuất đúng các document bị ảnh hưởng ra JSON, đối chiếu diff, sau đó ghi phục hồi bằng transaction có ghi log vào `adminAuditLogs`.

---

## 5. Lịch diễn tập khôi phục định kỳ (Quarterly Restore Drill)

| Chu kỳ | Phạm vi diễn tập | Tiêu chí đạt (Pass Criteria) | Trạng thái hiện tại |
| --- | --- | --- | --- |
| **Trước khi mở scale 100+ người dùng** | Restore 1 bản backup thực tế sang database `recovery-drill` | Đọc được đầy đủ `users`, `teachers`, `classes`, `assignments`, `answerKeys`, `subscriptions`, `paymentEvents`; tổng thời gian `< 60 phút` | `NOT VERIFIED` (cần operator thực hiện sau khi provision backup trên GCP) |
| **Hằng quý (Quarterly)** | Diễn tập khôi phục ngẫu nhiên 1 collection + kiểm tra xóa `recovery-drill` sau test | Ghi biên bản RPO/RTO thực tế và xác nhận không phát sinh chi phí database thừa | `NEEDS CONFIGURATION` |

---

## 6. Kiểm tra rà soát trước khi Go-Live

- [ ] Đã bật PITR trên database `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`.
- [ ] Đã tạo lịch Daily Backup (7d) và Weekly Backup (12w).
- [ ] Đã tạo GCS Bucket private cho manual/pre-migration exports và cấp quyền IAM tối thiểu cho Service Account.
- [ ] Đã bật TTL Policy cho `rateLimits.expiresAt`.
- [ ] Đã thử nghiệm khôi phục tối thiểu 1 lần sang database tạm thời trước khi mở quy mô thương mại.
