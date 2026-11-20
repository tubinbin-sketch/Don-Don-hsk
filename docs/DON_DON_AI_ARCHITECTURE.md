# Kiến trúc Nền tảng AI Don Don (`DON_DON_AI_ARCHITECTURE`)

## 1. Tổng quan kiến trúc Server-Side AI Gateway

Toàn bộ lệnh gọi LLM trên DonDon HSK đều đi qua tầng máy chủ Express (`server/services/aiGatewayService.ts`, `server/services/geminiAiService.ts`, `server/routes/hanziAndAiRoutes.ts`). **Không bao giờ** lưu hay truyền khóa API AI ở phía trình duyệt.

```text
Trình duyệt (Firebase Auth ID Token + App Check Token)
        │
        ▼
[1] Origin & CORS Check + Security Headers
        │
        ▼
[2] protectAiRoute (authAndRateLimitMiddleware.ts)
    ├─ Xác thực Firebase Bearer Token (chặn anonymous khi cần)
    ├─ Xác thực Firebase App Check (khi ENFORCE_APP_CHECK=true)
    ├─ Shared Rate Limit đa instance (collection `rateLimits`)
    └─ Atomic Daily Quota / Credit Consumption
        │
        ▼
[3] Prompt Sanitization & Injection Isolation
    ├─ sanitizeAiUserInput() cắt độ dài, lọc control chars
    ├─ Đóng gói đầu vào bằng thẻ <untrusted_user_query>
    └─ System Instruction chuẩn hóa theo trình độ (HSK 1–2 / 3–4 / 5–6 / Nâng cao)
        │
        ▼
[4] Multi-Provider AI Gateway (aiGatewayService.ts)
    ├─ Provider 1: Gemini (@google/genai) — ưu tiên mặc định
    ├─ Provider 2: Anthropic Claude (@anthropic-ai/sdk) — dự phòng
    ├─ Provider 3: Groq (REST OpenAI-compatible) — dự phòng nhanh
    ├─ Circuit Breaker tự ngắt tạm thời sau 3 lỗi liên tiếp (cooldown 60s)
    └─ Admin Emergency Pause Toggle (tạm dừng thủ công từng provider)
        │
        ▼
[5] Output Sanitization + Token/Cost Telemetry + Sealed Grading Token
    ├─ sanitizeAiOutputObject() chặn nội dung độc hại/script
    ├─ Ghi nhận token ước tính, chi phí USD, độ trễ (KHÔNG lộ API key)
    └─ Riêng chấm bài tập: niêm phong bằng AES-256-GCM (aiGradingToken.ts)
```

---

## 2. Cơ chế Phòng vệ & Chống lạm dụng

1. **Circuit Breaker & Failover**: Khi một nhà cung cấp thất bại liên tiếp `>= 3` lần (lỗi mạng, timeout, 429/5xx), mạch tự chuyển sang trạng thái mở (`open`) trong 60 giây và điều hướng tức thì sang nhà cung cấp tiếp theo mà không làm sập trải nghiệm người học.
2. **Kiểm soát chi phí & Quota nguyên tử (Atomic Credits)**:
   - Mỗi yêu cầu tiêu thụ số credit tương ứng độ nặng (`chat: 1`, `writing_check: 2`, `grade_assignment: 3`, `teacher_draft: 3`).
   - Hỗ trợ hoàn trả credit (`refund`) nếu toàn bộ provider đều thất bại.
3. **Ngăn chặn gian lận điểm AI (Sealed AI Grading Token)**:
   - `POST /api/ai/grade-assignment` niêm phong kết quả chấm AI bằng `AES-256-GCM` gắn chặt với `uid`, `assignmentId` và SHA-256 câu trả lời.
   - `POST /api/submissions` chỉ chấp nhận kết quả giải mã từ `gradingToken` hợp lệ, bỏ qua hoàn toàn trường `aiGrading` giả mạo từ client; nếu thiếu hoặc sai token, bài nộp vẫn được ghi nhận với `aiGrading.status = 'unverified'`.
4. **Học liệu AI của giáo viên luôn là bản nháp**:
   - `POST /api/ai/teacher-generate-draft` yêu cầu quyền giáo viên (`isTeacherUserAuthorized`) và luôn trả về bản nháp có `status: 'draft'` và `requiresTeacherReview: true`.

---

## 3. Trung thực về khả năng Luyện nói (Honest AI Speaking Boundary)

Endpoint công khai `GET /api/ai/capabilities` trả về `getSpeakingAssistantCapabilityNotice()` khẳng định minh bạch:
- **Hỗ trợ hiện tại**: Nghe câu mẫu chuẩn, luyện đọc đuổi Shadowing, nhận diện nội dung văn bản từ giọng nói qua trình duyệt (Web Speech API) và phản hồi mức độ khớp từ vựng/ngữ điệu cơ bản.
- **Giới hạn hiện tại**: **Chưa** chấm điểm âm học chuyên sâu theo từng thanh điệu (acoustic pitch contour scoring). Không đưa ra tuyên bố sai sự thật về độ chính xác thanh điệu trên giao diện.
