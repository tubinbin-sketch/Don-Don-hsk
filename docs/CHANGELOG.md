# NHẬT KÝ THAY ĐỔI HỆ THỐNG (CHANGELOG)

## Hoàn thiện khu giáo viên, E2E và chế độ tối (2026-12-02)

### Đã làm
- Tab **Giao bài tập** (`write`, 布置作业) và **Báo cáo** (`class`, 学习报告) trong Quản lý lớp dùng `RoomHeader`.
- `/bai-tap`: nhãn "Giáo viên giao / Ngày giao / Quy mô" không còn vỡ từng chữ trong cột hẹp (`whitespace-nowrap`).
- `scripts/e2e-browser-flows.mjs`: tìm Playwright ở `node_modules`, `PLAYWRIGHT_PATH`, thư mục toàn cục của Bun/Node thay vì một đường dẫn cứng.
- E2E mới: `/hoc` có tiêu đề màu `read`; Soạn bài, Giao bài, Chấm bài, Báo cáo có tiêu đề đúng màu kỹ năng.
- Chụp chế độ tối (chủ đề `classic`) 5 trang: tiêu đề, chữ Hán, ô biểu tượng đọc rõ.

### Kết quả kiểm tra
- tsc sạch, unit 393/393, vite build OK, E2E 4/4 PASS cục bộ và trên CI.
- Ảnh: `docs/screenshots/ui-2026-12-02/` (WebP 1x; đuôi `-dark` cho chế độ tối).

## RoomHeader khu giáo viên, màu kỹ năng Bài học, lưới hai cột Bài tập (2026-12-01)

### Đã làm
- **Khu giáo viên** dùng `RoomHeader` + `data-skill` như trang học viên:
  - `/giao-vien/soan-bai` (`SlideDeckStudio`, vai giáo viên): "Soạn bài giảng 备课", màu `write`.
  - Kho đề thi (`/luyen-tap/tai-de-hsk`, `PersonalExamsPage`): "Tải đề HSK lên 题库", màu `exam` (đề cá nhân: "我的试卷").
  - Tab Chấm bài AI (`ClassroomManager`): "Chấm bài AI 批改作业", màu `write`, nhãn số bài chờ chấm. `useReveal` giờ chạy lại khi đổi tab (trước đây phần tử `.reveal` của tab mới không bao giờ hiện).
- **/hoc trước đó chưa có màu kỹ năng** — đã thêm `RoomHeader` "Bài học hôm nay 课文", màu `read` (ẩn trong phiên Flashcard trên điện thoại như thanh tìm từ).
- **Lưới hai cột**: `/hoc`, `/flashcard`, `/tu-dien`, `/shadowing` vốn đã có lưới hai (ba) cột từ 1024px nên giữ nguyên. Chỉ `/bai-tap` còn một cột: từ 1280px cột trái là thông tin bài + câu hỏi, cột phải (22rem, dính khi cuộn) là trạng thái nộp + tiến trình. Dưới 1280px xếp chồng như cũ.

### Kết quả kiểm tra
- `tsc --noEmit` sạch, unit test 393/393, `vite build` OK, E2E 4/4 PASS (Chromium cục bộ).
- Ảnh chụp 1280px và 390px: `docs/screenshots/ui-2026-12-01/`.

## Dừng animation trang trí khi khuất màn hình (2026-12-01)

### Đã làm
- Xử lý mục dang dở của đợt "Kính lỏng": animation vô hạn (sao, cánh hoa, mây, tre, lửa, gấu trúc, shimmer…) trước đây vẫn chạy khi đã cuộn khỏi màn hình.
- `src/utils/pauseOffscreenAnimations.ts`: một `IntersectionObserver` (lề 200px) gắn `data-anim-off` cho 26 lớp trang trí khi khuất; `MutationObserver` tự bắt phần tử React gắn/tháo sau này. Gọi một lần trong `src/main.tsx`, không sửa component nào.
- `src/index.css`: `[data-anim-off]` và con cháu → `animation-play-state: paused`.
- Không đụng animation chức năng (sóng âm khi ghi, chấm đang gõ, skeleton tải) và nền `body::before` (luôn nằm trong khung nhìn).

### Kết quả kiểm tra thật
- Chromium headless: phần tử đầu trang `running` → cuộn xuống `paused`; phần tử gắn động cuối trang `paused` → khi cuộn tới `running`.

### Còn dang dở
- Vẫn chưa chạy được `npm run lint`/`build`/unit test tại chỗ (container không có `node_modules`).
- Lưới nội dung các trang `/hoc`, `/flashcard`, `/tu-dien`, `/bai-tap`, `/shadowing`, khu giáo viên vẫn là lưới cũ.

## Kính lỏng: nền động, vật liệu kính, chrome nổi và lưới hai cột (2026-11-16)

### Vì sao phải có lớp nền trước
Kính chỉ "ra kính" khi có thứ gì đó phía sau để khúc xạ. `--token-canvas` trước đây là một màu phẳng (`#F6F6FB`), nên mọi bề mặt kính sẽ chỉ hiện ra như hình chữ nhật ám màu — đúng lý do đợt trước gỡ kính đi là hợp lý. Vì vậy lớp nền chuyển động là điều kiện bắt buộc, không phải trang trí.

### Đã làm
- **Lớp nền gradient chuyển động chậm**: sáu quầng màu trải khắp khung nhìn, đặt trong `body::before`/`::after` nên không phải thêm thẻ nào vào React. Chỉ chuyển động `transform` (hợp thành trên GPU), không bao giờ chuyển động `filter` hay `background`. Ba bộ màu cho ba chủ đề.
- **Nền gốc riêng `--lg-canvas`** tối hơn `--token-canvas` một bậc, để tấm kính trắng có chỗ mà nổi lên. Không sửa `--token-canvas` vì tiện ích `bg-canvas` còn đang dùng làm nền ô trong hộp thoại.
- **Vật liệu kính** `.lg-pane` (chrome) và `.lg-card`, với biến `--lg-tint-*`, `--lg-blur-*`, `--lg-saturate`, `--lg-specular`, `--lg-edge` theo từng chủ đề.
- **Phủ kính toàn bộ bề mặt bằng một quy tắc CSS tập trung** thay vì sửa 649 lời gọi `bg-surface`. Bề mặt lồng nhau tự động bỏ lớp kính thứ hai (kính không khúc xạ được kính). `.lg-solid` là lối thoát cho chỗ bắt buộc phải đục.
- **Vạch sáng 1px trên mép** gắn thẳng vào biến `--ds-shadow-*` dùng chung, nhờ vậy mọi thẻ đang dùng `shadow-(--ds-shadow-card)` đều có mép kính mà không phải sửa một lời gọi nào.
- **Chrome nổi tách rời**: thanh bên desktop thành ray nổi cách mép 12px bo 28px; thanh dưới mobile thành đảo bo tròn cách mép 10px; thanh trên thành thanh kính nổi. Nội dung cuộn bên dưới. `--bottom-nav-height` 56px → 66px để nút cuối trang không chui xuống dưới thanh.
- **Trang Tổng quan chia hai cột** từ 1280px trở lên: cột trái là việc cần làm (bài đang dở, nhiệm vụ ngày, bài tập, bản đồ HSK), cột phải là tiến độ (thẻ tiến độ, lịch học, thành tích). Dưới 1280px vẫn xếp chồng một cột như cũ. Chiều cao trang ở 1600px: **3187px → 2526px**.

