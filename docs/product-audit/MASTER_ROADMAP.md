# LỘ TRÌNH NÂNG CẤP TỔNG THỂ 10 GIAI ĐOẠN — DON DON HSK (MASTER ROADMAP)

Lộ trình chuyển hóa **Don Don HSK** từ một ứng dụng lớp học đơn lẻ đã ổn định (V9) thành nền tảng EdTech học tiếng Trung HSK & quản lý lớp học chuẩn SaaS. Mỗi giai đoạn được thiết kế độc lập, có tiêu chí hoàn thành đo lường được và **không phá vỡ các phân hệ đang chạy ổn định**.

---

## Tổng quan thứ tự triển khai & mức ưu tiên

| Giai đoạn | Tên giai đoạn | Ưu tiên | Phụ thuộc |
| :---: | :--- | :---: | :--- |
| **Phase 1** | Foundation & Modular Refactoring (Nền tảng kỹ thuật) | **P0** | Hoàn tất V9 |
| **Phase 2** | Unified Design System & Component Library | **P1** | Phase 1 |
| **Phase 3** | Public Landing Page, Onboarding & Placement Funnel | **P1** | Phase 2 |
| **Phase 4** | Unified Learning Experience (Hợp nhất trải nghiệm học) | **P1** | Phase 1, 2 |
| **Phase 5** | Structured HSK 1–6 Content & CMS Pipeline | **P2** | Phase 1, 4 |
| **Phase 6** | AI Platform, Token Metering & Quality Guardrails | **P1** | Phase 1 |
| **Phase 7** | Teacher Platform Pro (Quản lý lớp & chấm bài chuyên sâu) | **P1** | Phase 2, 6 |
| **Phase 8** | Admin Platform (Super Admin & Learning Center Ops) | **P2** | Phase 6, 7 |
| **Phase 9** | SaaS Infrastructure (Multi-Org, Subscription, Billing) | **P2** | Phase 6, 8 |
| **Phase 10** | Production Readiness, Observability & Launch Scale | **P0 / P3** | Toàn bộ Phase 1–9 |

---

## Phase 1: Foundation & Modular Refactoring (Nền tảng kỹ thuật) — `[P0]`

1. **Mục tiêu**: Phá vỡ các tệp monolith lớn nhất (`chineseEngine.ts`, `storeAndGradingService.ts`, `firebase.ts`, `YouTubeOpenQuizHub.tsx`), gom nguồn dữ liệu từ điển về 1 bản duy nhất và khóa quy trình CI đầy đủ.
2. **Phạm vi**:
   - Tách `src/utils/chineseEngine.ts` (4.352 dòng) thành 4 module nhỏ; loại bỏ import tĩnh `hsk-engine` khỏi đường dẫn tải đầu `/`.
   - Loại bỏ static import `src/firebase.ts` tại `AuthModal`, `ClassroomManager`, `StudentAssignmentArena`; đồng bộ `firebase-blueprint.json` với `firestore.rules`.
   - Bỏ đóng gói trùng `hskDictionary.json` giữa `hsk-dictionary-*.js` và `dictionaryWorker-*.js`; tinh gọn Workbox precache xuống `< 1,8 MB`.
   - Tách `server/services/storeAndGradingService.ts` (2.483 dòng) thành `firebaseAdmin`, `firestoreAdapter`, `inMemoryAdapter`, `gradingEngine`.
   - Dọn mã dư trong `src/utils/selfPracticeTest.ts`.
   - Bổ sung `bun audit` và `firebase emulators:exec --only firestore "npm run test:rules"` vào `.github/workflows/ci.yml`.
