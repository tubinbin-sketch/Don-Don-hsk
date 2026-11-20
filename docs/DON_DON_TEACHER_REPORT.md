# Báo cáo Nền tảng Giáo viên & Quản lý Lớp học (Prompt 07)

## 1. Các năng lực mới được bổ sung (`server/routes/teacherPlatformRoutes.ts`)

Mở rộng trực tiếp trên hệ thống lớp học hiện có (`server/routes/classroomRoutes.ts`) mà không phá vỡ dữ liệu hay quy trình nộp bài hiện tại:

| Endpoint / Module | Quyền truy cập | Chức năng |
| :--- | :--- | :--- |
| `GET /api/teacher/workspace-summary` | Giáo viên đã xác thực | Tổng hợp số lớp đang mở/lưu trữ, sĩ số học viên, bài nộp chờ duyệt và điểm trung bình thực tế từ dữ liệu lớp |
| `POST /api/classes/:classId/archive` | Chỉ giáo viên sở hữu lớp | Lưu trữ / mở lại lớp học (`archived: true/false`), chống chỉnh sửa chéo lớp (IDOR) |
| `POST /api/classes/:classId/submissions/:submissionId/review` | Chỉ giáo viên sở hữu lớp | Duyệt bài nộp thủ công, ghi đè điểm cuối cùng, nhận xét chi tiết và lưu lịch sử duyệt (`gradingHistory`) |
| `POST /api/classes/:classId/notifications` | Chỉ giáo viên sở hữu lớp | Gửi thông báo lớp tới học viên (toàn lớp hoặc cá nhân) |
| `GET /api/classes/:classId/notifications` | Giáo viên sở hữu hoặc thành viên lớp | Học viên chỉ xem được thông báo chung và thông báo gửi riêng mình — **cô lập hoàn toàn dữ liệu học viên khác** |
| `validateUploadedLearningFile` | Server utility | Kiểm định nghiêm ngặt tệp học liệu tải lên: chỉ cho phép PDF, ảnh an toàn (PNG/JPEG/WEBP), âm thanh (MP3/WAV/M4A/OGG), video (MP4/WEBM); **chặn tuyệt đối** `.exe`, `.html`, `.svg`, `.js`, `.sh` và tệp vượt giới hạn dung lượng |

---

## 2. Bảo mật chống IDOR & Minh bạch điểm AI

- **Kiểm soát sở hữu lớp (`ownerUid`)**: Giáo viên B không thể lưu trữ lớp, duyệt bài nộp hoặc gửi thông báo vào lớp của giáo viên A (`HTTP 403`).
- **Quyền riêng tư học viên**: Trong danh sách thông báo và bài nộp, học viên A tuyệt đối không thể đọc thông báo cá nhân hoặc bài nộp của học viên B.
- **Niêm phong chấm AI & Giáo viên duyệt cuối**: Kết quả chấm AI luôn gắn nhãn `"AI chấm, giáo viên duyệt lại"` và được bảo vệ bằng `gradingToken` (AES-256-GCM); điểm chính thức cuối cùng luôn thuộc quyền phê duyệt của giáo viên qua endpoint `/review`.

---

## 3. Kết quả kiểm thử luồng đầy đủ (`src/utils/teacherPlatformFlow.test.ts`)

Bài kiểm thử tích hợp end-to-end API đã chạy và **PASS 100%**:
- Kiểm định tệp tải lên: chấp nhận PDF/PNG/MP3/MP4 hợp lệ; từ chối EXE, HTML, SVG và tệp quá dung lượng.
- Chu trình đầy đủ: **Tạo lớp → Học viên tham gia bằng mã mời → Giao bài tập → Học viên nộp bài → Giáo viên duyệt điểm & ghi nhận xét (lưu `gradingHistory`) → Gửi thông báo lớp & thông báo riêng → Xác minh cách ly quyền riêng tư giữa 2 học viên và chặn giáo viên lạ truy cập chéo lớp**.
