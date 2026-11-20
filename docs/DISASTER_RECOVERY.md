# Kế hoạch Khôi phục Thảm họa & Xử lý Sự cố (`DISASTER_RECOVERY`)

## 1. Mục tiêu Khôi phục (RPO / RTO mục tiêu)

| Thành phần | RPO mục tiêu | RTO mục tiêu | Cơ chế bảo vệ |
| :--- | :---: | :---: | :--- |
| Cloud Run App & API | 0 (stateless) | `< 5 phút` | Rollback tức thì về revision Cloud Run ổn định trước đó |
| Cloud Firestore (Lớp học, Bài nộp, Audit Log) | `<= 24 giờ` (hoặc PITR 7 ngày khi bật) | `< 30 phút` | Bật Firestore Managed Scheduled Backups + Point-in-Time Recovery (PITR) trên GCP |
| Dữ liệu tự học cục bộ của học viên | Theo phiên thiết bị | Tức thì | Người học tự xuất bản sao `.json` ngay trong `/ho-so` hoặc `/cai-dat` |

---

## 2. Sao lưu & Khôi phục Firestore

### Thiết lập lịch sao lưu tự động (khuyến nghị bật trên GCP)
```bash
gcloud firestore backups schedules create \
  --database='ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7' \
  --recurrence=daily \
  --retention=14d
```

### Quy trình khôi phục khi dữ liệu bị hỏng
1. Xác định bản sao lưu sạch gần nhất:
   `gcloud firestore backups list --format=table(name,database,snapshotTime,state)`
2. Khôi phục sang một database tạm để kiểm chứng toàn vẹn (`verifyAuditLogIntegrity` + đối soát bài nộp lớp học) trước khi chuyển lưu lượng.
3. Không ghi đè trực tiếp dữ liệu production khi chưa chụp thêm bản export hiện trạng.

---

## 3. Sổ tay Ứng phó Sự cố Khẩn cấp (Runbooks)

### Sự cố A: Nhà cung cấp AI bị lỗi hàng loạt hoặc tăng chi phí bất thường
1. **Tự động**: Circuit breaker trong `aiGatewayService.ts` tự ngắt provider lỗi sau 3 lần liên tiếp và chuyển sang provider dự phòng (Gemini ↔ Anthropic ↔ Groq).
2. **Thủ công (Super Admin)**: Đăng nhập `/admin` → tab **Quản trị AI** → bấm **Tạm dừng khẩn cấp** trên provider đang gặp sự cố (có hộp thoại xác nhận và ghi nhật ký kiểm toán).
3. Nếu cần cắt toàn bộ chi phí AI ngay lập tức: đặt `AI_DAILY_LIMIT=0` trên revision Cloud Run mới hoặc tạm dừng tất cả provider trong `/admin`.

### Sự cố B: Nghi ngờ lộ Secret / API Key hoặc lạm dụng quyền quản trị
1. Thu hồi ngay khóa cũ trên Google AI Studio / Anthropic / Secret Manager và phát hành phiên bản secret mới.
2. Xóa email nghi ngờ khỏi `SUPER_ADMIN_EMAIL_ALLOWLIST` / `TEACHER_EMAIL_ALLOWLIST` và thu hồi phiên đăng nhập Firebase Auth (`revokeRefreshTokens`).
3. Kiểm tra `/api/admin/audit-logs` và xác nhận `integrityValid === true` để truy vết toàn bộ hành động đã xảy ra.

### Sự cố C: Bản phát hành mới gây lỗi giao diện hoặc API
1. Điều hướng lưu lượng Cloud Run quay lại revision trước đó trong 1 lệnh:
   `gcloud run services update-traffic don-don-hsk --to-revisions=<PREVIOUS_REVISION>=100 --region asia-southeast1`
2. Khôi phục `firestore.rules` từ commit Git ổn định gần nhất rồi chạy `npm run deploy:rules`.
