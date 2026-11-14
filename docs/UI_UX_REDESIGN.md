# ĐÔN ĐÔN HSK — TÀI LIỆU REDESIGN UI/UX

Tài liệu sống, cập nhật sau mỗi giai đoạn. Trạng thái hiện tại: **xong Giai đoạn A (audit) và Giai đoạn B (Design System)**.

---

## 1. Giai đoạn A — Audit giao diện hiện tại

Thực hiện trên `main` tại commit `0a8efea`. Quy mô: 65.438 dòng TS/TSX, 13 route.

### 1.1 Những gì brief yêu cầu mà repo đã có sẵn

Không làm lại những phần này, vì làm lại chỉ tạo rủi ro mà không thêm giá trị:

| Hạng mục trong brief | Trạng thái trước khi redesign |
|---|---|
| Sidebar desktop thu gọn được | Đã có: `AppSidebar`, `w-64`, `hidden lg:flex`, có nhóm menu Học tập / Giảng dạy |
| Bottom Navigation riêng cho mobile | Đã có: `AppTabBar` + sheet "Thêm" cho chức năng phụ |
| Light / Dark Mode | Đã có 3 chủ đề: Sáng, Tối, Ngọc bích, kèm `theme-init.js` chống nháy khi tải |
| Token màu | Đã có 25 token `--token-*` dùng xuyên suốt |
| Token font, thang chữ, bo góc, đổ bóng | Đã có trong khối `@theme` của Tailwind v4 |
| Empty state, Dialog, Skeleton | Đã có component dùng chung |

### 1.2 Vấn đề thật, đo được

| Vấn đề | Số liệu đo được |
|---|---|
| Không có component Button/Input/Card/Badge/Tabs dùng chung | **532 thẻ `<button>` viết tay**, **236 chuỗi class khác nhau** cho cùng một kiểu nút |
| Thiếu lớp token ngoài màu/chữ | Không có token spacing, breakpoint, z-index, thời lượng chuyển động |
| Kính mờ làm chữ kém sắc nét và nặng máy | 103 chỗ dùng `.liquid-glass-*`, 7 khối `backdrop-filter` trong `index.css` |
| Component khổng lồ, một file gánh nhiều trang | `SlideDeckStudio` 2.958 dòng · `YouTubeOpenQuizHub` 2.484 · `ShadowingStudio` 2.385 · `PracticeStudio` 1.628 |
| Nhiều chức năng không có trang riêng | `/hoc` gánh Bài học + Luyện viết + Flashcard; `/shadowing` gánh 4 chế độ |

### 1.3 Kết luận

Vấn đề cốt lõi **không phải màu sắc hay điều hướng** — hai phần đó đã ổn. Vấn đề là **không có design system**, nên mỗi nút một kiểu; và **vài file ôm quá nhiều trang**, nên không trang nào có bố cục tối ưu cho riêng nó.

---

## 2. Cấu trúc điều hướng

### 2.1 Hiện tại (giữ nguyên, đã đúng hướng brief)

```
Desktop (≥1024px): Sidebar cố định 256px
  Tổng quan
  ── Học tập ──────────────
  Tra từ · Bài học & viết chữ · Flashcard · Shadowing · Luyện tập
  Bài tập được giao · Bảng xếp hạng
  ── Giảng dạy ────────────
  Soạn bài giảng · Quản lý lớp          (khóa nếu không có quyền giáo viên)
  ── Chân sidebar ─────────
  Hồ sơ · Đăng xuất

Mobile (<1024px): Bottom Navigation 5 ô
  Tổng quan · Bài học · Flashcard · Tra từ · [Thêm ▸ sheet]
  Sheet "Thêm": Shadowing · Luyện tập · Bài tập · Bảng xếp hạng · Giảng dạy
```

### 2.2 Bản đồ route hiện tại

| Route | Nội dung |
|---|---|
| `/` | Tổng quan (dashboard học sinh) |
| `/hoc` | Bài học + Luyện viết + Flashcard *(sẽ tách ở Giai đoạn D)* |
| `/flashcard` | Phiên ôn SRS |
| `/tu-dien` | Từ điển Trung – Việt |
| `/shadowing` | 4 chế độ: Câu theo cấp · Bản tin · Video & Shorts · Bài đọc *(sẽ tách)* |
| `/luyen-tap`, `/luyen-tap/:tab` | Ghép câu · Trắc nghiệm nhanh · Điền từ |
| `/bai-tap`, `/bai-tap/:id` | Bài tập được giao, bảng xếp hạng |
| `/giao-vien`, `/giao-vien/soan-bai`, `/giao-vien/lop/:classId` | Khu vực giáo viên |
| `/dang-nhap`, `/chinh-sach-rieng-tu` | Đăng nhập, chính sách |

