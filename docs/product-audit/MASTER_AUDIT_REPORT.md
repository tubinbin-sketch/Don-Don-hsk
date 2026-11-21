# BÁO CÁO KIỂM TOÁN TỔNG THỂ SẢN PHẨM — DON DON HSK (MASTER AUDIT REPORT — ĐỒNG BỘ V10)

- **Dự án**: Don Don HSK (咚咚汉语 / 汉萌羊 HSK) — `tubinbin-sketch/Don-Don-hsk` (`v1.0.0`)
- **Bản lưu lịch sử V1/V9**: [`docs/archive/v9-v10-pre-verification/MASTER_AUDIT_REPORT.md`](../archive/v9-v10-pre-verification/MASTER_AUDIT_REPORT.md) · **Báo cáo nghiệm thu V10**: [`docs/ENGINEERING_VERIFICATION_REPORT.md`](../ENGINEERING_VERIFICATION_REPORT.md)
- **Trạng thái kiểm chứng đồng bộ V10 (`2026-11-21`)**:
  - `bun install --frozen-lockfile`: **PASS** (`735` installs checked, `54ms`)
  - `npm test`: **329 / 329 PASS** (`13` suites, `0` fail, `0` skip, `25,83s`)
  - `npm run lint`: **PASS** (`0` lỗi TypeScript strict)
  - `npm run test:rules`: **PASS cục bộ** (`eslint firestore.rules` = `0` lỗi + `10/10` local mirror PASS; **CHƯA chạy Live Firestore Emulator** do container thiếu Java JDK)
  - `npm run build` & `npm run build:server`: **PASS** (`1.880` modules, `4,31s`, `index-*.js` `334,45 kB` / `92,31 kB` gzip; PWA precache `189` entries `4.026,14 KiB`; `dist-server/server.js` `694,3 kB` / `64ms`)
  - `npm run test:e2e`: **PASS 4 / 4 luồng Chromium thật** (`0` `pageerror`, `48,94s`) + `playwright-cli` **48 / 48** kiểm tra responsive (12 tuyến × 4 viewport, `0` lỗi console)
  - `bun audit --prod`: **EXIT 1 — 5 lỗ hổng bắc cầu** (`1 high`, `2 moderate`, `2 low` — xem chi tiết tại `docs/ENGINEERING_VERIFICATION_REPORT.md`)

---

## 1. Nhận định tổng quan (Executive Verdict)

**Don Don HSK** đã vượt xa mức một ứng dụng học từ vựng đơn giản: sản phẩm sở hữu **nền tảng lõi học tập tiếng Trung rất mạnh (`8,0/10`)** và **kiến trúc bảo mật lớp học/chấm bài thuộc nhóm xuất sắc** (server-authoritative transactions, tách `answerKeys`, tính giờ server, niêm phong kết quả chấm AI bằng AES-256-GCM, lọc Prompt Injection 3 ngôn ngữ, từ điển v2 sharded bản quyền sạch).

Tuy nhiên, tốc độ phát triển tính năng nhanh đã để lại **nợ kiến trúc dạng monolith lớn** (6 tệp > 2.400 dòng), **4 lớp quản lý trạng thái song song**, **trùng lặp dữ liệu từ điển `2× 1,21 MB`**, và **mô hình vận hành đơn tổ chức (`TEACHER_EMAIL_ALLOWLIST`)** khiến mức sẵn sàng thương mại SaaS hiện mới đạt **`2,7/10`**. Vòng ổn định V9 đã chặn toàn bộ lỗi sống P0/P1 ngay lập tức; bước tiếp theo cần đi theo lộ trình tái cấu trúc có kỷ luật trước khi mở rộng sang SaaS.

---

## 2. Top 10 Vấn đề Nghiêm trọng nhất (Top 10 Critical Issues)

