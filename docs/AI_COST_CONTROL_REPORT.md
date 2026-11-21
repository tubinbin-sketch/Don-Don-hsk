# BÁO CÁO KIỂM SOÁT CHI PHÍ AI & DỰ TOÁN VẬN HÀNH — DON DON HSK (`AI_COST_CONTROL_REPORT`)

- **Ngày lập**: `2026-11-21`
- **Nguyên tắc dự toán**: Sử dụng **công thức minh bạch** dựa trên cấu hình thực tế của mã nguồn (`server/services/aiGatewayService.ts`, `server/services/saasBillingService.ts`, `server/services/aiModelConfig.ts`). **Không bịa bảng giá nhà cung cấp**: mọi đơn giá token/API và Cloud dưới đây được tách rõ thành tham số (`P_in`, `P_out`) để chủ sở hữu đối chiếu bảng giá chính thức mới nhất từ Google AI Studio / Vertex AI, Anthropic, Groq, Google Cloud và Vercel trước khi mở rộng.

---

## 1. Các Cơ chế Kiểm soát Chi phí Đã Triển khai Trong Mã nguồn

| Cơ chế | Tệp mã nguồn | Hoạt động thực tế |
| :--- | :--- | :--- |
| **Chặn khách ẩn danh gọi LLM trả phí** | `authAndRateLimitMiddleware.ts`, `youtubeRoutes.ts` | Mọi tuyến AI (`/api/binbin/chat`, `/api/hanzi/enrich`, `/api/ai/*`, `/api/youtube/ai-speaking-eval`, nâng cấp phụ đề AI) đều yêu cầu Firebase ID Token hợp lệ + tư cách học viên đã vào lớp hoặc giáo viên được duyệt. |
| **Hạn mức ngày nguyên tử theo gói (Firestore)** | `aiGatewayService.ts` (`resolveUserPlanAiDailyQuota`), `authAndRateLimitMiddleware.ts` (`aiUsage/{uid}_{YYYY-MM-DD}`) | - Gói `free`: **20 lượt/ngày** (hoặc ghi đè thấp hơn bằng biến môi trường `AI_DAILY_LIMIT`, ví dụ `15`).<br>- Gói `student_pro`: **120 lượt/ngày**.<br>- Gói `teacher`: **250 lượt/ngày**.<br>- Gói `center`: **1.000 lượt/ngày**.<br>Trên Production **fail-closed `503`** nếu Firestore lỗi, không rơi về RAM. |
| **Hạn mức bùng nổ theo phút (Burst Cap)** | `authAndRateLimitMiddleware.ts` (`ai_minute`) | Tối đa **30 lượt/phút/UID** đồng bộ đa instance qua Firestore `rateLimits/*`. |
| **Nút tạm dừng khẩn cấp AI theo nhà cung cấp** | `adminRoutes.ts`, `aiGatewayService.ts` (`platformSettings/aiProviders`) | Super Admin có thể tắt tức thì `gemini`, `anthropic`, hoặc `groq` trên `/admin`; trạng thái lưu Firestore, đồng bộ toàn bộ instance tối đa sau **30 giây**. |
| **Circuit Breaker tự ngắt lỗi lặp** | `aiGatewayService.ts` | Sau 3 lỗi liên tiếp, mở mạch 60s để tránh đốt quota/timeout dây chuyền. |
| **Định tuyến mô hình nhẹ cho tác vụ nhanh** | `aiModelConfig.ts` | Tách chuỗi `fast` (chiết tự, gợi ý từ, dịch ngắn) và `chat` (trợ giảng 咚咚, chấm bài luận, đọc đề PDF). |
| **Ước tính chi phí tập trung trong Admin** | `aiGatewayService.ts` (`estimateTokenCount`, `estimateAiCostUsd`) | Ghi nhận số request, số lỗi, token ước tính và chi phí ước tính hiển thị tại `/admin` (`GET /api/admin/ai-status`). |

---

## 2. Công thức Ước tính Chi phí AI (Theo Quy mô 100 / 1.000 / 10.000 MAU)

### 2.1. Công thức chuẩn
Với mỗi tháng:
$$\text{Tổng lượt gọi AI / tháng} = \text{MAU} \times r_{\text{active}} \times d_{\text{month}} \times q_{\text{avg}}$$
$$\text{Chi phí AI / tháng (USD)} = \frac{\text{Tổng lượt gọi}}{1.000.000} \times \left(T_{\text{in}} \times P_{\text{in}} + T_{\text{out}} \times P_{\text{out}}\right)$$

