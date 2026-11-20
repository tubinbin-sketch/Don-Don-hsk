# KIỂM TOÁN HIỆU NĂNG & BUNDLE — DON DON HSK (PERFORMANCE AUDIT)

Tài liệu dựa hoàn toàn trên kết quả đo thực tế của `vite build` (Rolldown), Workbox PWA (`dist/sw.js`) và `esbuild` (`dist-server/server.js`) trước và sau vòng tối ưu **V9**.

---

## 1. Bảng số liệu Bundle thực đo (Sau vòng tối ưu V9)

| Tài nguyên / Chunk | Kích thước Raw | Kích thước Gzip | Chiến lược tải | Đánh giá |
| :--- | :---: | :---: | :--- | :---: |
| `dist/index.html` | `3,22 kB` | `1,03 kB` | Initial | Tốt |
| `dist/assets/index-*.css` | `205,83 kB` | `33,58 kB` | Initial | **Cần tối ưu** (file CSS gốc 2.741 dòng) |
| `dist/assets/index-*.js` | **`284,88 kB`** *(trước: `313,47 kB`)* | **`79,96 kB`** *(trước: `88,82 kB`)* | Initial | Đã giảm `-8,86 kB` gzip ở V9; vẫn còn nặng do `HomeDashboard` + `App.tsx` |
| `dist/assets/vendor-react-*.js` | `399,33 kB` | `121,13 kB` | Initial | Ổn (React 19 + ReactDOM) |
| `dist/assets/vendor-misc-*.js` | `293,16 kB` | `144,91 kB` | Initial/Shared | **Nặng** (`pinyin-pro` + `motion` gộp chung) |
| `dist/assets/hsk-engine-*.js` | `271,05 kB` | `89,11 kB` | Initial/Shared | **Nặng** (`chineseEngine.ts` 4.352 dòng kéo dữ liệu từ điển nội bộ vào tải đầu) |
| `dist/assets/vendor-icons-*.js` | `45,28 kB` | `15,07 kB` | Initial | Tốt |
| `dist/assets/vendor-router-*.js` | `38,91 kB` | `13,94 kB` | Initial | Tốt |
| `dist/assets/firebase-*.js` | `28,55 kB` | `9,14 kB` | Lazy (`loadFirebase`) | **V9 đã tách khỏi `HomeDashboard`** |
| `dist/assets/vendor-firebase-core-*.js` | `171,79 kB` | `55,11 kB` | Lazy | Tốt khi tách triệt để |
| `dist/assets/vendor-firebase-firestore-*.js` | `415,93 kB` | `121,56 kB` | Lazy | Cần bỏ static import ở 3 component còn lại |
| `dist/assets/ShadowingStudio-*.js` | `285,02 kB` | `83,01 kB` | Lazy route | **Nặng** (gộp cả `YouTubeOpenQuizHub` + engine 3.040 dòng) |
| `dist/assets/DictionaryStudio-*.js` | `184,22 kB` | `50,13 kB` | Lazy route | Khá ổn |
| `dist/assets/SlideDeckStudio-*.js` | `163,77 kB` | `35,12 kB` | Lazy route | Nên tách Teacher Studio khỏi Student Lesson |
| `dist/assets/HskPracticeHub-*.js` | `134,26 kB` | `36,11 kB` | Lazy route | Ổn |
| `dist/assets/hsk-dictionary-*.js` | `1.206,58 kB` | `496,76 kB` | Lazy + `CacheFirst` | Không nằm trong precache |
| `dist/assets/dictionaryWorker-*.js` | `1.213,10 kB` | — | Lazy Worker + `CacheFirst` | **V9 đã gỡ khỏi precache (-1,18 MB cài PWA)** |
| **Workbox Precache (`dist/sw.js`)** | **`3.860,92 KiB`** *(trước: `5.045,24 KiB`)* | — | Install SW | **Giảm 23,5% ở V9**; mục tiêu tiếp theo `< 1.800 KiB` |
| **Server Bundle (`dist-server/server.js`)** | `609,3 kB` | — | Node ESM (`64ms` build) | Rất nhanh, cold start thấp |

---

## 2. 6 điểm nghẽn hiệu năng lớn nhất cần giải quyết ở lộ trình tiếp theo