### Hiệu năng — một quyết định có đo đạc
Ban đầu quy tắc phủ kính cấp `backdrop-filter` thật cho cả thẻ nội dung, kéo số lớp hợp thành trong một khung nhìn lên **13**. Đo đối chiếu ảnh: bật blur cho thẻ nội dung chỉ đổi **0,61% điểm ảnh**, lệch trung bình **0,16/255** — vì phía sau thẻ vốn đã là gradient mượt, làm mờ một thứ đã mượt gần như không đổi gì. Nên bỏ blur ở thẻ nội dung, chỉ giữ blur thật cho chrome và hộp thoại: **13 → 5 lớp**, và cả 5 đều nằm trên nội dung thật.

### Trợ năng
- `prefers-reduced-transparency: reduce` → nền đặc, quầng màu tắt, **0 lớp làm mờ** (quét sạch cả các tiện ích `backdrop-blur-*` có sẵn từ trước).
- `prefers-reduced-motion: reduce` → **0 animation vô hạn** (từ 34).
- `@supports not (backdrop-filter)` → nền đặc.
- Chế độ in: tắt quầng màu và kính.

### File đã đổi
`src/index.css`, `src/App.tsx`, `src/components/layout/AppShell.tsx`, `src/components/HomeDashboard.tsx`.

### Kết quả kiểm tra thật
- Unit test **150/159 đạt** — và **đúng 150/159 trên cây gốc trước khi sửa**, cùng 9 tên test. Cả 9 gãy vì `ERR_MODULE_NOT_FOUND` / `ERR_UNSUPPORTED_DIR_IMPORT` trong container (test import đường dẫn `.ts` không đuôi, Vite giải được còn `node --test` trần thì không). Không thêm ca hỏng nào.
- Typecheck: **347 lỗi trước, 347 lỗi sau** trên cấu hình nới lỏng — không thêm lỗi kiểu nào.
- E2E trình duyệt: **14/14 luồng thao tác đạt**. Bước 4/4 (`/api/client-errors`) trả 501 vì máy chủ xem trước là server tĩnh, không có API.
- Tràn ngang: **0 lỗi** trên 7 tuyến × 8 cỡ (320→1600) × 3 chủ đề.
- Tương phản chữ đo trên điểm ảnh thật qua kính: **5,89 – 17,71:1**, mọi mục đều vượt AA ở cả ba chủ đề.
- Chrome không che nội dung: thanh ray cách cột chính 8px, thanh dưới cách đáy 10px, phần tử cuối trang nằm trên thanh.

### Còn dang dở
- **Chưa chạy được `npm run lint` và `npm run build` tại chỗ**: `npm run lint` là `tsc --noEmit` và gãy ở hai gói type không có trong container (`vite/client`, `vite-plugin-pwa/client`); `vite` cũng không được cài và mạng chặn cài gói. Bản dựng production do Vercel xác nhận trên PR.
- **"Làm lại cả lưới nội dung" mới làm được một phần**: đợt này xong nhịp lưới dùng chung và trang Tổng quan. Các trang còn lại (`/hoc`, `/flashcard`, `/tu-dien`, `/bai-tap`, `/shadowing`, khu giáo viên) vẫn giữ lưới cũ, chỉ đổi vật liệu.
- **32 animation vô hạn có sẵn từ trước đợt này** vẫn chạy kể cả khi cuộn khỏi màn hình (sao nhấp nháy ×7, cánh hoa ×6, tre ×2, mây ×2, lấp lánh ×4, lửa ×2, thanh tiến độ ×4…). Chúng dừng đúng khi bật `prefers-reduced-motion`, nhưng ở chế độ thường thì tốn pin trên điện thoại. Nên xử lý ở đợt sau.
- Chưa đo Lighthouse thật (không chạy được trong container).


## Làm Đôn Đôn sống động: tâm trạng linh vật, micro-interaction, gamification (2026-11-15)

### Đã làm
- **Hệ thống 6 tâm trạng linh vật** (`pandaMood.ts` + `PandaMascot.tsx`): studying · happy · thinking · cheering · winning · resting. Một SVG duy nhất đổi mắt, miệng, tay, đạo cụ — đổi tâm trạng tốn **0 byte** tải thêm. Chọn tâm trạng là hàm thuần từ tiến độ thật; linh vật không giả vờ phấn khích khi người học chưa làm gì.
- **Gắn theo ngữ cảnh**: Tổng quan theo tiến độ ngày, trợ giảng AI suy nghĩ khi đang xử lý, Flashcard phản hồi theo mức nhớ vừa chấm.
- **Bộ micro-interaction CSS thuần**, không thêm thư viện: `.tap-feedback`, `.lift-on-hover`, `.progress-smooth`, `.skeleton-shimmer`, `.celebrate-pop`/`.celebrate-ring`, `.answer-correct`/`.answer-wrong`, `.panda-anim`. Chỉ animate `transform` và `opacity`.
- **9 huy hiệu thành tích** (`achievements.ts`) tính từ số liệu thật: từ đã thuộc, chuỗi ngày, mục tiêu ngày, nhiệm vụ hằng ngày. Không thưởng khống — tài khoản mới là 0/9, huy hiệu chưa đạt vẫn hiện kèm tiến độ. Ăn mừng chỉ chạy một lần cho mỗi huy hiệu.
- **Dải Lộ trình HSK 1–6** đánh dấu cấp đang học.