Trong đó:
- $r_{\text{active}}$: Tỷ lệ người dùng hoạt động có gọi AI trong ngày (giả định tham chiếu thực tế EdTech: $0{,}25$–$0{,}35$).
- $d_{\text{month}} = 30$ ngày.
- $q_{\text{avg}}$: Số lượt gọi AI trung bình / người dùng hoạt động / ngày (giả định kịch bản thường: **6 lượt/ngày**, kịch bản cao điểm ôn thi: **15 lượt/ngày**, trần cứng gói Free: **20 lượt/ngày**).
- $T_{\text{in}}, T_{\text{out}}$: Token trung bình mỗi lượt gọi (ước lượng theo cấu trúc prompt thực tế của DonDon HSK: chat/từ vựng $\approx 900$ input / $450$ output; chấm bài/đọc đề $\approx 2.500$ input / $900$ output; trung bình pha trộn $\approx 1.200$ input / $550$ output tokens/lượt).
- $P_{\text{in}}, P_{\text{out}}$: Đơn giá USD / 1 triệu token của model đang dùng (**bắt buộc tra bảng giá mới nhất từ nhà cung cấp trước khi ký ngân sách**).

### 2.2. Khối lượng Token & Yêu cầu Dự kiến (Kịch bản cơ sở: $r_{\text{active}} = 0{,}30$, $q_{\text{avg}} = 6$, $T_{\text{in}} = 1.200$, $T_{\text{out}} = 550$)

| Quy mô MAU | Lượt gọi AI / tháng (Cơ sở) | Tổng Input Tokens / tháng | Tổng Output Tokens / tháng | Trần tối đa nếu 100% dùng hết Free quota (20/ngày × 30) |
| :---: | :---: | :---: | :---: | :---: |
| **10–30 MAU (Pilot)** | `540 – 1.620` | `0,65M – 1,94M` | `0,30M – 0,89M` | `6.000 – 18.000` lượt/tháng |
| **100 MAU** | `5.400` | `6,48M` | `2,97M` | `60.000` lượt/tháng |
| **1.000 MAU** | `54.000` | `64,80M` | `29,70M` | `600.000` lượt/tháng |
| **10.000 MAU** | `540.000` | `648,00M` | `297,00M` | `6.000.000` lượt/tháng |

> **Cảnh báo biên độ rủi ro**: Ở quy mô **1.000 MAU** trở lên, nếu có nhiều người dùng tải đề PDF lớn (`/api/hsk-exam/analyze`) hoặc chat liên tục chạm trần 20 lượt/ngày, mức tiêu thụ token có thể gấp **5×–10×** kịch bản cơ sở vì hệ thống hiện mới giới hạn theo **số lượt gọi (request count)**, chưa giới hạn theo **ngân sách token/credit thực tế theo từng loại endpoint** (ví dụ: 1 lần đọc đề PDF nặng ngang 10 lần hỏi nghĩa từ).

---

## 3. Các Thành phần Chi phí Hạ tầng Khác Cần Theo dõi

1. **Cloud Firestore (Reads / Writes / Storage)**:
   - Mỗi yêu cầu AI tiêu tốn tối thiểu `2–3` transaction reads/writes (`aiUsage`, `rateLimits`, `subscriptions`, `platformSettings/aiProviders` có cache 30s).
   - **Bắt buộc bật TTL Policy trên `expiresAt`** cho `rateLimits` và `aiUsage` để không tích tụ dung lượng lưu trữ rác.
2. **Cloud Run / Vercel Functions**:
   - Cloud Run: đặt `--min-instances 0` và `--max-instances 5` trong giai đoạn Pilot để giữ chi phí gần mức Free Tier / thấp nhất; chỉ nâng `--min-instances 1` khi cần giảm cold-start ở 100+ người dùng thường xuyên.
   - Vercel: chú ý giới hạn Function Execution Duration (`60s` trong `vercel.json`) và số lần gọi serverless trên gói Hobby vs Pro.
3. **Firebase App Check (reCAPTCHA Enterprise)**:
   - Theo dõi số lượt đánh giá miễn phí hàng tháng theo biểu phí GCP hiện hành.

---

## 4. Chính sách Bảo vệ Ngân sách Bắt buộc Trước Go-Live

1. **Thiết lập GCP Billing Budget Alert ngay lập tức**:
   - Có sẵn script `npm run setup:budget` (`scripts/setup-gcp-budget-alert.sh`) hoặc cài thủ công trong GCP Billing Console với các mốc cảnh báo **50% / 80% / 100%** (khuyến nghị đặt trần Pilot `$10–$20/tháng`).
2. **Đặt trần `AI_DAILY_LIMIT=15` cho giai đoạn Pilot** để bảo vệ ngân sách gói miễn phí trong khi theo dõi thói quen dùng thật.
3. **Nâng cấp khuyến nghị trước khi lên 1.000+ MAU**:
   - Chuyển sang **weighted credit metering** (ví dụ: chat ngắn = 1 credit, chấm bài tự luận = 3 credits, phân tích PDF đề HSK = 5 credits).
   - Bổ sung **server response cache** cho các truy vấn chiết tự / giải thích từ vựng HSK 1–6 lặp lại để giảm 40–60% lời gọi LLM.
