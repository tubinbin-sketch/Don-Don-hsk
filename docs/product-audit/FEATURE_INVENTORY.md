# KIỂM KÊ & PHÂN LOẠI TOÀN BỘ TÍNH NĂNG — DON DON HSK (FEATURE INVENTORY)

Tài liệu này kiểm kê toàn bộ **16 phân hệ thực tế** trong mã nguồn `Don Don HSK` và phân loại chặt chẽ vào **7 nhóm tiêu chuẩn sản phẩm** để làm cơ sở ra quyết định giữ lại, tái cấu trúc hoặc đóng gói thương mại.

---

## 1. Bảng phân loại tổng hợp 16 phân hệ

| STT | Phân hệ | Mã nguồn chính | Phân loại chuẩn (1/7) | Mức độ hoàn thiện | Bằng chứng xác minh |
| :---: | :--- | :--- | :--- | :---: | :--- |
| 1 | **Đăng nhập & Tham gia lớp** | `AuthModal.tsx`, `classroomRoutes.ts`, `firebase.ts` | **1. Cốt lõi phải giữ và chuẩn hóa** | 85% | E2E Flow 1 + `serverSecurity.test.ts` (1–7) |
| 2 | **Học từ vựng HSK (Slide bài học)** | `SlideDeckStudio.tsx`, `LessonWordHero.tsx`, `WordInsightTabs.tsx`, `chineseData.ts` | **1. Cốt lõi phải giữ và chuẩn hóa** | 90% | E2E Flow 3 (`/hoc`) + `hskStudyHelpers.test.ts` |
| 3 | **Tra từ điển & Hình minh họa** | `DictionaryStudio.tsx`, `WordDetailCard.tsx`, `dictionaryWorker.ts`, `lexiconDb.ts`, `public/dict/v2/` | **1. Cốt lõi phải giữ và chuẩn hóa** | 92% | E2E `/tu-dien` + `dictionarySearch.test.ts` + `wordImages.test.ts` |
| 4 | **Flashcard SRS & Sổ tay từ khó** | `FlashcardStudio.tsx`, `hskStudyHelpers.ts`, `firebase.ts` | **1. Cốt lõi phải giữ và chuẩn hóa** | 90% | E2E Flow 2 (`/flashcard`) + Subtest 18e |
| 5 | **Luyện viết chữ Hán (米字格 & In A4)** | `WritingStudioPage.tsx`, `StrokeWritingStudio.tsx`, `StrokeWritingModal.tsx`, `WorksheetPreviewModal.tsx` | **1. Cốt lõi phải giữ và chuẩn hóa** | 90% | E2E `/viet-chu` + In phiếu A4 + `hanzi-writer-data` |
| 6 | **Bài tập được giao & Chấm điểm Server/AI** | `StudentAssignmentArena.tsx`, `classroomRoutes.ts`, `assignmentGrading.ts`, `hanziAndAiRoutes.ts` | **1. Cốt lõi phải giữ và chuẩn hóa** | 92% | E2E Flow 3 + `assignmentGrading.test.ts` + `serverSecurity.test.ts` |
| 7 | **Quản lý lớp học & Bảng xếp hạng** | `ClassroomManager.tsx`, `StudentLeaderboard.tsx`, `classroomRoutes.ts` | **1. Cốt lõi phải giữ và chuẩn hóa** | 88% | `serverSecurity.test.ts` + `firestore.rules.test.ts` |
| 8 | **Luyện thi HSK 1–6 & Đề cá nhân AI** | `HskPracticeHub.tsx`, `hskExamRoutes.ts`, `PracticeStudio.tsx` | **2. Quan trọng nhưng cần hoàn thiện sâu hơn** | 78% | `hskExamRoutes` + E2E `/luyen-tap` |
| 9 | **Ngữ pháp & Bài đọc phân cấp (Todaii / Thơ Đường)** | `GrammarLibraryPanel.tsx`, `ParagraphAnalyzerPanel.tsx`, `ShadowingStudio.tsx` | **2. Quan trọng nhưng cần hoàn thiện sâu hơn** | 80% | E2E Thơ Đường + `shadowingAdvanced.test.ts` |
| 10 | **Shadowing & Chấm âm tiết / Biến điệu** | `ShadowingStudio.tsx`, `pronunciationScoring.ts`, `shadowing.ts` | **2. Quan trọng nhưng cần hoàn thiện sâu hơn** | 82% | E2E Shadowing + `shadowingAdvanced.test.ts` |
| 11 | **HSKK Speaking & Phản xạ 60s** | `PracticeStudio.tsx` (`/luyen-tap/luyen-thi-hskk`), `hskkEvaluator` | **2. Quan trọng nhưng cần hoàn thiện sâu hơn** | 75% | E2E HSKK 60s + `fullUpgradeFiveFeatures.test.ts` |
| 12 | **YouTube / Douyin / Xiaohongshu OpenQuiz Hub** | `YouTubeOpenQuizHub.tsx`, `don_don_hsk_youtube_openquiz_engine.ts`, `youtubeRoutes.ts` | **3. Có giá trị khác biệt hóa (Differentiator)** | 82% | E2E Video Hub + Subtests 17 & 18 |
| 13 | **AI Trợ giảng 咚咚 & Hệ thống AI đa tính năng** | `DonDonAssistant.tsx`, `hanziAndAiRoutes.ts`, `geminiClientOptimizer.ts` | **3. Có giá trị khác biệt hóa (Differentiator)** | 84% | E2E `Ctrl+K` + `serverSecurity.test.ts` |
| 14 | **Daily Quests, Daily Streak & HSK Mastery Heatmap** | `HomeDashboard.tsx`, `HskMasteryHeatmap.tsx`, `StudyCalendar.tsx`, `AchievementShelf.tsx` | **3. Có giá trị khác biệt hóa (Differentiator)** | 88% | E2E Trang chủ + `fullUpgradeFiveFeatures.test.ts` |
| 15 | **Studio Soạn bài giảng & Công cụ dạy trực tiếp** | `SlideDeckStudio.tsx` (teacher mode), `LiveTeachingToolkit.tsx`, `ClassroomLuckyWheelModal.tsx` | **4. Nên gộp hoặc đơn giản hóa** | 75% | Cần tách hẳn Teacher Studio khỏi Student Lesson |
| 16 | **Pomodoro chạy nền & Tiện ích phụ trợ** | `PomodoroTimer.tsx`, `MeasureWordDrillModal.tsx`, `selfPracticeTest.ts` | **5. Phụ trợ (giữ gọn) & 6. Trùng lặp/dư thừa một phần** | 70% | `selfPracticeTest.ts` còn dư hàm sau khi bỏ Đề tự luyện ở `/bai-tap` |