### Hiệu năng & trợ năng (đo bằng `document.getAnimations()`)
- Chế độ thường: **3** animation chạy vô hạn (2 có từ trước, 1 của linh vật).
- `prefers-reduced-motion: reduce`: **0** animation vô hạn, 0 transition.
- Mỗi linh vật giữ tối đa một animation liên tục; `resting` bỏ nhịp thở vì đã có bong bóng ngủ.

### File đã đổi
`src/components/brand/{pandaMood.ts,PandaMascot.tsx}` + test, `src/utils/achievements.ts` + test, `src/components/home/AchievementShelf.tsx` (mới), `src/components/HomeDashboard.tsx`, `src/components/DonDonAssistant.tsx`, `src/components/flashcard/FlashcardReviewStudio.tsx`, `src/components/PracticeStudio.tsx`, `src/components/ui/tokens.ts`, `src/index.css`.

### Kết quả kiểm tra thật
Unit test **170/178** (8 ca hỏng là lỗi môi trường có sẵn); typecheck **không lỗi kiểu mới**; e2e **14/14 luồng**; **0 lỗi tràn ngang** trên 7 tuyến × 8 cỡ × 3 chủ đề. Kiểm 4 kịch bản tiến độ thật: tâm trạng và số huy hiệu đổi đúng theo dữ liệu.

### Còn dang dở
- Chưa đo thời lượng học nên vẫn không có số "phút học hôm nay".
- Khối "Khóa học HSK" trong mockup chưa làm vì chưa có dữ liệu thật.
- Chưa chạy được `npm run lint / build` tại chỗ (container không cài được gói); bản dựng production do Vercel xác nhận trên PR.

## Nhận diện mới: tím violet + linh vật gấu trúc (2026-11-15)

### Đã làm
- **Bảng màu tím violet** cho cả 3 chủ đề: Sáng (`#6D4DE6`, nay là mặc định), Tối (tím đêm `#8B6CF0` thay đỏ son), Ngọc bích (giữ xanh lục, dựng lại theo ngôn ngữ mới). Thêm 6 cặp màu pastel `--tint-*` cho chip icon, có bản riêng cho nền sẫm.
- **Linh vật gấu trúc vẽ mới bằng SVG** (`PandaMascot`, `WelcomeBannerArt`): băng đô HSK, mắt cười, ôm sách 中文, nền trời–mái đình–hoa đào. ~6KB, không dùng ảnh bitmap.
- **Sidebar** 17rem với khối logo linh vật và viên thuốc tím cho mục đang chọn; **thanh trên** hoà vào nền, ô tìm pill lớn kèm `Ctrl + K`.
- **Tổng quan**: banner chào mừng, 4 thẻ thống kê pastel (số thật từ tiến độ người học), lưới "Công cụ học tập nhanh" 6 ô, và **Lịch học** theo tháng dựng từ `activeDates`.
- Bo góc nâng lên (thẻ 16px, thẻ lớn 20px), bóng dịu hơn; thanh điều hướng dưới nền đặc.

### Sửa lỗi
- **`Button` mất màu nền khi truyền `className`**: `className` nằm trong `...rest` nên phép spread ghi đè chuỗi class biến thể. Đã tách ra và thêm test chặn tái diễn.

### File đã đổi
`src/index.css`, `index.html`, `src/data/chineseData.ts`, `src/App.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/HeaderQuickSearch.tsx`, `src/components/HomeDashboard.tsx`, `src/components/ui/Button.tsx`, `src/components/brand/PandaMascot.tsx` (mới), `src/components/home/StudyCalendar.tsx` (mới) + test, `src/components/ui/tokens.test.ts`.

### Kết quả kiểm tra thật
Unit test **149/157** (8 ca hỏng là lỗi môi trường có sẵn); typecheck **không lỗi kiểu mới**; e2e **14/14 luồng**; **0 lỗi tràn ngang** trên 7 tuyến × 8 cỡ màn hình × 3 chủ đề.

### Còn dang dở
- Khối "Thành tích" và "Khóa học HSK" trong mockup chưa làm vì chưa có dữ liệu thật.
- Mockup có "Đã học hôm nay — 32 phút"; app chưa đo thời lượng học nên thẻ đó dùng số từ đã ôn.
- Khoảng 500 nút ở các trang khác vẫn viết class thủ công (Giai đoạn D).

## Redesign Giai đoạn B: Design System & bỏ kính mờ (2026-11-15)

Giai đoạn A (audit) và B (Design System) của đợt redesign toàn bộ UI/UX. Chi tiết đầy đủ trong `docs/UI_UX_REDESIGN.md`.

### Đã làm
- **Bỏ kính mờ, chuyển sang Soft UI phẳng** trên cả 3 chủ đề. Bề mặt đổi từ `rgba()` trong suốt sang màu đặc (chủ đề Tối: `rgba(38,22,24,.76)` → `#221517`; hai chủ đề sáng → `#FFFFFF`). Định nghĩa lại `.liquid-glass-card`, `.liquid-glass-bar` và 6 khối kính còn lại (米字格, `.glass-pill`, `.glass-popover`, `.glass-icon`, huy hiệu flashcard, nút chấm điểm SRS) thành nền đặc + viền 1px + bóng mềm. Tên class giữ nguyên nên 103 chỗ đang dùng không phải sửa. `backdrop-filter` trong `index.css`: 7 → 0.
- **Bổ sung lớp token còn thiếu**: thang độ cao 4 mức (`--ds-shadow-*`, chủ đề Tối có bộ riêng đậm hơn), thang z-index 7 bậc, thời lượng + đường cong chuyển động, vùng chạm tối thiểu, nhịp spacing, 6 breakpoint. Có `prefers-reduced-motion` rút mọi thời lượng về 1ms.
- **Bộ component dùng chung `src/components/ui/`**: `Button`, `IconButton`, `Input`, `SearchBar`, `Select`, `Card`, `CardHeader`, `Badge`, `ProgressBar`, `Skeleton`, `Tabs`, `TabPanel`, `Toast`, `ToastViewport`, `ErrorState`, `Tooltip`, cùng `tokens.ts` làm nguồn sự thật duy nhất cho mọi biến thể.
- **Trợ năng nhúng sẵn**: cỡ `md`/`lg` luôn ≥ 44px vùng chạm; `focus-visible` thay `focus`; `IconButton` bắt buộc có `label`; `Tabs` điều hướng bàn phím đúng WAI-ARIA (←/→, Home/End, roving tabindex) — thanh tab Luyện tập trước đây hoàn toàn không có; `Badge`/`ProgressBar` không bao giờ chỉ dựa vào màu.
- **Áp dụng thử**: 3 nút CTA + banner nhắc ôn ở Tổng quan, toàn bộ thanh tab Luyện tập.

