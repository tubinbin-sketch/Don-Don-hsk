# ĐÁNH GIÁ MỨC ĐỘ SẴN SÀNG SAAS — DON DON HSK (SAAS READINESS)

> **Lưu ý phạm vi**: Tài liệu này chỉ phân tích khoảng cách kiến trúc (Gap Analysis) giữa phiên bản hiện tại (Single-Tenant Classroom App) và một nền tảng EdTech SaaS đa tổ chức (B2C + B2B2C). **Không triển khai code SaaS trong vòng kiểm toán này.**

---

## 1. Bảng chấm điểm sẵn sàng SaaS theo 9 trụ cột

| STT | Trụ cột SaaS | Điểm hiện tại (/10) | Hiện trạng thực tế trong mã nguồn | Khoảng cách bắt buộc phải xây |
| :---: | :--- | :---: | :--- | :--- |
| 1 | **Student Platform (Học viên)** | **8,0 / 10** | Học bài, từ điển >120k, SRS, viết chữ A4, Shadowing, Video Hub, HSKK, Bài tập, Daily Quests/Heatmap rất mạnh. | Onboarding chọn mục tiêu HSK, Placement Test, đồng bộ lịch sử học đa thiết bị tin cậy, trang hồ sơ cá nhân & gói cước. |
| 2 | **Teacher Platform (Giáo viên)** | **6,5 / 10** | Tạo lớp, mã tham gia + slot học viên, soạn slide, giao bài, bảng xếp hạng, xem điểm AI tự luận có nhãn duyệt. | Chấm & phản hồi hàng loạt theo từng câu, ngân hàng đề dùng lại giữa nhiều lớp, lịch học/điểm danh, báo cáo tiến độ từng học viên xuất PDF/Excel. |
| 3 | **Super Admin Platform (Quản trị hệ thống)** | **1,0 / 10** | **Chưa có UI**. Cấp quyền giáo viên hiện phải sửa biến môi trường `TEACHER_EMAIL_ALLOWLIST` và redeploy. | Cổng `/admin` riêng: duyệt/thu hồi giáo viên & trung tâm, quản lý ngân hàng học liệu chuẩn HSK, giám sát lỗi, quản lý gói cước & feature flags. |
| 4 | **Learning Center / School Portal (Trung tâm ngoại ngữ)** | **0,5 / 10** | **Chưa có**. Lớp học chỉ gắn trực tiếp với 1 `teacherUid`. | Thực thể `Center / Organization`, vai trò `Center Admin` + `Academic Lead` + `Teacher`, chuyển giao lớp khi đổi giáo viên, thương hiệu riêng (co-branding). |
| 5 | **Multi-Org & Multi-Tenant Architecture** | **1,5 / 10** | Dữ liệu lớp học nằm phẳng tại `/classes/{classId}` theo `teacherUid`; chưa có khóa cô lập `orgId` và Custom Claims đa vai trò. | Mô hình `organizations/{orgId}` + `memberships/{orgId}_{uid}`, JWT Custom Claims `{ role, orgIds, planTier }`, cô lập dữ liệu nghiêm ngặt trong `firestore.rules`. |
| 6 | **Subscription & Entitlements (Gói dịch vụ & Quyền lợi)** | **0,0 / 10** | Toàn bộ tính năng mở đồng đều; phân quyền AI chỉ phân biệt "trong lớp / giáo viên" vs "khách". | Ma trận gói (Free / Student Plus / Teacher Pro / Center Enterprise), bảng `subscriptions/{subId}`, middleware kiểm tra `entitlements` (Feature Gate) trên cả server lẫn client. |
| 7 | **AI Usage & Cost Management (Quản trị chi phí AI)** | **5,0 / 10** | Đã có đếm số lượt gọi ngày (`aiUsage`) + rate limit phút (`ai_minute`) + cache client 3 tầng + fail-closed trên production. | Chưa đo **token thực tế (input/output tokens)** và chi phí USD theo từng endpoint; chưa phân biệt trọng số giữa chat ngắn (~300 tokens) với chấm 20 câu / phân tích PDF (~15.000 tokens); chưa có hạn mức theo gói & tổ chức (`orgBudget`). |
| 8 | **Payment & Billing (Thanh toán & Hóa đơn)** | **0,0 / 10** | Chưa tích hợp cổng thanh toán. | Tích hợp cổng phù hợp thị trường Việt Nam & quốc tế (PayOS / VietQR / Sepay cho nội địa + Stripe cho quốc tế), webhook idempotent, trạng thái gia hạn/hết hạn (`grace period`), lịch sử hóa đơn. |
| 9 | **Product & Learning Analytics (Phân tích dữ liệu)** | **2,0 / 10** | Mới có `clientErrors` (log lỗi) và chỉ số đơn lẻ của từng học viên (`DailyQuests`, `HskMasteryHeatmap`). | Tracking sự kiện học tập không chứa PII (Activation, D1/D7/D30 Retention, tỷ lệ hoàn thành bài tập, câu hay sai nhất của lớp, tỷ lệ chuyển đổi Free → Paid). |