---

## 2. Phân tích chi tiết theo 7 nhóm phân loại

### Nhóm 1 — Cốt lõi phải giữ và chuẩn hóa (Core Learning & Classroom Loop)
- **Bao gồm**: Đăng nhập/Tham gia lớp, Học từ vựng HSK, Từ điển v2 (>120k mục + tra ngược Việt→Trung + bộ thủ + câu ví dụ Tatoeba), Flashcard SRS, Luyện viết ô Mễ Tự Cách + In phiếu A4, Bài tập được giao (chấm trắc nghiệm trên server + AI chấm tự luận niêm phong `gradingToken`), Quản lý lớp học.
- **Đánh giá**: Đây là **xương sống tạo giá trị học tập hàng ngày và giữ chân lớp học thật**. Điểm cần chuẩn hóa: tách `SlideDeckStudio.tsx` (3.016 dòng) và `firebase.ts` (2.022 dòng), bổ sung màn hình quản lý tài khoản/đổi mật khẩu/hồ sơ thống nhất, và hoàn thiện duyệt bài tự luận hàng loạt cho giáo viên.

### Nhóm 2 — Quan trọng nhưng cần hoàn thiện sâu hơn (Exam Prep & 4-Skills Depth)
- **Bao gồm**: Kệ sách luyện thi HSK 1–6 & đọc đề cá nhân (`HskPracticeHub`), Thư viện Ngữ pháp & Bài đọc phân cấp, Shadowing chấm âm tiết/biến điệu, Luyện thi HSKK 60s.
- **Lỗ hổng thực tế**:
  - `HskPracticeHub` và `PracticeStudio` đang chia đôi route `/luyen-tap/*` khiến người dùng khó phân biệt giữa "Luyện đề HSK" và "Công cụ ghép câu/HSKK".
  - Chấm phát âm Shadowing & HSKK hiện dựa vào Web Speech API của trình duyệt (chất lượng khác nhau giữa Chrome/Safari/iOS, thiếu ghi âm đối chiếu độ chính xác thanh điệu thực sự ở tầng server/audio).
  - Bài đọc phân cấp hiện còn ít bài mẫu cố định, chưa có CMS quản lý ngân hàng bài đọc & đề thi chuẩn hóa theo từng cấp HSK 1–6.

### Nhóm 3 — Có giá trị khác biệt hóa (Product Differentiators)
- **Bao gồm**:
  1. **YouTube / Douyin / Xiaohongshu OpenQuiz Hub** (phụ đề song ngữ nổi kiểu Trancy, Cloze fill-in-the-blank, tra từ 1 chạm, lọc SponsorBlock, Pinyin theo ngữ cảnh `pinyin-pro`).
  2. **Trợ giảng AI 咚咚** (tích hợp ngữ cảnh bài học, lọc Prompt Injection 3 ngôn ngữ, cache 3 tầng).
  3. **Bản đồ nhiệt thành thạo HSK 1–6 (`HskMasteryHeatmap`) + Daily Streak/Quests**.