3. **File / Module liên quan**: `src/utils/chineseEngine.ts`, `src/firebase.ts`, `src/workers/dictionaryWorker.ts`, `server/services/storeAndGradingService.ts`, `vite.config.ts`, `firebase-blueprint.json`, `.github/workflows/ci.yml`.
4. **Phụ thuộc**: Đã hoàn tất ổn định V9 (299 unit tests + 4 E2E PASS).
5. **Mức ưu tiên**: **P0** (Bắt buộc làm đầu tiên để mọi phase sau đi nhanh và an toàn).
6. **Rủi ro**: Vỡ đường dẫn import hoặc hỏng lazy chunk trên production build.
7. **Cách kiểm thử**: `npm run lint`, `npm test`, `npm run test:rules` (trên live Firestore Emulator), `npm run build` (kiểm tra kích thước chunk), `npm run test:e2e`, `bun audit`.
8. **Tiêu chí hoàn thành (Definition of Done)**: Không còn file logic > 1.200 dòng ở lõi; First Load JS giảm tối thiểu 30%; PWA precache `< 1,8 MB`; CI chạy xanh cả Emulator Rules lẫn dependency audit.
9. **Ước lượng thời gian**: 2–3 tuần (chia thành 5–6 PR nhỏ độc lập).

---

## Phase 2: Unified Design System & Component Library — `[P1]`

1. **Mục tiêu**: Chuẩn hóa toàn bộ giao diện theo 1 ngôn ngữ thiết kế thống nhất, xóa màu Tailwind cứng rời rạc, bổ sung A11y (focus-trap, vùng chạm ≥ 44px) và giảm dung lượng CSS toàn cục.
2. **Phạm vi**:
   - Tách `src/index.css` (2.741 dòng) thành `tokens.css`, `base.css`, `animations.css`, `print-a4.css`.
   - Hoàn thiện bộ 10 primitive UI trong `src/components/ui/` (`Button`, `Input`, `Select`, `Badge`, `Card`, `Tabs`, `Modal/Sheet`, `Popover`, `EmptyState`, `Skeleton`).
   - Thay toàn bộ màu cứng (`emerald-*`, `rose-*`, `amber-*`) bằng semantic tokens (`success`, `danger`, `warning`, `tone-1..4`) và xác minh WCAG AA trên cả 5 theme.
3. **File / Module liên quan**: `src/index.css`, `docs/DESIGN.md`, `src/components/ui/*`, `scripts/codemod-design-tokens.py`.
4. **Phụ thuộc**: Phase 1.
5. **Mức ưu tiên**: **P1**.
6. **Rủi ro**: Thay đổi visual regression trên dark mode (`moon-night`) hoặc phiếu in A4.
7. **Cách kiểm thử**: `theme.test.ts`, chụp ảnh đối chiếu Playwright trên 5 theme ở desktop (`1440px`) và mobile (`390px`), kiểm tra bàn phím Tab/Escape trên mọi modal.
8. **Tiêu chí hoàn thành**: 100% trang chính dùng primitive từ `src/components/ui/`; `0` lỗi tương phản WCAG AA trên văn bản chính; `index-*.css` giảm dưới `120 kB` raw.
9. **Ước lượng thời gian**: 2 tuần.

---

## Phase 3: Public Landing Page, Onboarding & Placement Funnel — `[P1]`

1. **Mục tiêu**: Tạo phễu thu hút và chuyển đổi cho khách mới (học viên tự học, giáo viên, trung tâm) mà không làm phiền học viên đã đăng nhập.
2. **Phạm vi**:
   - Trang giới thiệu công khai `/gioi-thieu` (hoặc `/` cho khách chưa từng học, tự chuyển sang Dashboard cho người đã có phiên/tiến độ) trình bày rõ 4 trụ cột: Từ điển >120k, SRS & Viết chữ A4, Video OpenQuiz, Lớp học Giáo viên.
   - Luồng Onboarding 3 bước (Chọn vai trò → Chọn mục tiêu HSK 1–6 & số phút/ngày → Bắt đầu bài đầu tiên hoặc Làm bài xếp lớp nhanh 3 phút).
   - Trang bảng giá dự kiến & đăng ký dùng thử cho giáo viên.
