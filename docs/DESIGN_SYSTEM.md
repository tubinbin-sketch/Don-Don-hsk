# Hệ thống Thiết kế DonDon HSK (Design System)

Tài liệu chuẩn hóa hệ thống thiết kế của **DonDon HSK (汉萌羊 HSK)** theo định hướng EdTech SaaS hiện đại, tối giản, dễ đọc song ngữ Việt – Trung và nhất quán trên toàn bộ nền tảng.

---

## 1. Hệ thống Token màu & Chủ đề (Color Tokens & Themes)

Toàn bộ giao diện sử dụng CSS Custom Properties trong `src/index.css` (`@theme` của Tailwind CSS v4), không hard-code màu sắc trực tiếp trong component:

| Nhóm Token | Biến chính | Mục đích |
| :--- | :--- | :--- |
| Nền (Surfaces) | `--ds-canvas`, `--ds-surface`, `--ds-surface-2` | Phân tách chiều sâu nền trang, thẻ nội dung và khối phụ |
| Văn bản (Ink) | `--ds-ink`, `--ds-ink-muted`, `--ds-ink-subtle` | Đảm bảo độ tương phản WCAG AA trên cả nền sáng và nền tối |
| Đường viền | `--ds-border`, `--ds-border-strong` | Phân định cấu trúc thẻ, bảng và thanh điều hướng |
| Màu chủ đạo | `--ds-primary`, `--ds-primary-hover`, `--ds-primary-soft`, `--ds-primary-text`, `--ds-on-primary` | Hành động chính (CTA), trạng thái đang chọn |
| Ngữ nghĩa | `--ds-success`, `--ds-warning`, `--ds-danger`, `--ds-accent` | Phản hồi chấm bài, cảnh báo hạn mức, lỗi xác thực |
| Bóng đổ & Z-index | `--ds-shadow-card`, `--ds-shadow-overlay`, `--ds-z-sticky` | Độ nổi đồng nhất cho thẻ, dropdown và modal |

**5 chủ đề chính thức** (`src/data/chineseData.ts` + `public/theme-init.js` chống nháy giao diện trước khi hydrate):
- `daylight-pearl` (Sáng · tím nhạt — mặc định)
- `soft-rose` (Hồng dịu)
- `jade-calm` (Ngọc bích)
- `sky-breeze` (Xanh trời)
- `midnight-ink` (Tối dịu mắt ban đêm — `data-theme-dark="true"`)

---

## 2. Kiểu chữ Song ngữ Việt – Trung (Typography)

- **Tiếng Việt & UI**: `Be Vietnam Pro` (weights 400, 500, 600, 700), hỗ trợ đầy đủ dấu tiếng Việt, dùng `tabular-nums` cho điểm số, đếm ngược và thống kê.
- **Chữ Hán (简体中文)**: `Noto Sans SC` (giao diện, thẻ từ vựng) và `Noto Serif SC` (đọc văn học, thơ Đường, ô luyện viết `米字格`), luôn gắn `lang="zh-CN"`.
- **Thang chữ**: H1 trang (`text-2xl sm:text-3xl font-extrabold tracking-tight`), H2 mục (`text-lg sm:text-xl font-bold`), nội dung chính (`text-sm sm:text-base leading-relaxed`), nhãn phụ (`text-xs font-medium text-ink-muted`).

---

## 3. Kho Component Chuẩn hóa (`src/components/ui/`)