### 2.3 Dự kiến tách ở Giai đoạn D

```
/hoc          → /hoc (bài học)  +  /luyen-viet (Stroke Studio)
/shadowing    → /shadowing (câu theo cấp)  +  /shadowing/ban-tin
                 +  /video (Video & Shorts)  +  /bai-doc
```

---

## 3. Design System

### 3.1 Màu — 25 token ngữ nghĩa

Component **không bao giờ** viết mã màu thô. Mọi màu đi qua `--token-*`, nên đổi chủ đề là đổi một khối biến.

| Nhóm | Token |
|---|---|
| Nền | `canvas` · `surface` · `surface-2` |
| Chữ | `ink` · `ink-muted` · `ink-subtle` |
| Viền | `border` · `border-strong` |
| Thương hiệu | `primary` · `primary-hover` · `primary-soft` · `primary-text` · `on-primary` |
| Nhấn | `accent` · `accent-soft` · `gold` · `highlight` · `on-highlight` · `inverse` · `inverse-hover` |
| Trạng thái | `success` · `success-soft` · `warning` · `danger` · `focus` |

Ba chủ đề: **Sáng** (`daylight-pearl`), **Tối** (`classic`), **Ngọc bích** (`jade-pearl`).

### 3.2 Bề mặt — Soft UI phẳng (thay cho kính mờ)

Cả ba chủ đề đổi bề mặt từ `rgba()` trong suốt sang **màu đặc**:

| Chủ đề | `--token-surface` trước | sau |
|---|---|---|
| Tối | `rgba(38, 22, 24, 0.76)` | `#221517` |
| Sáng | `rgba(255, 255, 255, 0.88)` | `#FFFFFF` |
| Ngọc bích | `rgba(255, 255, 255, 0.92)` | `#FFFFFF` |

Công thức panel mới: **nền đặc + viền 1px + bóng mềm**, không `backdrop-filter`, không gradient ánh sáng giả. Tên class `.liquid-glass-card` / `.liquid-glass-bar` **giữ nguyên** để 103 chỗ đang dùng không phải sửa.

### 3.3 Token ngoài màu sắc

```css
/* Độ cao — 4 mức, chủ đề Tối có bộ riêng đậm hơn để thấy trên nền sẫm */
--ds-shadow-flat | --ds-shadow-card | --ds-shadow-raised | --ds-shadow-overlay

/* Lớp xếp chồng — hết cảnh đoán z-index */
--ds-z-base 0 · sticky 10 · nav 30 · sheet 40 · modal 50 · toast 60 · tooltip 70

/* Chuyển động — ngắn, cùng một đường cong; rút về 1ms khi người dùng tắt hiệu ứng */
--ds-duration-fast 120ms · base 180ms · slow 280ms
--ds-ease-out · --ds-ease-in-out

/* Vùng chạm — WCAG 2.5.5 */
--ds-tap-target 44px · --ds-tap-target-sm 36px

/* Nhịp khoảng cách & breakpoint khớp đúng các cỡ máy phải kiểm tra */
--spacing-gutter/stack/section · --breakpoint-xs/sm/md/lg/xl/2xl
```

### 3.4 Typography

| Vai trò | Font |
|---|---|
| Giao diện tiếng Việt | `Be Vietnam Pro` |
| Chữ Hán | `Noto Serif SC` (`--font-hanzi`), luôn kèm `lang="zh"` |

Thang chữ nhỏ đã được nâng lên (`--text-xs: 0.8125rem`) vì app dùng `text-xs` rất nhiều.

---

## 4. Bộ component dùng chung — `src/components/ui/`

