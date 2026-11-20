# Báo cáo Triển khai Nền tảng AI Don Don (Prompt 06)

## 1. Các hạng mục đã hoàn thiện

1. **Tầng điều phối AI thống nhất (`server/services/aiGatewayService.ts`)**:
   - Quản lý trạng thái sức khỏe, circuit breaker (ngưỡng 3 lỗi liên tiếp, hồi phục sau 60s), và cờ tạm dừng khẩn cấp bởi Super Admin (`setAiProviderPausedByAdmin`) cho 3 provider: `gemini`, `anthropic`, `groq`.
   - Bộ ước tính token và chi phí USD minh bạch (`estimateTokenCount`, `estimateAiCostUsd`) phục vụ báo cáo vận hành ở trang Super Admin.
   - Bộ tiêu thụ hạn mức nguyên tử (`consumeAtomicAiQuota`) chống vượt hạn mức khi gửi đồng thời nhiều yêu cầu.
   - Prompt trợ giảng thích ứng theo trình độ (`buildLevelAdaptiveTutorSystemPrompt`: `hsk1-2`, `hsk3-4`, `hsk5-6`, `advanced`) luôn cô lập đầu vào người dùng trong `<untrusted_user_query>`.
   - Cơ chế đóng gói bản nháp giáo viên (`wrapTeacherAiGeneratedDraft`) bắt buộc `requiresTeacherReview: true`.
2. **Các tuyến API mới trong `server/routes/hanziAndAiRoutes.ts`**:
   - `GET /api/ai/capabilities`: Trả về cấu hình năng lực AI và tuyên bố minh bạch về giới hạn chấm thanh điệu luyện nói.
   - `POST /api/ai/teacher-generate-draft`: Được bảo vệ bởi `protectAiRoute` + kiểm tra quyền giáo viên (`isTeacherUserAuthorized`), chống prompt injection và chỉ xuất bản nháp chờ duyệt.
   - Giữ nguyên toàn bộ các tuyến AI đang hoạt động (`/api/ai/chat`, `/api/ai/enrich`, `/api/ai/suggest`, `/api/ai/grade-assignment`, `/api/youtube/open-quiz`) với đầy đủ lớp bảo vệ.

---

## 2. Kết quả kiểm thử độ ổn định & bảo mật AI (`src/utils/aiGatewayService.test.ts`)

Tất cả **8 nhóm ca kiểm thử** trong `aiGatewayService.test.ts` đều **PASS** trong bộ `npm test` (322/322):

1. Fallback tự động khi provider chính lỗi hoặc timeout sang provider dự phòng.
2. Circuit breaker mở sau 3 lỗi liên tiếp, bỏ qua provider đang lỗi để giảm độ trễ, và phục hồi sau cooldown.
3. Tạm dừng khẩn cấp bởi Super Admin chặn ngay lập tức provider bị tắt và điều hướng sang provider còn lại.
4. Xử lý trường hợp toàn bộ provider đều sập: trả thông báo lỗi an toàn, không lộ stack trace hay API key.
5. Tiêu thụ quota nguyên tử chặn yêu cầu vượt hạn mức ngày chính xác.
6. Prompt trợ giảng thích ứng theo từng cấp độ HSK và bảo vệ trước chuỗi tấn công Prompt Injection.
7. Tuyên bố minh bạch năng lực luyện nói (`accurateToneScoringSupported: false`).
8. Bản nháp AI cho giáo viên luôn gắn cờ `requiresTeacherReview: true` và trạng thái `draft`.