| Component | Tệp | Ghi chú kỹ thuật & A11y |
| :--- | :--- | :--- |
| `Button` | `src/components/ui/Button.tsx` | Biến thể `primary`, `secondary`, `outline`, `ghost`, `danger`; kích thước `sm`, `md`, `lg`; vùng chạm tối thiểu 44px; hỗ trợ `loading` và icon |
| `Input` / `Textarea` | `src/components/ui/Input.tsx` | Nhãn gắn `htmlFor`, trợ giúp `hint`, trạng thái `error` kèm `aria-invalid` |
| `Card` / `CardHeader` | `src/components/ui/Card.tsx` | Bề mặt chuẩn hóa, bo góc và padding thống nhất |
| `Badge` | `src/components/ui/Badge.tsx` | Nhãn trạng thái ngữ nghĩa (cấp độ HSK, trạng thái chấm bài, vai trò) |
| `Tabs` | `src/components/ui/Tabs.tsx` | Đạt chuẩn WAI-ARIA `tablist`/`tab`, hỗ trợ điều hướng mũi tên trái/phải, `Home`/`End`, đếm số `count` |
| `Modal` | `src/components/ui/Modal.tsx` | Dialog có khóa tiêu điểm, đóng bằng `Escape` và bấm nền |
| `ConfirmDialog` | `src/components/ui/ConfirmDialog.tsx` | Hộp thoại xác nhận bắt buộc trước hành động nguy hiểm (khóa tài khoản, xóa/đặt lại tiến độ, tạm dừng AI provider) |
| `Dropdown` | `src/components/ui/Dropdown.tsx` | Menu thả xuống hỗ trợ bàn phím (`ArrowDown`, `ArrowUp`, `Escape`), đóng khi bấm ngoài |
| `Tooltip` | `src/components/ui/Tooltip.tsx` | Chú giải ngắn hỗ trợ hover và focus bàn phím |
| `Toast` | `src/components/ui/Toast.tsx` | Thông báo hành động không chặn thao tác (`aria-live="polite"`) |
| `Breadcrumbs` | `src/components/ui/Breadcrumbs.tsx` | Điều hướng phân cấp `<nav aria-label="Breadcrumb">` nhất quán |
| `PageHeader` | `src/components/ui/PageHeader.tsx` | Khối tiêu đề trang chuẩn: tiêu đề, mô tả chức năng và hành động chính |
| `ProgressBar` | `src/components/ui/ProgressBar.tsx` | Thanh tiến độ gắn `role="progressbar"` và giá trị phần trăm thực |
| `Skeleton` / `PageSkeleton` | `src/components/ui/Skeleton.tsx` | Trạng thái tải mềm, không gây giật bố cục (CLS thấp) |
| `EmptyState` | `src/components/ui/EmptyState.tsx` | Trạng thái trống rõ ràng, có hành động kế tiếp cụ thể |

---

## 4. Hệ thống Bố cục Thống nhất (`src/components/layout/Layouts.tsx`)

| Layout | Phạm vi sử dụng | Đặc trưng |
| :--- | :--- | :--- |
| `PublicLayout` | `/gioi-thieu`, `/bang-gia`, `/huong-dan`, `/dieu-khoan` | Header 3 vùng (Logo · 4 mục điều hướng · CTA Đăng nhập/Bắt đầu), Footer 4 cột |
| `StudentLayout` | `/`, `/hoc`, `/tu-dien`, `/flashcard`, `/shadowing`, `/van-hoc`, `/luyen-tap`, `/ho-so`, `/cai-dat` | Breadcrumbs + khung nội dung chuẩn hóa bên trong AppShell |
| `TeacherLayout` | `/giao-vien`, `/giao-vien/soan-bai` | Không gian làm việc giáo viên có Breadcrumbs và phân vùng hành động lớp |
| `AdminLayout` | `/admin` | Bố cục bảo mật cho Super Admin, tách biệt rõ cảnh báo phân quyền |
| `AuthLayout` | `/dang-nhap` | Thẻ xác thực gọn gàng, tập trung hoàn toàn vào bước đăng nhập / tham gia lớp |

---

## 5. Khả năng tiếp cận & Chuyển động (Accessibility & Reduced Motion)

- Liên kết `Bỏ qua tới nội dung chính` (`#studio`) đặt ở đầu cây DOM.
- Mọi nút chỉ có biểu tượng đều có `aria-label` tiếng Việt rõ nghĩa.
- Tôn trọng `prefers-reduced-motion: reduce` trong CSS để tắt chuyển động mạnh khi người dùng bật chế độ giảm chuyển động trên hệ điều hành.
- Kiểm tra trên cả Desktop (`1440×900`) và Mobile (`390×844`) đảm bảo không tràn ngang (`scrollWidth <= innerWidth`).
