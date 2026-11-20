# KIỂM TOÁN GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG — DON DON HSK (UI/UX AUDIT)

Tài liệu đánh giá thực trạng UI/UX dựa trên `src/index.css` (2.741 dòng), `docs/DESIGN.md`, `src/components/layout/AppShell.tsx`, `src/components/HomeDashboard.tsx` và các màn hình cốt lõi.

---

## 1. Điểm mạnh giao diện hiện tại

1. **Bản sắc thương hiệu rõ ràng & ấm áp**: Khác biệt hoàn toàn với các giao diện SaaS xanh/tím công nghiệp. Tông nền giấy ấm (`#FAF7F2`) kết hợp màu cam trống (`#B93C0B` / `#C2410C`), phông chữ Hán `Noto Serif SC` (`font-hanzi`) đi cùng `Be Vietnam Pro` cho tiếng Việt rất dễ đọc và giàu cảm giác sách vở sư phạm.
2. **Kiến trúc Token Theme nhất quán ở tầng nền tảng**: 5 bảng màu (`halora-sage`, `warm-crimson`, `minimal-ink`, `classic-amber`, `moon-night`) định nghĩa bằng CSS custom properties và chống nháy sáng/tối trước khi render bằng `public/theme-init.js` (có unit test `theme.test.ts` kiểm chứng).
3. **Trải nghiệm bàn phím & tốc độ thao tác xuất sắc**: Phím tắt `/` mở ô tìm chung, `Ctrl+K` mở Trợ giảng 咚咚, `Space` / `1-4` chấm thẻ Flashcard, `ArrowRight` / `M` chuyển bài và đánh dấu đã thuộc trên `/hoc`, `Escape` đóng popover.
4. **Cải tiến Mobile đã đi đúng hướng**: Đã chủ động ẩn nút nổi FAB góc dưới của Trợ giảng 咚咚 (`hideFloatingTrigger`) chuyển lên thanh Header (`navbar-open-binbin-btn`), transcript Video chuyển thành bottom-sheet kéo lên trên điện thoại, và thanh tab đáy 5 mục đổi theo vai trò.

---

## 2. Các vấn đề UI/UX thực tế phát hiện trong mã nguồn

| Mức độ | Khu vực | Hiện trạng phát hiện | Tác động đến người dùng |
| :---: | :--- | :--- | :--- |
| **Cao** | **Mật độ thông tin & Số lượng điều khiển** | `YouTubeOpenQuizHub.tsx` (3.048 dòng), `ShadowingStudio.tsx` (2.444 dòng), `SlideDeckStudio.tsx` (3.016 dòng) nhồi quá nhiều thanh công cụ, nút gạt phụ đề, bộ lọc chủ đề, chế độ học trên cùng 1 màn hình. | Học viên mới (đặc biệt HSK 1–2 và người dùng mobile) dễ bị choáng ngợp (cognitive overload), không biết hành động ưu tiên tiếp theo. |
| **Cao** | **Phân mảnh điều hướng Luyện tập** | Người học có 3 điểm vào chồng chéo cho việc luyện tập: `/flashcard`, `/luyen-tap` (`HskPracticeHub`), `/luyen-tap/:tab` (`PracticeStudio`), và `/bai-tap` (`StudentAssignmentArena`). | Dễ nhầm lẫn giữa "Luyện đề HSK", "Luyện thi HSKK", "Ghép câu" và "Bài tập giáo viên giao". |
| **Trung bình** | **Không đồng nhất hệ thống Component UI** | Trong `src/components/ui/` có `Button`, `IconButton`, `GlassIcon`, `WordQuickActions`, `WordLearningActionBar`, nhưng nhiều màn hình lớn (`YouTubeOpenQuizHub`, `ClassroomManager`, `StudentAssignmentArena`) vẫn tự viết `<button className="...">` dài với bán kính bo góc (`rounded-xl`, `rounded-2xl`, `rounded-3xl`) và chiều cao (`h-8`, `min-h-9`, `min-h-11`) khác nhau. | Giao diện thiếu độ "đồng bộ công nghiệp" giữa các trang cũ và mới; khó đảm bảo vùng chạm ≥ 44px nhất quán trên mobile. |
| **Trung bình** | **Trộn màu Tailwind cứng với Semantic Token** | Dù `docs/DESIGN.md` quy định không dùng màu cứng, nhiều component mới (`WordQuickActions.tsx`, `YouTubeOpenQuizHub.tsx`) vẫn dùng trực tiếp `bg-emerald-500/15 text-emerald-700 dark:text-emerald-300`, `border-rose-500`, `bg-black/45` thay vì token `success`, `danger`, `backdrop`. | Khi đổi sang 3 theme phụ (`classic-amber`, `warm-crimson`, `minimal-ink`), độ tương phản màu trạng thái có thể lệch khỏi bảng màu chuẩn. |
| **Trung bình** | **Phình to CSS toàn cục (`src/index.css` — 2.741 dòng)** | Toàn bộ token theme, liquid-glass, keyframes, style print A4 và lớp legacy tập trung vào 1 file CSS (`205,83 kB` raw / `33,58 kB` gzip sau build). | Khó kiểm soát độ ưu tiên CSS (specificity), tăng thời gian parse CSS ban đầu. |
| **Trung bình** | **Chưa có Onboarding & Luồng trống dẫn dắt cho người mới** | Vào `/` lần đầu hiện ngay Dashboard đầy thẻ (Daily Quests, Heatmap 6 cấp, Bài học mẫu) mà chưa hỏi trình độ HSK hiện tại hoặc mục tiêu học. | Người dùng mới mất 1–2 phút định hướng; tỷ lệ hoàn thành phiên học đầu tiên thấp hơn thiết kế có hướng dẫn 3 bước. |
| **Thấp** | **Trợ năng (Accessibility — A11y)** | Nhiều modal tự xây dựng (`AuthModal`, `StrokeWritingModal`, `WorksheetPreviewModal`, transcript bottom-sheet) thiếu `focus-trap` chuẩn và chưa trả focus về nút kích hoạt sau khi đóng. | Người dùng bàn phím và screen reader có thể Tab lọt ra sau lớp nền mờ. |