| File | Component | Ghi chú thiết kế |
|---|---|---|
| `tokens.ts` | `CONTROL_SIZE`, `BUTTON_VARIANT`, `BADGE_TONE`, `CONTROL_BASE`, `INPUT_BASE` | **Nguồn sự thật duy nhất.** Sửa ở đây là cả app đổi theo |
| `cx.ts` | `cx()` | Nối class, không thêm thư viện mới vào dự án |
| `Button.tsx` | `Button`, `IconButton` | 6 biến thể × 3 cỡ, trạng thái loading. `IconButton` **bắt buộc** có `label` nên không bao giờ sinh ra nút câm |
| `Input.tsx` | `Input`, `SearchBar`, `Select` | Nhãn bắt buộc; gợi ý và lỗi nối bằng `aria-describedby`; lỗi đặt `aria-invalid` + `role="alert"` |
| `Card.tsx` | `Card`, `CardHeader`, `Badge`, `ProgressBar`, `Skeleton` | `ProgressBar` có `role="progressbar"` đủ `aria-valuenow/min/max` |
| `Tabs.tsx` | `Tabs`, `TabPanel` | Điều hướng bàn phím đúng WAI-ARIA: ←/→ chuyển tab, Home/End nhảy đầu cuối, roving `tabindex` |
| `Feedback.tsx` | `Toast`, `ToastViewport`, `ErrorState`, `Tooltip` | Toast lỗi dùng `role="alert"` (ngắt lời ngay), còn lại `role="status"` |
| `Dialog.tsx`, `EmptyState.tsx` | có sẵn từ trước | giữ nguyên, nay export chung qua `index.ts` |

Nhập dùng: `import { Button, Card, Tabs } from '../ui';`

### 4.1 Nguyên tắc trợ năng đã nhúng sẵn vào component

- Cỡ `md` và `lg` luôn đạt vùng chạm ≥ 44px; cỡ `sm` chỉ dành cho chip phụ.
- Viền focus dùng `focus-visible` — người dùng chuột không thấy viền, người dùng bàn phím luôn thấy.
- `Badge` và `ProgressBar` **không bao giờ chỉ dựa vào màu**: luôn có chữ hoặc nhãn đi kèm.
- Mọi chuyển động có `motion-reduce:` tương ứng.
- Nút chỉ có icon bắt buộc truyền `label` (vừa `aria-label` vừa tooltip).

---

## 5. Trang đã áp dụng component mới

| Trang | Đã chuyển | Còn lại |
|---|---|---|
| Tổng quan (`HomeDashboard`) | 3 nút CTA chính (Học tiếp / Luyện viết / Phát âm), banner nhắc ôn + nút đóng | 27 nút khác |
| Luyện tập (`PracticeStudio`) | Toàn bộ thanh tab → `Tabs` (được thêm điều hướng bàn phím vốn chưa có) | 23 nút khác |

Việc chuyển nốt ~500 nút còn lại thuộc **Giai đoạn D**, làm theo từng trang kèm ảnh đối chiếu, chứ không gộp vào một PR lớn — gộp sẽ tạo thay đổi khổng lồ khó soát mà người dùng không thấy khác biệt tương xứng.

---

## 6. Kết quả kiểm tra

| Hạng mục | Kết quả |
|---|---|
| Unit test bộ design system | **7/7 pass** (gồm test chặn mã hex thô và chặn class màu Tailwind thô lọt vào token) |
| Typecheck | So sánh đầu ra `tsc` trước/sau: **không phát sinh lỗi kiểu mới** |
| E2E trình duyệt | **14/14 luồng pass** |
| Không tràn ngang | **0 lỗi** trên 7 tuyến × 8 cỡ màn hình (360, 390, 430, 768, 1024, 1280, 1440, 1920) × 3 chủ đề |
| `backdrop-filter` trong `index.css` | 7 → **0** |

---

## 7. Lỗi còn tồn tại / việc chưa làm

- **Chưa chạy được `npm run lint` / `build` thật và Lighthouse**: container không cài được gói (mạng bị chặn), GitHub Actions của repo vẫn đỏ vì vấn đề thanh toán.
- **Giai đoạn C–F chưa làm**: tách route quá tải, redesign từng trang, khu vực giáo viên, trang hồ sơ/cài đặt.
- **~500 nút** vẫn viết class thủ công.
- Tiêu đề heatmap trên Tổng quan còn chữ tiếng Anh viết hoa ("HSK 1 – HSK 6 VOCABULARY MASTERY HEATMAP"), trái với quy tắc giao diện 100% tiếng Việt.
- Font vẫn tải từ Google Fonts, chưa tự lưu trữ.

---

## 8. Giai đoạn C — Nhận diện mới: tím violet + linh vật gấu trúc (2026-11-15)

