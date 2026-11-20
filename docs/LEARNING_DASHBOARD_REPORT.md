# Báo cáo Bảng điều khiển Học tập Thông minh (Prompt 04)

## 1. Mục tiêu thiết kế: Mô hình 5 câu hỏi

`IntelligentLearningPanel` (`src/components/home/IntelligentLearningPanel.tsx`) được tích hợp trực tiếp vào `HomeDashboard` (`/`) nhằm trả lời tức thì 5 câu hỏi cốt lõi của người học HSK mà không gây rối mắt:

1. **Tôi đang ở trình độ nào?** — Hiển thị mục tiêu HSK 1–6 kèm lộ trình 6 cấp ánh xạ sang khung HSK 3.0 (`buildHskLearningPath`).
2. **Hôm nay tôi nên học gì?** — Kế hoạch học ngắn theo quỹ thời gian người dùng chọn (10–60 phút), ưu tiên bài tập lớp, từ đến hạn SRS và kỹ năng cần củng cố (`buildDailyLearningPlan`).
3. **Tôi đã tiến bộ bao nhiêu?** — Thống kê thực từ dữ liệu SRS, số từ đã thuộc, số ngày hoạt động 7 ngày gần nhất, độ chính xác bài kiểm tra đã khử trùng lặp ID (`computeLearningStatistics`).
4. **Tôi đang yếu ở điểm nào?** — Phân tích điểm yếu thuần xác định từ sổ lỗi SRS (`inMistakeBook`, `lapses >= 2`, `easeFactor < 2.1`) và kỹ năng đạt `< 75%` (`analyzeWeaknesses`).
5. **Bước tiếp theo tôi nên làm gì?** — Danh sách đề xuất hành động có thứ tự ưu tiên rõ ràng, bấm mở thẳng màn hình học tương ứng (`generateDeterministicRecommendations`).

---

## 2. Động cơ phân tích thuần xác định (`src/utils/learningRecommendationEngine.ts`)

- **Hoàn toàn độc lập với AI**: Không tốn quota AI, chạy ngay khi mất mạng (offline-first) và cho kết quả hoàn toàn dự đoán được.
- **Không số liệu giả mạo**:
  - Khi người học mới chưa có dữ liệu (`hasRealActivity === false`), số phút học là `0`, độ chính xác bài kiểm tra là `null` (hiển thị `"Chưa có bài kiểm tra"`), và mục điểm yếu hiển thị trạng thái trống trung thực thay vì bịa cảnh báo.
  - Khử trùng lặp bài làm kiểm tra theo `attempt.id` trước khi tính điểm trung bình để tránh đếm kép khi đồng bộ lại.
- **Cá nhân hóa linh hoạt**:
  - Người dùng chỉnh mục tiêu HSK (1–6), quỹ thời gian (10/20/30/45/60 phút) và kỹ năng ưu tiên tại `/ho-so` hoặc `/cai-dat` — kế hoạch trên `/` tự động thích ứng, không ép học đủ 6 kỹ năng mỗi ngày khi quỹ thời gian chỉ có 10 phút.

---

## 3. Kiểm thử đơn vị & Trình duyệt

- **Unit tests** (`src/utils/learningRecommendationEngine.test.ts` — **PASS 100%** trong bộ 322 tests):
  - Trả về thống kê `0` và trạng thái điểm yếu trống trung thực khi chưa có hoạt động.
  - Khử trùng lặp bài kiểm tra theo ID, tính đúng `averageQuizAccuracyPct`, `wordsMastered`, `dueReviewWords`, từ yếu và kỹ năng yếu `< 75%`.
  - Tạo kế hoạch gọn (`<= 2` mục) với quỹ 10 phút và tự đẩy bài tập lớp lên ưu tiên số 1 khi có bài tập chưa nộp.
  - Ánh xạ chính xác 6 cấp HSK 1–6 kèm nhãn `HSK 3.0`.
- **Browser E2E & Visual Verification**:
  - `npm run test:e2e`: Flow 3 xác nhận giữ nguyên toàn bộ thẻ hiện hữu (`home-daily-quests-card`, `hsk-mastery-heatmap`).
  - `playwright-cli` (`r2-intel-panel-desktop.png`): Xác nhận `data-testid="intelligent-learning-panel"` hiển thị sạch, căn lề chuẩn, 0 tràn ngang, 0 lỗi console.