- **Nhận định thương mại**: Đây là **3 tính năng giúp Don Don HSK khác biệt hẳn so với các app flashcard thuần túy** và là động lực chuyển đổi trả phí (Pro/Plus) tốt nhất trong tương lai.

### Nhóm 4 — Nên gộp hoặc đơn giản hóa (Consolidate / Simplify)
1. **`SlideDeckStudio.tsx` (3.016 dòng)**: Hiện gộp cả luồng Học từ của học viên (`/hoc`) lẫn Studio Soạn bài của giáo viên (`/giao-vien/soan-bai`). Nên tách rõ thành `StudentLessonPlayer` và `TeacherLessonStudio`.
2. **`HskPracticeHub.tsx` + `PracticeStudio.tsx`**: Đang dùng chung nhánh URL `/luyen-tap/*` nhưng 2 giao diện và 2 bộ state khác nhau. Nên hợp nhất thành một trung tâm Luyện tập thống nhất theo 4 kỹ năng (Nghe – Nói HSKK – Đọc – Viết & Đề thi).
3. **`LiveTeachingToolkit.tsx` (1.749 dòng) + `ClassroomLuckyWheelModal.tsx`**: Nên đóng gói thành một workspace "Trình chiếu lớp học (Classroom Live Mode)" gọn nhẹ, tải lười hoàn toàn chỉ khi giáo viên bấm mở.

### Nhóm 5 — Phụ trợ giữ gọn (Supporting Utilities)
- **Pomodoro chạy nền (`PomodoroTimer.tsx`)**: Thiết kế tốt (lưu timestamp để chạy nền không trôi giờ), nên giữ gọn trên thanh Header.
- **Luyện lượng từ (`MeasureWordDrillModal.tsx`)**: Có ích cho người học HSK 1–3, nên gắn chặt vào tab Ngữ pháp/Bài học thay vì ẩn sâu khó tìm.

### Nhóm 6 — Trùng lặp / Dư thừa / Cần dọn dẹp (Redundant / Partially Orphaned)
1. **`src/utils/selfPracticeTest.ts`**: Sau khi loại bỏ chế độ "Đề tự luyện" khỏi `StudentAssignmentArena.tsx`, phần lớn hàm tạo đề tự luyện ở tệp này trở nên dư thừa (chỉ còn giữ `isSelfPracticePackage` và hằng số thời gian). Cần rà soát và loại bỏ mã chết.
2. **Trùng lặp kho `hskDictionary.json` giữa main bundle và Web Worker**: Cả `hsk-dictionary-*.js` (`1,21 MB`) lẫn `dictionaryWorker-*.js` (`1,21 MB`) đang đều nhúng bản copy của dữ liệu từ điển HSK. Cần chuyển Worker sang đọc chung dữ liệu shard từ `/dict/v2/` hoặc IndexedDB (`lexiconDb.ts`) để giảm 50% dung lượng tải từ điển.
3. **2 kho dữ liệu video mẫu / từ vựng rải rác**: `CURATED_OPENQUIZ_LESSONS` nằm ngay trong engine logic `don_don_hsk_youtube_openquiz_engine.ts` (~900 dòng) thay vì tách thành file dữ liệu JSON/TS nạp lười.

### Nhóm 7 — Thiếu hụt cốt lõi cho giai đoạn tăng trưởng & SaaS (Missing Capabilities)
1. **Trang giới thiệu công khai (Marketing Landing Page & Pricing)**: Hiện truy cập `/` vào thẳng `HomeDashboard` dành cho học viên tự học — tốt cho retention, nhưng chưa có phễu chuyển đổi (conversion funnel) cho khách mới, giáo viên và trung tâm ngoại ngữ.
2. **Onboarding theo mục tiêu & Đánh giá đầu vào (Placement Test)**: Học viên mới vào thẳng bộ từ mẫu mà chưa có bước chọn mục tiêu HSK (1–6), số phút/ngày hay bài test xếp lớp 3 phút.
3. **Cổng Quản trị (Super Admin) & Trung tâm (Learning Center / Multi-Tenant)**: Chưa có màn hình quản trị tổ chức, cấp quyền giáo viên qua UI (hiện phải sửa biến môi trường `TEACHER_EMAIL_ALLOWLIST`), quản lý hạn mức AI theo gói, thanh toán/hóa đơn và phân tích cohort học viên.