| Hạng | Mức độ | Vấn đề thực tế | Trạng thái | Tài liệu chi tiết |
| :---: | :---: | :--- | :---: | :--- |
| **1** | **P0** | Lỗi sống `Error: 5 NOT_FOUND` trên `/api/teachers/bootstrap` do `VITE_FIRESTORE_DATABASE_ID` bị gán tên Storage bucket chứa dấu `.` | **Đã sửa (V9)** | `FINAL_STABILIZATION_REPORT.md` |
| **2** | **P0** | Lỗ hổng khách ẩn danh gọi Gemini AI trả phí không giới hạn trên `youtubeRoutes.ts` (`anonymousAllowed = true`) + thiếu kiểm tra `Origin` | **Đã sửa (V9)** | `SECURITY_AUDIT.md` |
| **3** | **P0** | Các tệp God Monolith (`chineseEngine.ts` 4.352L, `YouTubeOpenQuizHub.tsx` 3.048L, `SlideDeckStudio.tsx` 3.016L, `storeAndGradingService.ts` 2.483L) kéo nặng First Load JS và làm chậm tốc độ phát triển | **Cần xử lý ở Phase 1** | `TECHNICAL_DEBT.md` |
| **4** | **P1** | Thiếu kiểm thử Live Firebase Firestore Emulator và thiếu kiểm toán lỗ hổng dependency (`bun audit` / `npm audit`) trong CI | **Cần xử lý ở Phase 1** | `SECURITY_AUDIT.md` |
| **5** | **P1** | `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` + phân quyền giáo viên qua biến môi trường tĩnh chưa phù hợp cho vận hành Production/Multi-Tenant | **Cần khóa trước Go-Live / Phase 8** | `SAAS_READINESS.md` |
| **6** | **P1** | Quản lý chi phí AI mới đếm theo *số lượt gọi*, chưa đo *token thực tế / USD* theo từng endpoint (chat ngắn vs chấm 20 câu / đọc PDF) | **Cần xử lý ở Phase 6** | `SAAS_READINESS.md` |
| **7** | **P1** | Trùng lặp kho `hskDictionary.json` (`1,21 MB × 2`) giữa `hsk-dictionary-*.js` và `dictionaryWorker-*.js`; Workbox precache vẫn còn `3,86 MB` | **Đã giảm 1,18 MB ở V9; gom nguồn ở Phase 1** | `PERFORMANCE_AUDIT.md` |
| **8** | **P1** | 4 cơ chế quản lý trạng thái song song (`App.tsx` state + `AppStoreContext` + `localStorage/CustomEvent` + Firestore `onSnapshot`) | **Cần xử lý ở Phase 1 & 4** | `PROJECT_ARCHITECTURE.md` |
| **9** | **P2** | Mật độ điều khiển cao và phân mảnh luồng Luyện tập (`HskPracticeHub` vs `PracticeStudio` vs `ShadowingStudio`), chưa có bộ UI primitive thống nhất | **Cần xử lý ở Phase 2 & 4** | `UI_UX_AUDIT.md` |
| **10** | **P2** | Lệch schema `UserSrsRecord` trong `firebase-blueprint.json` so với `firestore.rules` dòng 346, và mã bán dư thừa trong `selfPracticeTest.ts` | **Cần xử lý ở Phase 1** | `TECHNICAL_DEBT.md` |

---

## 3. Top 10 Cơ hội Cải thiện & Tăng trưởng Giá trị lớn nhất