### File đã đổi
`src/index.css`, `src/components/ui/{tokens.ts,cx.ts,Button.tsx,Input.tsx,Card.tsx,Tabs.tsx,Feedback.tsx,index.ts,tokens.test.ts}` (mới), `src/components/HomeDashboard.tsx`, `src/components/PracticeStudio.tsx`, `docs/UI_UX_REDESIGN.md` (mới).

### Kết quả kiểm tra thật
- Unit test design system: **7/7 pass** (gồm test chặn mã hex thô và class màu Tailwind thô lọt vào token).
- Typecheck: so sánh đầu ra `tsc` trước/sau — **không phát sinh lỗi kiểu mới**.
- E2E trình duyệt: **14/14 luồng pass**; luồng API `/api/client-errors` trả 501 vì máy chủ xem trước không chạy Express thật.
- Không tràn ngang: **0 lỗi** trên 7 tuyến × 8 cỡ màn hình (360/390/430/768/1024/1280/1440/1920) × 3 chủ đề = 168 phép đo.

### Còn dang dở
- Khoảng 500 nút vẫn viết class thủ công — chuyển nốt theo từng trang ở Giai đoạn D.
- Giai đoạn C–F chưa làm: tách `/hoc` và `/shadowing` thành route riêng, redesign từng trang, khu vực giáo viên, trang hồ sơ/cài đặt.
- Tiêu đề heatmap ở Tổng quan còn chữ tiếng Anh viết hoa, trái quy tắc giao diện 100% tiếng Việt.
- Chưa chạy được `npm run lint / build` và Lighthouse: container không cài được gói, GitHub Actions còn đỏ vì thanh toán.

## Chuẩn hóa HSK 1–6, đại tu Video & Shorts, Shadowing Single-Focus (2026-11-14)

### Đã làm
- **Chuẩn hóa toàn hệ thống về HSK 1–6.**
  - Thêm `src/utils/hskLevels.ts`: `ACTIVE_HSK_LEVELS = [1..6]`, `clampToActiveHskLevel`, `dictionaryLevelLabel`, `normalizeStoredLevelLabel`.
  - `hsk3Engine` chỉ còn hai bậc Sơ cấp (1–3) và Trung cấp (4–6); bậc Cao cấp (HSK 7–9) được gỡ khỏi tab, chip lọc, thống kê và bài tập ở mọi trang.
  - **Chuyển đổi dữ liệu cũ, không xóa gì:** nhãn `HSK 7-9 / 7–9 / 7 / 8 / 9` quy về `HSK 6`; bậc `advanced` lưu trong `localStorage` quy về `intermediate`. Người đang kẹt ở HSK 7–9 không còn bị trắng trang hay kẹt bộ lọc.
  - Từ điển vẫn tra được kho mở rộng, chỉ đổi nhãn `HSK 7–9` → **“Mở rộng / Nâng cao”** (chip ngắn: “Mở rộng”).
  - Từ `融会贯通` xếp lại vào HSK 6.
- **Đại tu trình phát Video & Shorts.**
  - Hai chế độ khung hình: **Theatre 16:9** ↔ **Shorts dọc 9:16** (giới hạn `72dvh`).
  - Thanh điều khiển học thuật: `Câu trước` / `Câu sau`, tốc độ 0.5–1.25×, Lặp câu, Lặp đoạn A–B, và cụm lớp phụ đề `[Hán] [Pinyin] [Việt] [Che phụ đề]` + `[Màu thanh]`.
  - Phụ đề ruby: pinyin nằm trên từng cụm chữ Hán (tùy chọn màu thanh điệu), nghĩa tiếng Việt ở dòng dưới; tắt lớp Hán thì hiện ô trống để nghe chép.
  - Mini-popover tra từ hiện ngay dưới câu phụ đề: chạm từ là tạm dừng video, đóng lại thì phát tiếp, trong popover có nút lưu vào Sổ tay & Flashcard SRS.
  - Transcript đồng bộ: cột phải dính (sticky) trên desktop, **bottom-sheet** trên điện thoại, tự cuộn theo câu đang phát, tô sáng câu hiện tại, chạm để tua.
- **Shadowing — bố cục “Single-Focus Studio”.**
  - Thẻ luyện câu cao vừa đúng khoảng trống khung nhìn (hook chung `useSingleViewportHeight`); chỉ vùng nội dung cuộn, cụm `[Nghe mẫu] — [Thu âm lớn] — [Nghe lại & so sánh]` luôn ở đáy thẻ (vùng ngón tay cái). Từ `lg` thẻ dính khi cuộn trang.
  - Chạm chữ đỏ/vàng phát ngay phát âm chuẩn của riêng chữ đó (0.7×).
  - Khu thiết lập gấp gọn trên điện thoại; tốc độ / lặp câu / A–B / giọng đọc chuyển vào `<details>`.
- **Bài học, Luyện viết, Flashcard.**
  - 米字格: `touch-action: none` gắn thẳng lên khung SVG (cả bản inline lẫn modal) nên viết nét không cuộn trang; thêm nút **Hoàn tác 1 nét**.
  - Tab Chiết tự · Ngữ pháp · Từ đi kèm giữ chiều cao bằng panel cao nhất đã xem (ResizeObserver), đổi tab không làm nhảy trang.
  - Flashcard: phiên ôn khóa trong đúng 1 khung nhìn trên điện thoại, không còn thanh cuộn dọc; mặt thẻ co giãn theo `cqh`.