3. **File / Module liên quan**: `src/App.tsx`, `src/components/HomeDashboard.tsx`, `src/components/AuthModal.tsx`, module mới `src/components/marketing/` & `src/components/onboarding/`.
4. **Phụ thuộc**: Phase 2 (Design System).
5. **Mức ưu tiên**: **P1**.
6. **Rủi ro**: Làm tăng bước cản (friction) cho học viên cũ hoặc học viên vào thẳng từ link lớp học.
7. **Cách kiểm thử**: E2E luồng khách mới (chưa có `localStorage`) vs học viên quay lại vs học viên vào thẳng `/dang-nhap` bằng mã lớp; kiểm tra Lighthouse SEO & LCP `< 2,5s`.
8. **Tiêu chí hoàn thành**: Khách mới hoàn thành onboarding trong `< 45 giây`; học viên cũ vào thẳng Dashboard không bị chặn; SEO meta/OpenGraph/JSON-LD đạt chuẩn.
9. **Ước lượng thời gian**: 2 tuần.

---

## Phase 4: Unified Learning Experience (Hợp nhất trải nghiệm học) — `[P1]`

1. **Mục tiêu**: Đơn giản hóa điều hướng, hợp nhất 2 trang luyện tập phân mảnh và nâng cấp trải nghiệm học trên mobile.
2. **Phạm vi**:
   - Hợp nhất `HskPracticeHub.tsx` và `PracticeStudio.tsx` thành trung tâm Luyện 4 kỹ năng thống nhất dưới `/luyen-tap` (Nghe · Nói HSKK · Đọc · Viết & Đề thi).
   - Tách `StudentLessonView` gọn nhẹ khỏi `SlideDeckStudio.tsx` (3.016 dòng).
   - Giảm tải mật độ nút trong `YouTubeOpenQuizHub.tsx` (gom cài đặt phụ đề phụ vào 1 popover, ưu tiên nút nghe/nhại/điền từ chính).
   - Đồng bộ thống nhất 1 trạng thái học (`WordLearningStatus`) xuyên suốt Từ điển ↔ Bài học ↔ Flashcard ↔ Video ↔ Heatmap.
3. **File / Module liên quan**: `src/components/SlideDeckStudio.tsx`, `src/components/HskPracticeHub.tsx`, `src/components/PracticeStudio.tsx`, `src/components/ShadowingStudio.tsx`, `src/components/video/YouTubeOpenQuizHub.tsx`.
4. **Phụ thuộc**: Phase 1, Phase 2.
5. **Mức ưu tiên**: **P1**.
6. **Rủi ro**: Ảnh hưởng thói quen của học viên hiện hữu nếu đổi URL cũ.
7. **Cách kiểm thử**: Giữ 100% redirect cho URL cũ (`/viet-chu`, `/bang-xep-hang`, `/luyen-tap/:tab`), chạy bộ E2E tách theo phân hệ trên desktop & mobile viewport.
8. **Tiêu chí hoàn thành**: Giảm số cấp menu lồng nhau; người học tra 1 từ ở bất kỳ trang nào đều lưu 1 chạm vào SRS và thấy cập nhật ngay trên Heatmap.
9. **Ước lượng thời gian**: 3 tuần.

---

## Phase 5: Structured HSK 1–6 Content & CMS Pipeline — `[P2]`

1. **Mục tiêu**: Mở rộng nội dung học liệu có bản quyền sạch (từ vựng, ngữ pháp, bài đọc, ngân hàng đề thi HSK 1–6) tách biệt khỏi mã nguồn ứng dụng.
2. **Phạm vi**:
   - Chuẩn hóa pipeline dữ liệu (`scripts/build-dictionary-v2.py`, `scripts/check-dict-data.py`) cho cả bài đọc phân cấp, ngữ pháp HSK 1–6 và bộ video mẫu (`CURATED_OPENQUIZ_LESSONS` tách ra JSON tĩnh).
   - Hoàn thiện danh sách `267` mục từ thiếu âm Hán Việt trong `docs/DICTIONARY_REVIEW_LIST.json`.
   - Thiết kế định dạng gói học liệu (Course Pack JSON có version & checksum) để nạp động hoặc giáo viên nhân bản vào lớp.