Theo mockup người dùng cung cấp. Ba quyết định đã chốt: tím **thay** chủ đề Sáng và thành mặc định (vẫn giữ đủ 3 chủ đề), linh vật **vẽ mới bằng SVG** thay vì nhúng ảnh mockup, và emoji trang trí thay bằng icon SVG cho nhất quán với quy tắc cũ.

### 8.1 Bảng màu

| Vai trò | Sáng (mặc định) | Ngọc bích | Tối |
|---|---|---|---|
| `canvas` | `#F6F6FB` | `#F4FAF7` | `#12121C` |
| `surface` | `#FFFFFF` | `#FFFFFF` | `#1B1B29` |
| `primary` | `#6D4DE6` | `#0E7A66` | `#8B6CF0` |
| `ink` | `#1A1A2E` | `#0C1A14` | `#F5F5FA` |

Thêm **6 cặp màu pastel** cho chip icon — `--tint-blue / green / violet / amber / rose / teal`, mỗi cặp gồm nền nhạt và màu icon trên nền đó, có bản riêng cho chủ đề Tối. Đăng ký vào `@theme` nên dùng được như `bg-tint-blue text-tint-blue-fg`.

Bo góc nâng lên cho ngôn ngữ thẻ mới: control 10–12px, thẻ 16px, thẻ lớn 20px. Bóng đổ dịu và khuếch tán hơn.

### 8.2 Linh vật

`src/components/brand/PandaMascot.tsx` — gấu trúc đội băng đô HSK, mắt cười, ôm sách 中文; kèm `WelcomeBannerArt` (trời, mái đình, hoa đào, đồi). Vẽ gốc bằng SVG: ~6KB, co giãn mọi kích cỡ, không phụ thuộc ảnh bitmap.

### 8.3 Những gì đổi ở giao diện

- **Sidebar** rộng 17rem, khối logo linh vật, mục đang chọn là viên thuốc tím bo 16px.
- **Thanh trên** hoà vào nền trang (bỏ viền và kính mờ), ô tìm pill lớn kèm gợi ý `Ctrl + K`; trang Tổng quan bỏ tiêu đề lặp vì banner đã chào.
- **Tổng quan**: banner chào mừng có linh vật, 4 thẻ thống kê pastel, lưới "Công cụ học tập nhanh" 6 ô chip màu luân phiên, và **Lịch học** theo tháng.
- **Thanh điều hướng dưới** trên điện thoại: nền đặc, một đường viền trên.
- Các trang còn lại thừa hưởng qua token và `.glass-icon`, không phải sửa từng trang.

### 8.4 Chỗ cố ý lệch khỏi mockup

| Mockup | Thực tế | Lý do |
|---|---|---|
| "Đã học hôm nay — 32 phút" | "Ôn hôm nay — x/y từ" | App không lưu thời lượng học; dựng số phút sẽ là số giả |
| Lịch có sẵn ngày đã học | Lịch trống kèm "Chưa có ngày học nào trong tháng này" | Chỉ hiển thị `activeDates` thật |
| Emoji 👋 🔥 🎉 ⚡ | Icon lucide | Theo quy tắc đã chốt từ các đợt trước |
| "Thành tích", "Khóa học HSK" | Chưa làm | Chưa có dữ liệu thật cho hai khối này |

### 8.5 Lỗi thật đã sửa trong lúc làm

`Button` của Giai đoạn B có khiếm khuyết: `className` nằm trong `...rest` nên phép spread **ghi đè toàn bộ chuỗi class biến thể**, làm mọi nút truyền `className` mất sạch màu nền. Phát hiện khi 3 nút CTA ở Tổng quan hiện ra không nền. Đã tách `className` khỏi `rest` và thêm test chặn tái diễn.

### 8.6 Kết quả kiểm tra

| Hạng mục | Kết quả |
|---|---|
| Unit test | **149/157 pass**; 8 ca hỏng là lỗi môi trường có từ trước (`ERR_MODULE_NOT_FOUND`) |
| Typecheck | Không phát sinh lỗi kiểu mới |
| E2E trình duyệt | **14/14 luồng pass** |
| Không tràn ngang | **0 lỗi** trên 7 tuyến × 8 cỡ × 3 chủ đề = 168 phép đo |

---

## 9. Giai đoạn D — Làm Đôn Đôn sống động (2026-11-15)