1. **Tách `chineseEngine.ts` + gom 1 nguồn từ điển duy nhất (Phase 1)**: Giảm ngay >30% dung lượng JS tải đầu `/` và giảm 50% băng thông tải từ điển lần đầu.
2. **Hợp nhất Trung tâm Luyện 4 kỹ năng `/luyen-tap` (Phase 4)**: Biến các công cụ rời rạc (Đề HSK, HSKK 60s, Shadowing, Video OpenQuiz) thành 1 hành trình luyện thi HSK liền mạch.
3. **Biến 3 tính năng khác biệt hóa thành động lực chuyển đổi trả phí**: YouTube/Douyin OpenQuiz + Trợ giảng AI 咚咚 + Bản đồ nhiệt HSK 1–6 là bộ USP rất mạnh tại thị trường Việt Nam.
4. **Onboarding 3 bước + Placement Test 3 phút (Phase 3)**: Tăng mạnh tỷ lệ kích hoạt (Activation) và giữ chân D7 cho học viên tự học mới.
5. **AI Gateway có Token Metering & Server Prompt Cache (Phase 6)**: Cắt 40–60% chi phí LLM lặp lại cho câu hỏi từ vựng/ngữ pháp chuẩn HSK và bảo vệ biên lợi nhuận SaaS.
6. **Teacher Grading Queue & Ngân hàng bài giảng dùng lại (Phase 7)**: Giúp giáo viên duyệt bài tự luận AI chấm hàng loạt trong vài phút, tạo lý do rõ ràng để trung tâm trả tiền B2B.
7. **Unified Design System 10 Primitives + Semantic Tone Tokens (Phase 2)**: Nâng độ sắc nét thương hiệu lên tầm sản phẩm EdTech thương mại và đạt chuẩn A11y trên cả 5 theme.
8. **Chuyển `api_general` & cache phụ đề sang lớp cache phân tán khi scale (Phase 10)**: Đảm bảo ổn định trên Vercel Serverless / Cloud Run đa instance.
9. **Cổng Super Admin & Learning Center tự phục vụ (Phase 8)**: Xóa hoàn toàn thao tác kỹ thuật thủ công khi onboard giáo viên hoặc trung tâm mới.
10. **Tích hợp thanh toán VietQR/PayOS + Stripe theo gói Credit/Seat (Phase 9)**: Mở khóa doanh thu định kỳ (MRR) song song cho cả học viên cá nhân (B2C) lẫn trung tâm tiếng Trung (B2B).

---

## 4. Ma trận Quyết định: Nên giữ — Nên tái cấu trúc — Tuyệt đối chưa làm vội

### A. PHẢI GIỮ NGUYÊN (Core Assets — Không được làm hỏng)
- Kiến trúc **Server-Authoritative Classroom**: `claimStudentSlotTransaction`, `submitAssignmentTransaction`, `resetStudentSlotTransaction`, `assignmentStarts` timer, `answerKeys` isolation, `submissionNonce`.
- Cơ chế **niêm phong kết quả chấm bài AI** (`gradingToken` AES-256-GCM gắn `uid` + `assignmentId` + SHA-256 bài làm).
- **Kho từ điển v2 bản quyền sạch** (`public/dict/v2/`, `NOTICE.md`, `hanzi-writer-data` self-hosted, 63 ảnh minh họa SVG cục bộ).
- **Bản sắc thương hiệu ấm áp** (giấy ấm `#FAF7F2`, cam trống `#B93C0B`, `Noto Serif SC` + `Be Vietnam Pro`, 5 theme + chống nháy `theme-init.js`).
- **Bộ lọc bảo mật AI đa ngôn ngữ** (`sanitizeAiUserInput`, `sanitizeAiOutputObject`, fail-closed App Check & AI Quota).

### B. NÊN TÁI CẤU TRÚC CÓ KIỂM SOÁT (Refactor Incrementally)
- Chia nhỏ 5 tệp monolith lớn nhất (`chineseEngine.ts`, `YouTubeOpenQuizHub.tsx`, `SlideDeckStudio.tsx`, `storeAndGradingService.ts`, `firebase.ts`).
- Hợp nhất `HskPracticeHub` + `PracticeStudio` và tách `StudentLessonView` khỏi `TeacherDeckEditor`.
- Gom 1 nguồn dữ liệu từ điển cho cả main thread và Web Worker; giảm Workbox precache `< 1,8 MB`.
- Chuẩn hóa 10 UI primitives & tách `src/index.css`; tách bộ E2E `659` dòng thành nhiều spec độc lập.