**Điểm trung bình hiện tại: `2,7 / 10` cho mô hình SaaS thương mại — nhưng `8,0 / 10` cho năng lực lõi học tập (EdTech Core Product).**

---

## 2. Phân tích sâu 4 nút thắt kiến trúc khi chuyển sang SaaS

### 2.1. Từ `TEACHER_EMAIL_ALLOWLIST` sang mô hình RBAC đa tổ chức
- **Hiện tại**: `server/middleware/authAndRateLimitMiddleware.ts` kiểm tra email trong biến môi trường tĩnh `TEACHER_EMAIL_ALLOWLIST`. Mô hình này không thể tự phục vụ (self-serve) cho hàng trăm giáo viên hay trung tâm mới đăng ký.
- **Kiến trúc mục tiêu**:
  - Thêm collection `/organizations/{orgId}` và `/organizations/{orgId}/members/{uid}` (`role: 'org_admin' | 'teacher' | 'ta' | 'student'`, `status: 'active' | 'suspended'`).
  - Thêm `/systemAdmins/{uid}` (chỉ gán bằng script quản trị server-side) cho vai trò `Super Admin`.
  - Đồng bộ quyền vào Firebase Custom Claims và kiểm tra trạng thái `active` trên server cho các thao tác nhạy cảm.

### 2.2. Từ đếm "lượt gọi AI" sang hệ thống "AI Credit / Token Metering"
- **Hiện tại**: `aiUsage/{uid}_{YYYY-MM-DD}` cộng `1` cho mọi endpoint AI dù `POST /api/ai/mnemonic` chỉ tốn ~0,0002 USD còn `POST /api/hsk-exam/analyze` tốn ~0,01–0,03 USD.
- **Kiến trúc mục tiêu**:
  - Gắn trọng số Credit theo từng endpoint (ví dụ: Chat/Mnemonic = `1 credit`, Chấm bài tự luận = `3 credits`, Phân tích đề PDF / Video Audio = `5 credits`).
  - Ghi log tiêu thụ chuẩn hóa (`aiLedger`: `uid`, `orgId`, `endpoint`, `provider`, `inputTokens`, `outputTokens`, `estimatedCostUsd`, `creditsCharged`) để tính biên lợi nhuận (Gross Margin) trên từng gói cước.

### 2.3. Tách lớp lưu trữ cho bài toán báo cáo & thống kê (Firestore vs SQL)
- Cloud Firestore rất mạnh cho đồng bộ thời gian thực lớp học và offline persistence (`persistentLocalCache`), nhưng kém hiệu quả và tốn chi phí đọc cho các truy vấn tổng hợp (analytics cohort, báo cáo doanh thu, tìm kiếm toàn hệ thống của Super Admin).
- **Khuyến nghị**: Giữ Cloud Firestore cho toàn bộ luồng học tập thời gian thực; khi bắt đầu Giai đoạn 8–9 (Admin & Billing), bổ sung cơ sở dữ liệu quan hệ (Cloud SQL PostgreSQL) hoặc BigQuery export cho **Billing Ledger, Subscriptions, Invoices và Analytics**.

### 2.4. Tuân thủ dữ liệu & Quyền riêng tư học sinh
- Học sinh có thể là học sinh phổ thông/sinh viên dùng tài khoản ẩn danh hoặc Google.
- Khi mở rộng cho trung tâm: cần cơ chế **Data Export & Account Deletion (Right to be Forgotten)** cho từng học viên, nhật ký kiểm toán (`auditLogs`) cho thao tác giáo viên/quản trị viên sửa điểm hoặc xóa lớp, và phân tách dữ liệu theo `orgId` tuyệt đối không rò rỉ chéo giữa hai trung tâm.