3. **File / Module liên quan**: `public/dict/v2/`, `scripts/build-*.py`, `docs/DICTIONARY_REVIEW_LIST.json`, `src/data/chineseData.ts`.
4. **Phụ thuộc**: Phase 1, Phase 4.
5. **Mức ưu tiên**: **P2**.
6. **Rủi ro**: Vi phạm giấy phép nguồn mở nếu không kiểm tra LICENSE trước khi nạp dữ liệu mới.
7. **Cách kiểm thử**: Script kiểm tra tự động `check-dict-data.py` (không file rỗng, gzip `< 100 KB`, đầy đủ `NOTICE.md`), unit test tìm kiếm & phân tích câu.
8. **Tiêu chí hoàn thành**: 100% học liệu HSK 1–6 có cấu trúc chuẩn, tải lười theo cấp độ, ghi công bản quyền minh bạch.
9. **Ước lượng thời gian**: 3–4 tuần (chạy song song với Phase 6–7).

---

## Phase 6: AI Platform, Token Metering & Quality Guardrails — `[P1]`

1. **Mục tiêu**: Biến lớp gọi AI rời rạc thành AI Gateway có kiểm soát chi phí theo token/credit, định tuyến đa nhà cung cấp (Gemini / Claude / Groq) thông minh và đo chất lượng chấm bài.
2. **Phạm vi**:
   - Tách lớp `AiGatewayService` khỏi `hanziAndAiRoutes.ts` và `youtubeRoutes.ts`.
   - Triển khai **Token & Credit Metering** (`aiLedger`: ghi nhận `inputTokens`, `outputTokens`, `estimatedCostUsd`, `creditsCharged` theo `uid` và `orgId`), gán trọng số credit khác nhau cho chat nhẹ vs chấm tự luận / phân tích PDF.
   - Cơ chế cache server-side (hash prompt ngữ cảnh công cộng như giải thích từ vựng/ngữ pháp chuẩn HSK) để giảm 40–60% chi phí lặp lại.
   - Bổ sung bộ đánh giá tự động (golden eval dataset 30 câu tự luận HSK 1–6) kiểm tra độ ổn định schema và chất lượng phản hồi tiếng Việt của `POST /api/ai/grade-assignment`.
3. **File / Module liên quan**: `server/services/geminiAiService.ts`, `server/routes/hanziAndAiRoutes.ts`, `server/routes/youtubeRoutes.ts`, `server/routes/hskExamRoutes.ts`, `server/middleware/authAndRateLimitMiddleware.ts`.
4. **Phụ thuộc**: Phase 1.
5. **Mức ưu tiên**: **P1** (Sống còn cho biên lợi nhuận khi có nhiều người dùng).
6. **Rủi ro**: Thay đổi giá hoặc giới hạn RPM của nhà cung cấp AI; timeout trên serverless Vercel.
7. **Cách kiểm thử**: Unit test credit deduction nguyên tử (trừ credit + hoàn credit khi provider lỗi 5xx), test fallback Gemini → Anthropic → Groq, test tải giới hạn quota.
8. **Tiêu chí hoàn thành**: Kiểm soát chính xác 100% chi phí AI theo người dùng/lớp; không còn rủi ro 1 user đốt hết ngân sách ngày bằng các endpoint nặng.
9. **Ước lượng thời gian**: 2–3 tuần.

---

## Phase 7: Teacher Platform Pro (Nền tảng Giáo viên chuyên sâu) — `[P1]`