### C. TUYỆT ĐỐI CHƯA LÀM VỘI (Do NOT Do Yet)
- **KHÔNG viết lại từ đầu (Big Bang Rewrite)** hoặc đổi framework (ví dụ chuyển sang Next.js) — sẽ đốt 2–3 tháng mà không tạo thêm giá trị người học và phá vỡ 299 test đang chạy ổn.
- **KHÔNG tích hợp thanh toán / Billing / Multi-Org trước khi xong Phase 1 (Foundation) & Phase 6 (AI Token Metering)** — bán gói trả phí khi chưa kiểm soát được chi phí token AI và mã nguồn còn monolith sẽ gây lỗ biên lợi nhuận và nợ vận hành nặng.
- **KHÔNG thay đổi cấu trúc bảng Firestore hiện có đột ngột** khi chưa có kế hoạch di chuyển dữ liệu (migration) và test trên Live Firestore Emulator.
- **KHÔNG tự xây dựng mô hình chấm phát âm AI riêng** khi dữ liệu người dùng còn ít — hãy ưu tiên tối ưu trải nghiệm Web Speech + API sẵn có trước.

---

## 5. Lộ trình nâng cấp tối ưu (Tóm tắt thứ tự thực thi khuyến nghị)

```
[Hiện tại: V9 Ổn định]
   │
   ▼
Phase 1 (P0 — 2–3 tuần): Tách Monolith lõi + Gom nguồn từ điển + Live Emulator & bun audit trong CI
   │
   ├──▶ Phase 2 (P1 — 2 tuần): Unified Design System (10 UI primitives + tách CSS)
   │       │
   │       ├──▶ Phase 3 (P1 — 2 tuần): Landing Page + Onboarding 3 bước
   │       └──▶ Phase 4 (P1 — 3 tuần): Hợp nhất /luyen-tap + Tách Student/Teacher Lesson
   │
   └──▶ Phase 6 (P1 — 2–3 tuần): AI Gateway + Token/Credit Metering + Server Cache
           │
           ▼
        Phase 7 (P1 — 3 tuần): Teacher Platform Pro (Grading Queue + Library)
           │
           ▼
        Phase 8 & 9 (P2 — 7 tuần): Admin/Center Portal → Multi-Org + Subscription + VietQR/Stripe
           │
           ▼
        Phase 10 (P0 Go-Live / P3 Scale): App Check Production + TTL + Backup + Load Test k6
```

---

## 6. Mục lục trọn bộ 9 tài liệu Kiểm toán Tổng thể (`docs/product-audit/`)

1. [`PROJECT_ARCHITECTURE.md`](./PROJECT_ARCHITECTURE.md) — Kiến trúc hệ thống, bản đồ file monolith, 24 routes & Firestore collections.
2. [`FEATURE_INVENTORY.md`](./FEATURE_INVENTORY.md) — Kiểm kê & phân loại 16 phân hệ vào 7 nhóm sản phẩm chuẩn.
3. [`UI_UX_AUDIT.md`](./UI_UX_AUDIT.md) — Đánh giá giao diện, điểm nghẽn trải nghiệm & đề xuất Design System thống nhất.
4. [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) — Kiểm toán 11 bề mặt bảo mật, bản vá V9 & rủi ro còn lại trước SaaS.
5. [`PERFORMANCE_AUDIT.md`](./PERFORMANCE_AUDIT.md) — Số liệu bundle thực đo, tối ưu PWA V9 & 6 điểm nghẽn hiệu năng tiếp theo.
6. [`TECHNICAL_DEBT.md`](./TECHNICAL_DEBT.md) — Danh mục 12 khoản nợ kỹ thuật kèm lộ trình trả nợ an toàn.
7. [`SAAS_READINESS.md`](./SAAS_READINESS.md) — Chấm điểm & phân tích khoảng cách 9 trụ cột SaaS (không implement).
8. [`MASTER_ROADMAP.md`](./MASTER_ROADMAP.md) — Lộ trình chi tiết 10 giai đoạn (đủ 9 trường/giai đoạn + ưu tiên P0–P3).
9. [`MASTER_AUDIT_REPORT.md`](./MASTER_AUDIT_REPORT.md) — Báo cáo tổng hợp điều hành (tài liệu này).