---

## 3. Đề xuất Hệ thống Thiết kế Thống nhất (Unified Design System Proposal)

> *(Chỉ đề xuất làm chuẩn cho Giai đoạn 2 của Lộ trình — chưa áp dụng sửa UI trong vòng kiểm toán này).*

### 3.1. Kiến trúc Token 3 tầng (Core → Semantic → Component)
1. **Tầng 1 — Core Palette**: Chỉ khai báo trong `src/styles/tokens.css`, không gọi trực tiếp trong JSX.
2. **Tầng 2 — Semantic Tokens (bắt buộc 100% component sử dụng)**:
   - Bề mặt: `canvas`, `surface`, `surface-elevated`, `surface-subtle`, `overlay-scrim`.
   - Chữ: `ink`, `ink-secondary`, `ink-muted`, `on-primary`, `on-danger`.
   - Trạng thái (thay thế toàn bộ `emerald-*`, `rose-*`, `amber-*` rời rạc): `success` / `success-soft`, `warning` / `warning-soft`, `danger` / `danger-soft`, `info` / `info-soft`.
   - Thanh điệu tiếng Trung (chuyên biệt cho EdTech tiếng Trung, bảo đảm độ tương phản WCAG AA trên cả 5 theme): `tone-1`, `tone-2`, `tone-3`, `tone-4`, `tone-neutral`.
3. **Tầng 3 — Quy ước Hình học & Nhịp điệu (Spacing / Radius / Touch Target)**:
   - Chuẩn hóa **3 mức bo góc duy nhất**: `radius-sm` (`8px` — badge/chip), `radius-md` (`12px` — button/input), `radius-lg` (`20px` — card/modal).
   - **Touch target tối thiểu `44px` (`min-h-11`)** cho mọi nút tương tác chính trên mobile và tablet.
   - **Tỉ lệ chữ sư phạm**: Chữ Hán tiêu điểm (`font-hanzi`) luôn ≥ `1.5×` kích thước chữ tiếng Việt đi kèm, có khoảng cách dòng (`line-height`) đủ thoáng để Pinyin không dính vào nét trên của chữ Hán.

### 3.2. Bộ Primitive Components chuẩn (`src/components/ui/`)
Mở rộng thư viện UI nội bộ (không cần đổi sang thư viện nặng bên ngoài) gồm đúng **10 primitive dùng chung toàn dự án**:
`Button`, `Input / Textarea`, `Select`, `Badge`, `Card`, `Tabs`, `Modal / Sheet (có focus-trap & Esc)`, `Popover`, `EmptyState`, `Skeleton`.

### 3.3. Kiến trúc Thông tin (IA) tinh gọn cho Học viên
Gom thanh điều hướng chính xuống **5 trụ cột học tập rõ nghĩa** (Desktop Sidebar & Mobile Tab Bar khớp 1-1):
1. **Tổng quan (`/`)**: Chuỗi ngày học, 3 Nhiệm vụ hôm nay, 1 nút CTA "Học tiếp ngay", Bản đồ HSK 1–6.
2. **Học bài (`/hoc` + tab Viết chữ)**: Bài học giáo viên / lộ trình HSK + Luyện viết 米字格 + In phiếu A4.
3. **Ôn tập (`/flashcard`)**: Flashcard SRS + Sổ tay từ khó (đồng nhất 1 nơi duy nhất).
4. **Luyện 4 kỹ năng (`/luyen-tap`)**: Hợp nhất Kệ đề HSK 1–6, Shadowing/Video Hub, HSKK 60s và Bài tập giáo viên giao (tab riêng có huy hiệu số bài chưa nộp).
5. **Từ điển (`/tu-dien`)**: Kho >120k từ, tra ngược Việt→Trung, Bộ thủ, Ngữ pháp, Phân tích đoạn văn.