- **Layout mobile & Bottom Navigation.** Biến `--bottom-nav-height` + `--page-bottom-gap` và lớp `.page-bottom-safe` cho khung `<main>`; kiểm chứng bằng script Playwright: không CTA nào (Chấm bài, Câu tiếp theo, Thu âm, Lật thẻ) bị thanh dưới che.
- **Dọn nợ kỹ thuật.**
  - Gỡ hoàn toàn CSS của 5 chủ đề cũ (`warm-amber`, `moon-night`, `bamboo-jade`, `midnight-ios`, `halora-sage`) và 3 preset chết trong `TEACHER_THEME_PRESETS`; `index.html` mặc định `data-theme="classic"` thay cho id cũ.
  - **Sửa lỗi phát hiện khi dọn:** chủ đề **Ngọc bích** trước đây thiếu toàn bộ quy tắc sáng (米字格, glass-pill, popover, màu thanh điệu, mặt flashcard, màu chấm điểm) vì chúng chỉ gắn cho `daylight-pearl` + `halora-sage`.
  - Giảm kính mờ trên thẻ nội dung: `.liquid-glass-card` 24px → 12px và nền đặc hơn, 米字格 14px → 8px, `.glass-pill` 10px → 6px, popover 24px → 12px; giữ nguyên kính 24px của thanh trên và thanh tab.
  - Thay 4 emoji `✓ ✗` ở `PracticeStudio` bằng `CheckCircle2`/`XCircle` và `❄️` ở Tổng quan bằng `Snowflake`.

### File đã đổi
`src/utils/hskLevels.ts` (mới), `src/utils/hskLevels.test.ts` (mới), `src/hooks/useSingleViewportHeight.ts` (mới), `src/utils/hsk3Engine.ts`, `src/utils/storageService.ts`, `src/utils/dictionarySearch.ts`, `src/utils/chineseEngine.ts`, `src/data/chineseData.ts`, `src/data/readingLibrary.ts`, `src/index.css`, `index.html`, `src/App.tsx`, `src/components/HomeDashboard.tsx`, `src/components/ClassroomManager.tsx`, `src/components/PracticeStudio.tsx`, `src/components/FilterDisplayPopover.tsx`, `src/components/SlideDeckStudio.tsx`, `src/components/ShadowingStudio.tsx`, `src/components/StrokeWritingModal.tsx`, `src/components/shadowing/ShadowingSubcomponents.tsx`, `src/components/lesson/StrokeWritingStudio.tsx`, `src/components/lesson/WordInsightTabs.tsx`, `src/components/flashcard/FlashcardReviewStudio.tsx`, `src/components/video/YouTubeOpenQuizHub.tsx`, `src/components/dictionary/DictionarySearchBar.tsx`, `src/components/dictionary/DictionaryStudio.tsx`, test: `hsk3Engine.test.ts`, `dictionarySearch.test.ts`.

### Kết quả kiểm tra thật
- Unit test: **137/145 pass**. 8 ca hỏng là lỗi môi trường có từ trước (`ERR_MODULE_NOT_FOUND` vì không cài được `dotenv`, `express`… trong container), không liên quan thay đổi lần này.
- Typecheck: so sánh đầu ra `tsc` trước/sau khi sửa — **không phát sinh lỗi kiểu mới**.
- E2E trình duyệt (Playwright): **11/11 luồng pass**. Luồng thứ 12 (POST `/api/client-errors`) trả 501 vì máy chủ xem trước không chạy Express thật.
- Đo bằng Playwright: Flashcard không sinh thanh cuộn dọc ở 375×667, 390×844, 412×915; thẻ Shadowing nằm trọn phía trên thanh điều hướng ở 375×667 và 390×844.

### Còn dang dở
- Chưa tự lưu trữ font (vẫn tải từ Google Fonts) vì môi trường làm việc không tải được file font.
- Chưa chạy được `npm run lint / test / build` đầy đủ và Lighthouse: container không cài được gói (mạng bị chặn) và GitHub Actions vẫn đỏ vì vấn đề thanh toán của repo.
- Mini-popover tra từ hiện ngay dưới câu phụ đề chứ chưa neo đúng vị trí từ được chạm.

## Chủ đề Ngọc bích, Tổng quan có việc hôm nay, bỏ dữ liệu mẫu (2026-11-13)

### Đã làm
- **Chủ đề thứ ba: Ngọc bích** (nền trắng `#F6FBF8`, xanh lục ngọc bích `#0E7A66`), bên cạnh Sáng và Tối. Bộ chọn chủ đề trên thanh trên cùng giờ có ba lựa chọn; `public/theme-init.js` và 10 luật CSS vốn dành riêng cho chủ đề tối đều được cập nhật để chủ đề mới hiển thị đúng.
- **Tổng quan có thẻ "Hôm nay cần làm"**, đặt ngay trên "Học gì tiếp theo": gom bài tập được giao, từ đến hạn ôn và từ hay quên, mỗi mục kèm số lượng và bấm là đi thẳng tới nơi. Chưa có việc gì thì nói rõ "Chưa có việc nào cần làm hôm nay" kèm hai lối đi gợi ý.
- **Bỏ dữ liệu dựng sẵn trông như của người dùng:**
  - Hai "Sổ tay cá nhân" mẫu (chứa 词典, 温暖, 银行, 坚持) — nay người mới thấy danh sách trống kèm hướng dẫn tạo sổ.
  - Các "mẹo nhớ cộng đồng" mẫu kèm tên người ("Minh Thư · HSK 5", "Quốc Bảo · HSK 4") và lượt bình chọn bịa (62, 48, 39) — nay để trống cho tới khi có người thật gửi.
  - Bốn từ gắn cứng 词典 / 温暖 / 银行 / 行 ở ô gợi ý Tra từ, và 温暖 trong placeholder ô tìm.
- **Viết lại chữ ở Tra từ:** ô trống bên phải nói "Chưa chọn từ nào" thay cho "phân tích Đa tầng chuẩn Hanzii Dict" (tên sản phẩm khác).
- Tên file sao lưu đổi từ `HANU_HSK3_Full_Backup_` sang `DonDonHSK_SaoLuu_`.

### File đã đổi
`src/index.css`, `src/data/chineseData.ts`, `src/utils/themePreference.ts`, `public/theme-init.js`, `src/App.tsx`, `src/components/HomeDashboard.tsx`, `src/utils/notebooksAndTopics.ts`, `src/components/dictionary/DictionaryStudio.tsx`, `src/components/dictionary/DictionarySearchBar.tsx`, `src/components/dictionary/WordDetailCard.tsx`, `src/utils/storageService.ts`, test: `notebooksAndTopics.test.ts` (mới), `themePreference.test.ts`.

