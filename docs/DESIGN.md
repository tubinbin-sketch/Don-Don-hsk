# Giao diện Don Don HSK — hệ thống thiết kế

## Nguyên tắc
- Một lớp token duy nhất trong `src/index.css`. Component chỉ dùng tên token (`bg-surface`, `text-ink`, `border-border`, `bg-primary`…), **không viết mã màu hex**.
- Nền giấy ấm; một màu thương hiệu (cam trống `#B93C0B`) cho hành động chính và con dấu 咚; xanh dùi trống `#1D5FD1` cho viền focus; hồng mâm xôi `#B42350` cho câu sai và cảnh báo.
- Chữ Hán hiển thị bằng `font-hanzi` (Noto Serif SC), giao diện dùng Be Vietnam Pro.
- Dark mode và các theme màu chỉ là một khối biến CSS (`html[data-theme="…"]`).

## Token màu
| Token | Dùng cho |
|---|---|
| `canvas` | nền trang |
| `surface` / `surface-2` | thẻ, panel / nền phụ, ô nhập |
| `ink` / `ink-muted` / `ink-subtle` | chữ chính / phụ / mờ |
| `border` / `border-strong` | viền thường / viền nút phụ |
| `primary`, `primary-hover`, `primary-soft`, `on-primary` | nút chính, trạng thái đang chọn |
| `inverse`, `inverse-hover` | nút/khối tối (chữ trắng) |
| `accent`, `accent-soft` | đỏ son: con dấu, lỗi, cảnh báo |
| `gold`, `highlight`, `on-highlight` | nhãn hổ phách, sao, chuỗi ngày học |
| `success`, `warning`, `danger` | trạng thái |

## Bố cục
- Máy tính (≥1024px): sidebar trái 256px + thanh trên 64px, nội dung tối đa 1320px.
- Điện thoại: thanh trên 56px + thanh tab dưới đáy (5 mục, đổi theo vai trò).
- Thành phần khung nằm ở `src/components/layout/AppShell.tsx`; trang tổng quan ở `src/components/HomeDashboard.tsx`.

## Theme
`halora-sage` (Cam trống, mặc định), `warm-crimson` (Xanh dùi trống), `minimal-ink` (Thủy mặc), `classic-amber` (Lá trà), `moon-night` (Tối). Lựa chọn được lưu ở `localStorage['hanu_ui_theme']`; lần đầu tự theo chế độ sáng/tối của hệ điều hành.

## Script chuyển đổi
`scripts/codemod-design-tokens.py` đã chuyển các mã màu cũ sang token. Chạy lại an toàn (idempotent) nếu có code mới còn dùng màu hex cũ:
```
python3 scripts/codemod-design-tokens.py src
```

## Chuyển động (animation)
- Một đường cong `--ease-out` và ba thời lượng: `--dur-fast` 120ms (phản hồi bấm), `--dur-base` 200ms (menu, bong bóng chat), `--dur-slow` 320ms (hộp thoại, lật thẻ).
- Lớp có sẵn: `animate-pop-in` (menu/popover), `animate-backdrop-in` + `animate-sheet-in` (hộp thoại), `animate-toast-in`, `animate-flip-in` (flashcard, kèm `flip-scene`), `animate-rise-in` + biến `--stagger` (trang Tổng quan), `skeleton` (khung chờ tải), `typing-dots` (咚咚 đang trả lời).
- Chuyển trang: nội dung `<main>` mờ dần lên bằng Web Animations API, không remount trang.
- Đổi theme: thêm lớp `theme-transition` ~350ms để màu chuyển dịu.
- Tất cả tự tắt khi người dùng bật "giảm chuyển động" (`prefers-reduced-motion`).