1. **Mục tiêu**: Nâng cấp trải nghiệm giảng dạy để giáo viên tiết kiệm 70% thời gian soạn bài, chấm bài và theo dõi tiến độ lớp.
2. **Phạm vi**:
   - Tách riêng `TeacherDeckEditor` và `ClassroomLiveMode` (đóng gói `LiveTeachingToolkit` + `ClassroomLuckyWheelModal` nạp lười).
   - Màn hình **Duyệt & Chấm bài tự luận (Grading Queue)**: xem nhanh điểm AI đề xuất, chỉnh điểm trực tiếp kèm nhận xét giáo viên (lưu lịch sử sửa điểm), xuất bảng điểm CSV/Excel.
   - Thư viện bài tập & bộ từ dùng lại giữa nhiều lớp (`Teacher Library` → nhân bản vào bất kỳ lớp nào).
   - Cảnh báo học viên tụt chuỗi hoặc chưa nộp bài sắp quá hạn.
3. **File / Module liên quan**: `src/components/ClassroomManager.tsx`, `src/components/SlideDeckStudio.tsx`, `src/components/LiveTeachingToolkit.tsx`, `server/routes/classroomRoutes.ts`.
4. **Phụ thuộc**: Phase 2, Phase 6.
5. **Mức ưu tiên**: **P1**.
6. **Rủi ro**: Sửa điểm của giáo viên cần luật phân quyền rõ ràng trong `firestore.rules` và server endpoint mới.
7. **Cách kiểm thử**: Unit test quyền chỉ giáo viên chủ nhiệm lớp mới sửa được nhận xét/điểm duyệt; E2E tạo lớp → giao bài → học sinh nộp → giáo viên duyệt điểm.
8. **Tiêu chí hoàn thành**: Giáo viên quản lý trơn tru 3–5 lớp song song, duyệt toàn bộ bài tự luận của 1 lớp 30 học sinh trong `< 10 phút`.
9. **Ước lượng thời gian**: 3 tuần.

---

## Phase 8: Admin Platform (Super Admin & Learning Center Ops) — `[P2]`

1. **Mục tiêu**: Xóa bỏ hoàn toàn việc vận hành thủ công qua biến môi trường (`TEACHER_EMAIL_ALLOWLIST`), cung cấp cổng quản trị cho chủ nền tảng và trung tâm ngoại ngữ.
2. **Phạm vi**:
   - Cổng **Super Admin (`/admin`)**: duyệt/thu hồi quyền giáo viên & trung tâm, cấu hình hạn mức AI mặc định, xem bảng tổng hợp sức khỏe hệ thống & `clientErrors`, bật/tắt Feature Flags.
   - Cổng **Learning Center (`/trung-tam/:orgId`)**: quản lý danh sách giáo viên của trung tâm, phân công/chuyển giao lớp học, tổng hợp tỷ lệ hoàn thành bài tập toàn trung tâm.
   - Bảng `auditLogs` bất biến ghi nhận mọi thao tác quản trị nhạy cảm.
3. **File / Module liên quan**: `firestore.rules`, `server/middleware/authAndRateLimitMiddleware.ts`, route mới `server/routes/adminRoutes.ts`, giao diện mới `src/components/admin/`.
4. **Phụ thuộc**: Phase 6, Phase 7.
5. **Mức ưu tiên**: **P2**.
6. **Rủi ro**: Leo thang đặc quyền (Privilege Escalation) nếu kiểm tra claims/vai trò thiếu chặt chẽ.
7. **Cách kiểm thử**: Security test toàn diện cho IDOR chéo tổ chức (`Org A` truy cập `Org B` → `403`), test Live Firestore Emulator Rules.
8. **Tiêu chí hoàn thành**: 0 lần phải redeploy server chỉ để thêm hoặc thu hồi một giáo viên mới; cô lập 100% dữ liệu giữa các trung tâm.
9. **Ước lượng thời gian**: 3 tuần.

---

## Phase 9: SaaS Infrastructure (Multi-Org, Subscription, Billing & Analytics) — `[P2]`