### 2.1. Tải ban đầu (First Load JS) trên `/` vẫn khoảng ~460 kB gzip
- Tổng tải ban đầu bao gồm `index-*.js` (`79,96 kB`) + `vendor-react` (`121,13 kB`) + `vendor-misc` (`144,91 kB`) + `hsk-engine` (`89,11 kB`) + `vendor-router` + `vendor-icons` + `index.css` (`33,58 kB`).
- **Nguyên nhân gốc**:
  1. `App.tsx` import trực tiếp `chineseEngine.ts` (4.352 dòng) và `chineseData.ts`, kéo cả `hsk-engine` (`89,11 kB` gzip) và `pinyin-pro` (`vendor-misc`) vào trang chủ `/` dù người dùng chỉ xem Dashboard.
  2. `motion` (Framer Motion) bị gộp vào `vendor-misc` (`144,91 kB` gzip) cho các hiệu ứng chuyển cảnh đơn giản vốn đã có CSS animation trong `src/index.css`.

### 2.2. Trùng lặp 100% kho từ điển HSK (`1,21 MB × 2 = 2,42 MB`)
- Hiện tại `hsk-dictionary-*.js` (`1,21 MB`) và `dictionaryWorker-*.js` (`1,21 MB`) đều đóng gói lại `hskDictionary.json`.
- **Giải pháp mục tiêu**: Chuyển toàn bộ tra cứu sang mô hình 1 nguồn dữ liệu duy nhất — Worker đọc shard từ `public/dict/v2/` + cache IndexedDB (`lexiconDb.ts`), main thread chỉ gửi truy vấn qua `postMessage` và không import trực tiếp `hskDictionary.json`.

### 2.3. Cảnh báo static import `src/firebase.ts` còn ở 3 lazy chunk
- V9 đã loại bỏ static import khỏi `HomeDashboard.tsx` (tải đầu `/`). Tuy nhiên `AuthModal.tsx`, `ClassroomManager.tsx` và `StudentAssignmentArena.tsx` vẫn import tĩnh `../firebase`, khiến bundler phải chia sẻ chunk Firebase giữa các route đó thay vì đồng nhất qua `loadFirebase()`.

### 2.4. Dung lượng Workbox Precache vẫn còn `3,86 MB` (183 mục)
- Dù đã giảm `1,18 MB` ở V9, Service Worker vẫn precache toàn bộ các chunk route ít dùng (như `ShadowingStudio`, `LiveTeachingToolkit`, `ClassroomManager`, `SlideIllustration`, và `63` ảnh SVG minh họa) ngay trong lần đầu mở app.
- **Giải pháp mục tiêu**: Chỉ precache App Shell (`index.html`, `index.css`, `index.js`, `vendor-react`, `vendor-router`, icons PWA); chuyển toàn bộ route chunks và `/illustrations/*.svg` sang chiến lược `StaleWhileRevalidate` để precache cài đặt xuống dưới **`1,2 MB`**.

### 2.5. Re-render rộng từ `App.tsx` (1.855 dòng)
- `App.tsx` giữ cả `slides`, `activeSlideIndex`, `userProfile`, `classroomStudentCount` và truyền props sâu xuống nhiều nhánh; mỗi lần đổi 1 slide hoặc đánh dấu "đã thuộc" đều kích hoạt re-render toàn bộ cây `AppShell`.
- **Giải pháp mục tiêu**: Tách thành các Store độc lập theo miền (`AuthStore`, `DeckStore`, `ProgressStore`, `ClassroomStore`) bằng React Context phân mảnh hoặc Zustand nhẹ (`< 2 kB`).

### 2.6. Hiệu năng Backend & Chi phí Firestore trên Vercel Serverless
- Trên Vercel Serverless, mỗi cold start khởi tạo lại bộ nhớ RAM L1 (`api_general` rate limit và `videoLessonMemoryCache`). Việc chuyển `videoLessonMemoryCache` và cache đọc lớp học sang lớp cache TTL gọn (hoặc Upstash Redis khi lên quy mô SaaS) sẽ giúp giảm đáng kể số lượt đọc Firestore và độ trễ API.