### 9.1 Hệ thống tâm trạng linh vật

`src/components/brand/pandaMood.ts` (logic thuần, test được) + `PandaMascot.tsx` (phần vẽ).

Sáu tâm trạng: **studying · happy · thinking · cheering · winning · resting**. Một SVG duy nhất đổi mắt, miệng, tay và đạo cụ theo tâm trạng — **đổi tâm trạng tốn 0 byte tải thêm**, không ảnh bitmap, không sprite sheet, không request mạng.

Chọn tâm trạng là hàm thuần từ tiến độ thật, có thứ tự ưu tiên rõ ràng:

| Tình huống | Tâm trạng |
|---|---|
| Xong cả mục tiêu từ **lẫn** nhiệm vụ ngày | `winning` |
| Xong một trong hai | `cheering` |
| Đã ôn từ hoặc xong nhiệm vụ nào đó hôm nay | `studying` |
| Đang giữ chuỗi nhưng chưa học hôm nay | `happy` |
| Chưa có hoạt động nào | `resting` |

Linh vật **không giả vờ phấn khích** khi người học chưa làm gì — đây là lý do `resting` tồn tại.

Ngữ cảnh khác: trợ giảng AI → `thinking` khi đang xử lý; Flashcard → theo mức nhớ vừa tự chấm (`Quên` → động viên, `Thuộc lòng` → ăn mừng).

### 9.2 Micro-interaction

Tất cả bằng CSS thuần, **không thêm thư viện nào**. Chỉ animate `transform` và `opacity` (chạy trên compositor, không gây reflow).

| Lớp | Dùng ở đâu |
|---|---|
| `.tap-feedback` | Nút lún xuống khi nhấn |
| `.lift-on-hover` | Thẻ nhấc lên, chỉ trên thiết bị có con trỏ thật (`hover: hover`) |
| `.progress-smooth` | Thanh tiến độ chạy mượt tới giá trị mới |
| `.skeleton-shimmer` | Vệt sáng quét khi chờ dữ liệu |
| `.celebrate-pop` / `.celebrate-ring` | Mở khoá huy hiệu |
| `.answer-correct` / `.answer-wrong` | Thẻ nảy khi đúng, rung khi sai |
| `.panda-anim` | Nhún thở, nảy mừng, nghiêng đầu nghĩ, bong bóng ngủ |

### 9.3 Gamification từ dữ liệu thật

`src/utils/achievements.ts` — 9 huy hiệu, mỗi cái gắn với một con số thật: từ đã thuộc, chuỗi ngày, mục tiêu ngày, nhiệm vụ hằng ngày. **Không thưởng khống**: tài khoản mới mở ra là 0/9, và huy hiệu chưa đạt vẫn hiện kèm thanh tiến độ để người học biết còn bao xa.

Hiệu ứng ăn mừng chỉ chạy **một lần cho mỗi huy hiệu**, ghi vào `localStorage` — mở lại trang không reo lại.

Dải **Lộ trình HSK 1–6** đánh dấu cấp đang học từ nhãn HSK của từ hiện tại.

### 9.4 Hiệu năng và trợ năng — đo được

| Phép đo | Kết quả |
|---|---|
| Animation chạy vô hạn, chế độ thường | **3** (2 có từ trước: nhịp thở nút trợ giảng, chấm trạng thái đồng bộ; 1 của linh vật) |
| Animation chạy vô hạn, `prefers-reduced-motion: reduce` | **0** |
| Thư viện animation thêm mới | **0** |

Mỗi linh vật giữ **tối đa một** animation liên tục; trạng thái `resting` cố ý bỏ nhịp thở vì đã có bong bóng ngủ.

### 9.5 Kết quả kiểm tra

| Hạng mục | Kết quả |
|---|---|
| Unit test | **170/178 pass**; 8 ca hỏng là lỗi môi trường có từ trước |
| Typecheck | Không phát sinh lỗi kiểu mới |
| E2E trình duyệt | **14/14 luồng pass** |
| Không tràn ngang | **0 lỗi** trên 7 tuyến × 8 cỡ × 3 chủ đề |
| Tâm trạng phản ứng đúng tiến độ | Kiểm 4 kịch bản thật: chưa học → `resting`, có chuỗi → `happy`, đã ôn → `studying`, đạt mục tiêu → `cheering`; huy hiệu mở khoá 0 → 1 → 0 → 3 tương ứng |