1. **Mục tiêu**: Hoàn thiện hạ tầng thương mại hóa bền vững (B2C học viên tự học + B2B giáo viên/trung tâm).
2. **Phạm vi**:
   - Thiết kế mô hình gói cước (Free / Student Plus / Teacher Pro / Center Plan) và lớp `EntitlementService` kiểm tra quyền lợi phía server.
   - Tích hợp thanh toán (VietQR / PayOS nội địa + Stripe quốc tế) với webhook xác thực chữ ký, xử lý idempotency, tự động nâng/hạ gói và `grace period` 3 ngày.
   - Bổ sung PostgreSQL (Cloud SQL) hoặc bảng đối soát chuyên biệt cho `subscriptions`, `invoices`, `paymentEvents` và dashboard Product Analytics (Activation, Retention D7/D30, MRR, AI Margin).
3. **File / Module liên quan**: `server/routes/billingRoutes.ts` (mới), `server/services/entitlementService.ts` (mới), `firestore.rules`, schema quan hệ (Cloud SQL/Drizzle).
4. **Phụ thuộc**: Phase 6, Phase 8.
5. **Mức ưu tiên**: **P2**.
6. **Rủi ro**: Sai lệch đối soát tiền (double-charge / webhook retry), rò rỉ tính năng trả phí nếu chỉ kiểm tra ở client.
7. **Cách kiểm thử**: Test webhook giả lập (replay, chữ ký sai, out-of-order events), test hạ gói khi hết hạn vẫn bảo toàn dữ liệu học tập của người dùng.
8. **Tiêu chí hoàn thành**: Luồng nâng cấp gói → mở hạn mức AI/lớp học → xuất biên nhận → gia hạn/hủy chạy tự động 100% không cần can thiệp tay.
9. **Ước lượng thời gian**: 4 tuần.

---

## Phase 10: Production Readiness, Observability & Launch Scale — `[P0 / P3]`

1. **Mục tiêu**: Bảo đảm độ tin cậy vận hành (SLA, sao lưu, bảo mật, chịu tải) khi mở rộng lên hàng nghìn học viên đồng thời.
2. **Phạm vi**:
   - **P0 trước khi mở công khai**: Gỡ `DEFAULT_PREVIEW_TEACHER_ALLOWLIST` khỏi production; bật `ENFORCE_APP_CHECK=true` với reCAPTCHA Enterprise Site Key; bật Firestore TTL Policy trên `expiresAt` (`rateLimits`, `aiUsage`); kích hoạt Cloud Billing Budget Alert + Secret Manager.
   - **P2/P3 khi mở rộng quy mô**: Chuyển `api_general` rate limit & cache đọc sang Redis (Upstash/Memorystore) khi chạy nhiều instance; tự động sao lưu Firestore hàng ngày (PITR + GCS export); tích hợp Sentry/Cloud Trace đo độ trễ p95 từng endpoint; chạy load test (k6) mô phỏng 500 học sinh nộp bài đồng thời; hoàn thiện quy trình xóa dữ liệu cá nhân theo yêu cầu.
3. **File / Module liên quan**: `Dockerfile`, `cloudbuild.yaml`, `.github/workflows/ci.yml`, `scripts/deploy-cloudrun.sh`, `scripts/setup-gcp-budget-alert.sh`, `server.ts`.
4. **Phụ thuộc**: Hoàn thành các phase mục tiêu trước khi go-live.
5. **Mức ưu tiên**: **P0** cho nhóm checklist bảo mật go-live; **P3** cho tối ưu chịu tải quy mô lớn.
6. **Rủi ro**: Hết quota Firestore/AI hoặc nghẽn kết nối vào giờ cao điểm kiểm tra lớp học.
7. **Cách kiểm thử**: Load test k6, chaos test ngắt kết nối AI provider & Firestore (xác minh fail-closed `503` sạch sẽ), diễn tập khôi phục bản sao lưu Firestore.
8. **Tiêu chí hoàn thành**: p95 API `< 400ms` (không tính LLM), tỷ lệ lỗi 5xx `< 0,1%`, 0 lỗ hổng Critical/High trên `bun audit`, đầy đủ cảnh báo tự động qua email/Slack.
9. **Ước lượng thời gian**: 1–2 tuần chuẩn bị go-live + duy trì liên tục.