### Còn dang dở
- Chưa giảm kính mờ trên thẻ nội dung, chưa gỡ CSS của các chủ đề cũ, chưa tự lưu trữ font.
- `PracticeStudio` còn 4 emoji ✓ ✗, `HomeDashboard` còn ❄️.
- Chưa chạy được `npm run lint/test/build` đầy đủ và Lighthouse (không cài được gói; GitHub Actions vẫn bị chặn vì thanh toán).

## Sắp xếp lại bố cục Shadowing, Luyện tập và Tra từ (2026-11-13)

### Đã làm
- **Shadowing gọn lại, bài luyện lên trước.** Trước đây phải cuộn qua khoảng 1.000px điều khiển mới tới câu luyện trên điện thoại.
  - Hàng tab rút gọn tên, cuộn ngang được trên điện thoại.
  - Bỏ thanh dán link YouTube luôn hiện ở mọi chế độ; chức năng đó nằm trong tab **Video & Shorts**.
  - Các tùy chỉnh hiển thị (pinyin, giản/phồn thể, cỡ chữ, gạch chân HSK…) gom vào nút **Tùy chỉnh hiển thị**, mặc định thu gọn, kèm tóm tắt trạng thái.
  - Ba mức luyện từ ba thẻ lớn thành một hàng nút; chỉ giải thích mức đang chọn.
  - Kết quả: trang dài 2.894px → 2.239px (điện thoại), 1.510px → 1.311px (máy tính); phần luyện nằm trong màn hình đầu.
- **Luyện tập — Ghép câu: mỗi lần một câu.** Thêm thanh chuyển câu có đánh số, tô màu theo kết quả (đúng / cần sửa). Trang 4.281px → 1.347px trên điện thoại.
- **Tra từ:** tiêu đề và mô tả đầu trang viết lại cho ngắn, bỏ thuật ngữ rườm rà.
- **Việt hóa nhãn còn sót:** "(Pitch & Prosody)", "(Preserves Pitch)", "(Add Video)", "(Dictation)", "(Chorus)", "Blind Recall", "Chuẩn Todaii", và các tiêu đề viết hoa toàn phần ở Ghép câu.
- **Bỏ emoji trong giao diện video** (🎙️ ✍️ 📚 🛡️ ⚡ 🤖 ✓), thay bằng icon lucide cho đồng bộ.

### File đã đổi
`src/components/ShadowingStudio.tsx`, `src/components/shadowing/ShadowingSubcomponents.tsx`, `src/components/video/YouTubeOpenQuizHub.tsx`, `src/components/arena/ArenaSentenceBuilderSection.tsx`, `src/components/dictionary/DictionaryStudio.tsx`.

### Còn dang dở
- `PracticeStudio` còn 4 emoji ✓ ✗ và `HomeDashboard` còn ❄️ (thẻ băng giữ chuỗi ngày).
- Chưa giảm kính mờ trên thẻ nội dung, chưa gỡ CSS của các chủ đề cũ, chưa tự lưu trữ font.
- Chưa chạy được `npm run lint/test/build` đầy đủ và Lighthouse (không cài được gói; GitHub Actions vẫn bị chặn vì thanh toán).

## Giao diện và bố cục (2026-11-13)

### Đã làm
- **Một nhận diện, hai chế độ.** Mặc định là Sáng (nền giấy ấm `#FAF7F2`, cam trống `#B93C0B`), kèm Tối. Lần đầu mở theo cài đặt sáng/tối của máy. Mã của 5 chủ đề cũ trong localStorage được quy về Sáng hoặc Tối (`src/utils/themePreference.ts`), không xóa dữ liệu.
- **Hết nháy khi tải trang.** `public/theme-init.js` đặt chủ đề trước lần vẽ đầu; là file riêng vì CSP chặn script nội tuyến.
- **Thanh tab điện thoại 5 ô:** Tổng quan, Bài học, Flashcard, Tra từ, và "Thêm" (Shadowing, Luyện tập, Bài tập, Bảng xếp hạng).
- **Tra từ từ mọi trang:** ô tra nhanh trên thanh trên cùng (điện thoại là nút kính lúp).
- **Trang Tổng quan:** mục "Học gì tiếp theo" có đủ 6 lối vào (trước thiếu Tra từ, Luyện tập, Bảng xếp hạng); ô "Kho từ HSK" hiện đúng 10.969 từ và bấm được (trước ghi 90); thanh chuỗi ngày không còn bị cắt trên điện thoại.
- **Tra từ:** thêm 26 câu giao tiếp thường ngày không có trong danh sách HSK (你好, 多少钱, 生日快乐…) — trước đây tra "你好" hay "ni hao" không ra gì; cụm chữ Hán không có trong kho thì trả về từng chữ.

### File đã đổi
`index.html`, `public/theme-init.js` (mới), `src/App.tsx`, `src/components/HomeDashboard.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/HeaderQuickSearch.tsx` (mới), `src/utils/themePreference.ts` (mới), `src/data/dictionary/commonPhrases.ts` (mới), `src/data/dictionary/meta.ts` (mới), `src/utils/dictionarySearch.ts`, `src/utils/dictionaryClient.ts`, `src/workers/dictionaryWorker.ts`, test: `themePreference.test.ts` (mới), `dictionarySearch.test.ts`.

### Còn dang dở
- Khối CSS của 3 chủ đề cũ và các luật ghi đè lớp stone/gray vẫn còn trong `index.css` (chưa gỡ, chưa giảm `!important`, chưa giảm kính mờ trên thẻ nội dung).
- Font vẫn tải từ Google Fonts (chưa tự lưu trữ được vì môi trường làm việc không tải được file font).
- Chưa đo Lighthouse; `docs/DESIGN.md` chưa cập nhật.

## Đợt 1 — Dọn dẹp và sửa lỗi (2026-11-12)

