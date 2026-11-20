# Báo cáo Hiệu năng & Tối ưu Bundle (`PERFORMANCE_FINAL_REPORT`)

## 1. Số liệu Đóng gói Thực tế (Production Build `vite v8.3.5` + `esbuild`)

Đo trực tiếp từ lệnh `npm run build` (`vite build && npm run build:server`):

- **Thời gian build Frontend**: `3.45s` (`1880` modules).
- **Thời gian build Backend**: `49ms` (`dist-server/server.js`: `674.9 kB`).
- **PWA Workbox Precache**: `189 entries` (`4025.95 KiB` bao gồm toàn bộ từ điển offline, nét chữ Hán và minh họa cục bộ SVG).

### Bảng kích thước các chunk trọng yếu

| Chunk | Kích thước Minified | Kích thước Gzip | Chiến lược tải |
| :--- | :---: | :---: | :--- |
| `index.css` | `208.69 kB` | `33.92 kB` | Tải đầu trang (design tokens + Tailwind v4) |
| `index.js` (App shell chính) | `334.23 kB` | `92.16 kB` | Tải đầu trang |
| `vendor-react.js` | `399.33 kB` | `121.13 kB` | Vendor tách riêng (cache dài hạn) |
| `vendor-router.js` | `38.91 kB` | `13.94 kB` | Vendor tách riêng |
| `vendor-icons.js` | `46.72 kB` | `15.38 kB` | Vendor tách riêng |
| `vendor-firebase-core.js` | `171.79 kB` | `55.11 kB` | Tải khi xác thực / đồng bộ |
| `vendor-firebase-firestore.js` | `415.93 kB` | `121.56 kB` | Tải khi đồng bộ đám mây |
| `PublicLandingPage.js` (mới) | `32.18 kB` | `6.67 kB` | **Lazy-loaded** chỉ khi vào `/gioi-thieu` |
| `LegalAndGuidePages.js` (mới) | `18.02 kB` | `4.62 kB` | **Lazy-loaded** chỉ khi vào `/bang-gia`, `/huong-dan`, `/dieu-khoan` |
| `LiteratureAndGrammarBrowser.js` (mới) | `23.41 kB` | `7.04 kB` | **Lazy-loaded** chỉ khi vào `/van-hoc` |
| `SuperAdminConsole.js` (mới) | `16.30 kB` | `4.48 kB` | **Lazy-loaded** chỉ khi vào `/admin` |
| `ProfileSettingsPage.js` (mới) | `11.58 kB` | `3.80 kB` | **Lazy-loaded** chỉ khi vào `/ho-so`, `/cai-dat` |
| `hsk-dictionary.js` & `dictionaryWorker.js` | `1,206.58 kB` / `1,213.10 kB` | `496.76 kB` | **Web Worker + Lazy-loaded** khi tra từ, không chặn luồng chính (main thread) |

---

## 2. Kiến trúc Hiệu năng Đang Áp dụng

1. **Code-Splitting theo từng tuyến (`React.lazy` + `Suspense` + `LazyErrorBoundary`)**: Toàn bộ các phân hệ mới (`/gioi-thieu`, `/bang-gia`, `/van-hoc`, `/ho-so`, `/admin`) chỉ tăng **0 kB** lên luồng khởi chạy ban đầu của trang học chính nhờ nạp lười theo route.
2. **Đưa tìm kiếm từ điển 10.969+ từ sang Web Worker (`dictionaryWorker`)**: Tránh đóng băng giao diện trên điện thoại cấu hình thấp khi gõ tìm kiếm liên tục.
3. **Động cơ gợi ý thuần xác định trên `/` (`learningRecommendationEngine.ts`)**: Dùng `useMemo` tính toán trong `< 1ms`, không gây cuộc gọi API dư thừa khi mở bảng điều khiển.
4. **Hỗ trợ Reduced Motion & Không dùng thư viện nặng thừa**: Tôn trọng `prefers-reduced-motion: reduce`, dùng minh họa SVG cục bộ trong `/public/illustrations/*.svg` thay vì ảnh ngoài kích thước lớn.
5. **Dọn dẹp sự kiện & listener đầy đủ**: Mọi `window.addEventListener`, bộ đếm thời gian và Firestore listener đều có hàm cleanup trong `useEffect`.

---

## 3. Hạng mục tối ưu tiếp theo & Đo đạc Production

- **Lighthouse thực tế chưa đo trên môi trường HTTPS công khai**: Sau khi triển khai lên Cloud Run / Vercel, cần chạy Lighthouse CLI trên các trang `/gioi-thieu`, `/`, `/tu-dien` ở cấu hình Mobile 4G để ghi nhận số đo LCP, INP, CLS thực tế.
- **Tối ưu sâu chunk `hsk-dictionary`**: Có thể tách kho từ vựng theo từng cấp HSK 1–6 (JSON động tải theo cấp + cache IndexedDB) ở phiên bản kế tiếp nếu muốn giảm dung lượng precache PWA ban đầu xuống dưới 2 MiB.