### Đã làm
- **Không dựng lại trang khi đổi URL.** Bỏ `key={location.pathname}` bọc `<Routes>`; hiệu ứng vào trang chạy bằng Web Animations API (`src/hooks/usePageEnterAnimation.ts`), tắt khi người dùng bật giảm chuyển động.
- **Bỏ số liệu giả ở bảng xếp hạng.** Không còn điền `'18/18 từ'`, `'95% độ chuẩn nét'`, `'10/10 câu đúng'`; cột nào Firestore không có thì để trống. Dữ liệu cũ trong localStorage được giữ, ba chuỗi giả bị lọc khi đọc (`stripLegacyPlaceholderStats`).
- **Đổi tên còn sót.** `package.json`/`bun.lock` → `don-don-hsk`; `metadata.json`; `BinBinPandaAI` → `DonDonAssistant` (component, props, `askDonDonAssistant`, `DonDonMascotSVG`, `AssistantMood`); xóa `public/assets/aistudio/`; User-Agent gọi Gemini → `don-don-hsk`. Từ vựng 熊猫 (gấu trúc) và hình minh họa của nó là nội dung bài học nên giữ nguyên.
- **Content-Security-Policy.** `server/securityHeaders.ts` là nguồn duy nhất; `server.ts` gửi header ở production, `public/_headers` chứa cùng chuỗi (có test so khớp). Không cho script nội tuyến.
- **Danh sách model AI qua biến môi trường** (`server/services/aiModelConfig.ts`): `GEMINI_CHAT_MODELS`, `GEMINI_FAST_MODELS`, `GEMINI_MODELS`, `ANTHROPIC_CHAT_MODELS`, `ANTHROPIC_FAST_MODELS`, `CLAUDE_MODELS`. Mặc định mới: Gemini 3.8 Flash / 3.6 Flash / 3.5 Flash-Lite / 3.1 Flash-Lite (bỏ `gemini-2.5-flash` đã thành legacy); Claude `claude-sonnet-5-5`, `claude-haiku-5-5` (bỏ `claude-sonnet-4-20250514`, `claude-3-5-*`). Ghi trong `.env.example`.
- **Bộ đếm giới hạn.** Bộ đếm chung `/api` chuyển sang RAM (không còn ghi Firestore ở mọi request). Bộ đếm Firestore dùng chung chỉ còn ở route nhạy cảm: đăng ký giáo viên, vào lớp, đặt lại chỗ, bắt đầu làm bài, AI, và **mới thêm cho nộp bài** (`/api/submissions`, 12 lượt/phút mỗi tài khoản + IP).

### File đã đổi
`src/App.tsx`, `src/hooks/usePageEnterAnimation.ts` (mới), `src/components/DonDonAssistant.tsx` (đổi tên từ `BinBinPandaAI.tsx`), `src/components/SlideDeckStudio.tsx`, `src/components/classroom/classroomRosterData.ts`, `src/utils/chineseEngine.ts`, `server.ts`, `server/securityHeaders.ts` (mới), `server/services/aiModelConfig.ts` (mới), `server/services/geminiAiService.ts`, `server/routes/hanziAndAiRoutes.ts`, `server/routes/classroomRoutes.ts`, `server/middleware/authAndRateLimitMiddleware.ts`, `public/_headers`, `.env.example`, `package.json`, `bun.lock`, `metadata.json`, test: `securityHeaders.test.ts`, `classroomRosterData.test.ts` (mới), `serverSecurity.test.ts`.

### Còn dang dở
- **ESLint (typescript-eslint, react-hooks, jsx-a11y) chưa thêm.** Cần cài gói và cập nhật `bun.lock`, môi trường làm việc lần này không cài được gói. `npm run lint` vẫn là `tsc --noEmit`.
- **Chưa chạy được `npm run lint` / `npm test` / `npm run build` đầy đủ** (không cài được gói; GitHub Actions bị chặn vì thanh toán). Đã chạy: 16 bộ unit test không cần gói máy chủ (đều qua), so sánh lỗi kiểu trước/sau (không có lỗi mới), bản dựng Vercel. Các test máy chủ (`serverSecurity`, `aiProviderFallback`, `geminiFallback`) **chưa được chạy** sau thay đổi bộ đếm và danh sách model.
- **CSP chưa áp dụng trên Vercel**: Vercel bỏ qua `public/_headers`; cần thêm cùng chuỗi vào `vercel.json` (file này đang ở PR #8). Sau khi bật, cần thử đăng nhập Google và App Check trên trang thật.
- Tên `binbin` còn ở đường dẫn API `/api/binbin/chat`, `binbinContext.ts` và các `data-testid`: đổi sẽ ảnh hưởng client cũ đang mở và e2e, để sang Đợt 3.
- Lighthouse chưa đo.

## [v3.0.0] — Nhánh `feat/security-hardening-v2` (2026-11-05)

### Bảo mật & Phân quyền Backend (`server.ts`, `src/firebase.ts`)
- **Xác thực `emailVerified === true` nghiêm ngặt (Item 1):**
  - Cập nhật `verifyFirebaseIdToken` trong `server.ts` để chỉ trả về `emailVerified: decoded.email_verified === true` (thay vì `!== false`).
  - Cập nhật `POST /api/teachers/bootstrap` bắt buộc `verifiedUser.emailVerified === true` mới cho phép cấp quyền Giảng viên; từ chối cả trường hợp `false` và `undefined` với mã HTTP `403`.
- **Loại bỏ Email quản trị mặc định hard-code (Item 2):**
  - Xóa bỏ danh sách email mặc định trong `getTeacherEmailAllowlist()`. Hàm chỉ đọc từ biến môi trường `process.env.TEACHER_EMAIL_ALLOWLIST` và trả về mảng rỗng `[]` (fail-closed) nếu biến môi trường chưa được thiết lập.
- **Giao dịch nguyên tử khi nhận mã học viên tại `POST /api/classes/join` (Item 3):**
  - Bổ sung `claimStudentSlotTransaction` vào `ServerStoreAdapter` (sử dụng `adminDb.runTransaction` kết hợp khóa `classes/{classId}/studentCodeLocks/{studentCode}` trên Firestore và hàng đợi khóa nguyên tử `runAtomic` trên bộ nhớ test).
  - Ngăn chặn hoàn toàn race condition khi hai tài khoản cùng gửi yêu cầu nhận chung một `studentCode`.
- **Giao dịch nguyên tử khi nộp bài & chấm điểm tại `POST /api/submissions` (Item 4):**
  - Bổ sung `submitAssignmentTransaction` vào `ServerStoreAdapter` để gom việc kiểm tra thành viên lớp, kiểm tra giới hạn lượt nộp (`attemptCount < maxAttempts` trên khóa `{assignmentId}_{uid}`), chấm điểm với `answerKeys`, và ghi kết quả vào `submissions`, `leaderboard`, `students` thành một thao tác nguyên tử duy nhất.
- **Thời gian làm bài chuẩn từ Server — Không tin tưởng `timeSeconds` từ Client (Item 5):**
  - Thêm route `POST /api/assignments/start` ghi nhận thời điểm bắt đầu làm bài `startedAtMs` tại `classes/{classId}/assignmentStarts/{assignmentId}_{uid}`.
  - Thêm hàm `computeServerAuthoritativeTimeSeconds`: tính thời gian làm bài dựa trên `startedAtMs` của server (áp mức sàn tối thiểu `max(5, totalQuestions * 2)` giây và mức phạt mặc định `300s` nếu bỏ qua `/api/assignments/start`), loại bỏ hoàn toàn việc đọc `req.body.timeSeconds`.
- **App Check Fail-Closed trên Production & Header `X-Firebase-AppCheck` toàn diện (P0 #1):**
  - Cập nhật `shouldEnforceAppCheck()` trong `server.ts`: trên `NODE_ENV === 'production'`, App Check mặc định luôn được bật (`true`) trừ khi có biến môi trường ghi đè tường minh `ENFORCE_APP_CHECK=false`, đồng thời in cảnh báo `console.warn` rõ ràng nếu bị tắt.
  - Đổi `ENFORCE_APP_CHECK=true` trong `.env.example`.
  - Cập nhật `getFirebaseAuthHeaders()` (`src/firebase.ts`) và `getAuthBearerHeaders()` + `registerFirebaseAppCheckGetter` (`src/utils/chineseEngine.ts`) để luôn gửi header `X-Firebase-AppCheck` trong mọi request tới `/api/*`.
- **Kiểm tra thu hồi phiên (`verifyIdToken(token, true)`) & Đối chiếu quyền Giáo viên thời gian thực (P0 #2):**
  - Đổi `verifyIdToken(idToken)` thành `verifyIdToken(idToken, true)` trong `verifyFirebaseIdToken`, bắt lỗi `auth/id-token-revoked` tại `authenticateBearerRequest` để trả về HTTP `401` kèm `code: 'auth/id-token-revoked'`.
  - Bổ sung `isTeacherUserAuthorized(user)`: đối chiếu đồng thời cả custom claim (`role === 'teacher'`) lẫn `emailVerified === true` và `TEACHER_EMAIL_ALLOWLIST` trên mọi tác vụ giáo viên (`isUserAuthorizedForAi`, `POST /api/classes/:classId/students/:studentCode/reset-slot`) để chặn ngay quyền truy cập nếu giáo viên bị xóa khỏi danh sách cho phép.
- **AI Quota Fail-Closed trong Production (Item 9):**
  - Bổ sung `isStrictFirestoreAiQuotaEnabled()`: khi `NODE_ENV=production` (hoặc `STRICT_FIRESTORE_AI_QUOTA=true`), nếu giao dịch Firestore `aiUsage/{uid}_{YYYY-MM-DD}` hoặc `rateLimits/ai_minute_{uid}` gặp lỗi, server trả về HTTP `503 Service Unavailable` thay vì âm thầm chuyển sang quota RAM cục bộ.
- **Đồng bộ Rate Limit đa Instance qua Firestore `rateLimits` (P0 #3):**
  - Thay thế các bộ đếm rate limit lưu trên `Map` trong RAM (middleware `/api` chung `apiRateLimiter` và giới hạn AI theo phút trong `checkAndIncrementAiFirestoreQuota`) bằng bộ đếm chia sẻ qua Firestore (`rateLimits/{bucketId}`).
  - Thiết lập ngưỡng giới hạn độc lập trong `RATE_LIMIT_SCOPES` cho: `api_general` (90/phút), `teacher_bootstrap` (10/10 phút), `ai_minute` (30/phút), `join_class` (15/10 phút), `assignment_start` (`POST /api/assignments/start` — 20/phút), và `reset_student_slot` (`POST /api/classes/:classId/students/:studentCode/reset-slot` — 15/10 phút).

### Firestore Security Rules & Tài liệu Đặc tả (`firestore.rules`, `security_spec.md`)
- **Bổ sung `request.resource.data.keys().hasOnly([...])` toàn diện (Item 6):**
  - Áp dụng danh sách trường cho phép (`keys().hasOnly()`) đối với `/classes/{classId}`, `/classes/{classId}/students/{studentUid}`, `/classes/{classId}/decks/{deckId}`, `/classes/{classId}/assignments/{assignmentId}`, `/classes/{classId}/answerKeys/{assignmentId}`, và `/users/{studentUid}/srs/{wordId}`.
- **Thu hẹp quyền đọc `/joinCodes/{code}` (Item 7):**
  - Đổi `allow get` trên `/joinCodes/{code}` từ `isSignedIn()` thành `isTeacher() && isValidId(code)` vì luồng học viên vào lớp đã xử lý hoàn toàn qua server (`POST /api/classes/join`).
- **Khóa truy cập Client vào các bảng nội bộ của Server:**
  - Bổ sung `allow read, write: if false;` cho `/rateLimits/{bucketId}`, `/classes/{classId}/studentCodeLocks/{studentCode}`, và `/classes/{classId}/assignmentStarts/{startId}`.
- **Đồng bộ hóa `security_spec.md` & `SECURITY_SPEC.md` (Item 11):**
  - Cập nhật ma trận phân quyền và đặc tả kỹ thuật khớp 100% với `firestore.rules` và `server.ts`.

### Bài Kiểm Tra Tốc Độ (Speed Test), TypeScript Strict & Kiểm Thử Tự Động
- **Chuẩn hóa `SPEED_TEST_10_QUESTIONS` & Server Answer Key:**
  - Phân bổ lại vị trí đáp án đúng của 10 câu Speed Test qua cả 4 lựa chọn `A, B, C, D` (thay vì toàn bộ là `A`) và đồng bộ khóa `stq-1`..`stq-10` trong `BUILTIN_SERVER_ANSWER_KEYS['speedtest-10']`.
- **Cấu hình Công cụ & TypeScript `strict` (Items 12 & 13):**
  - Bật `"strict": true` trong `tsconfig.json` (0 lỗi biên dịch).
  - Thêm tệp cấu hình `firebase.json` cho Firestore Rules & Emulator.
  - Mở rộng bộ kiểm thử tự động lên **74 bài kiểm thử (74/74 PASS)** trong `src/utils/*.test.ts`, bao gồm kiểm thử race condition đồng thời (`Promise.all`) cho cả `/api/classes/join` và `/api/submissions`.
