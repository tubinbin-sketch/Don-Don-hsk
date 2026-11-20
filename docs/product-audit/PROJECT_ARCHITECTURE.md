# KIẾN TRÚC TỔNG THỂ HỆ THỐNG — DON DON HSK (PROJECT ARCHITECTURE)

- **Phạm vi kiểm toán**: Đọc trực tiếp toàn bộ mã nguồn thực tế (`100.016` dòng mã trên `src/`, `server/`, `api/`, `scripts/`).
- **Trạng thái**: Chỉ phân tích hiện trạng và đề xuất kiến trúc mục tiêu (không tự ý sửa schema hay cài thêm thư viện).

---

## 1. Bức tranh công nghệ (Tech Stack thực tế từ `package.json`)

| Lớp | Công nghệ & Phiên bản thực tế | Vai trò |
| :--- | :--- | :--- |
| **Frontend Core** | React `19.0.1`, TypeScript `7.0.2` (`strict: true`), Vite `8.3.5` (Rolldown), React Router `7.18.5` | SPA định tuyến client-side, code-splitting theo trang & dữ liệu. |
| **Styling & Motion** | Tailwind CSS `4.3.3` (`@tailwindcss/vite`), `motion` `12.23.24`, `lucide-react` `0.546.0` | Token màu CSS (`src/index.css` — 2.741 dòng), 5 theme sáng/tối. |
| **PWA & Offline** | `vite-plugin-pwa` `2.0.0` (Workbox `generateSW`), Firestore `persistentLocalCache`, `localStorage`, IndexedDB (`lexiconDb.ts`) | Học từ vựng, từ điển, Flashcard SRS, nét viết ngoại tuyến. |
| **Backend & Hosting** | Express `4.21.2` (`server.ts`, bundle ESM `dist-server/server.js` `609,3 kB`), Vercel catch-all (`api/[...path].js`), Cloud Run (`Dockerfile`, `cloudbuild.yaml`) | Phục vụ SPA tĩnh, dữ liệu nét viết, API lớp học, chấm bài, AI proxy. |
| **Database & Auth** | Firebase Client SDK `13.1.0`, `firebase-admin` `14.5.0`, Firestore Database ID `ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7`, Firebase App Check (reCAPTCHA Enterprise) | Xác thực Google / Email / Anonymous, lưu trữ lớp học & tiến độ cá nhân. |
| **Hybrid AI Layer** | `@google/genai` `2.4.0`, `@anthropic-ai/sdk` `1.6.0`, Groq REST API (`callGroqModel`) | Trợ giảng 咚咚, làm giàu từ vựng, chấm tự luận, đọc đề HSK, YouTube OpenQuiz. |
| **Ngôn ngữ & Dữ liệu Hán** | `pinyin-pro` `3.29.5`, `hanzi-writer-data` `2.0.1`, kho từ điển `src/data/dictionary/hskDictionary.json` (`11.106` mục HSK 3.0) + `public/dict/v2/` (shards + examples + hanzi decomposition) | Chuyển đổi Pinyin theo ngữ cảnh, biến điệu, chiết tự, vẽ nét, tra ngược Việt→Trung. |
| **Kiểm thử** | `node:test` + `tsx` `4.21.0` (`299` tests), `eslint` `10.14.0` + `@firebase/eslint-plugin-security-rules`, Playwright Chromium (`scripts/e2e-browser-flows.mjs`) | Unit, API Security, Firestore Rules (local mirror), Real-Browser E2E. |

---

## 2. Bản đồ cấu trúc thư mục & Kích thước mã nguồn

### 2.1. Top 15 tệp lớn nhất (điểm nóng cần tách mô-đun)

| Tệp | Số dòng | Chức năng hiện tại | Rủi ro kiến trúc |
| :--- | :---: | :--- | :--- |
| `src/utils/chineseEngine.ts` | `4.352` | Từ điển nội bộ, Pinyin, tạo slide, gọi API AI, auth header, đánh giá câu | "God utility" pha trộn dữ liệu tĩnh + HTTP client + NLP |
| `src/components/video/YouTubeOpenQuizHub.tsx` | `3.048` | Player, Theater Overlay, Cloze, Dictation, WordSet, Shorts, Custom Transcript | Quá nhiều state lồng nhau trong 1 component |
| `src/utils/don_don_hsk_youtube_openquiz_engine.ts` | `3.040` | Parser URL/CC/LRC, SponsorBlock, kho video mẫu, dịch cục bộ | Pha trộn kho dữ liệu mẫu (~900 dòng) với parser thuần |
| `src/components/SlideDeckStudio.tsx` | `3.016` | Học từ, Chiết tự, Luyện viết, Studio soạn bài giảng giáo viên | Gộp 2 vai trò Student & Teacher trong cùng tệp lớn |
| `src/index.css` | `2.741` | Token 5 theme, animation, utility tùy biến, print A4 CSS | Khó bảo trì token, dễ chồng chéo style |
| `server/services/storeAndGradingService.ts` | `2.483` | Firebase Admin init, ServerStoreAdapter, In-Memory Test Store, Grading Engine, Transactions | Gộp lớp lưu trữ (persistence) với nghiệp vụ chấm điểm |
| `src/components/ShadowingStudio.tsx` | `2.444` | Shadowing câu, Bài đọc, Thơ Đường, Chấm âm tiết, Video tab | Pha trộn 4 chế độ học lớn |
| `src/firebase.ts` | `2.022` | Khởi tạo Firebase, App Check, toàn bộ CRUD Firestore + API client lớp học | Monolith DAL client, từng bị import tĩnh kéo vỡ code-splitting |
| `src/data/chineseData.ts` | `1.968` | Bộ bài giảng mặc định & câu ví dụ giáo viên soạn | Nặng khi biên dịch cùng code |
| `src/utils/hskStudyHelpers.ts` | `1.861` | SRS SM-2, Daily Goal, Streak, Mistake Book, tìm kiếm từ | Gộp 5 miền nghiệp vụ |
| `src/App.tsx` | `1.855` | Routing, Global Auth state, Classroom sync, Modal, Keyboard shortcuts, Layout | Quá tải điều phối toàn ứng dụng |
| `src/components/PracticeStudio.tsx` | `1.750` | Ghép câu, Trắc nghiệm, HSKK 60s, Luyện tốc độ | Gộp nhiều chế độ luyện tập |
| `src/components/LiveTeachingToolkit.tsx` | `1.749` | Công cụ dạy trực tiếp trên lớp (vòng quay, bảng viết, timer) | Nặng, tách rời khỏi ClassroomManager |
| `server/routes/youtubeRoutes.ts` | `1.699` | 5 route YouTube/Social + scraping metadata + LRCLIB + Gemini batch | Gộp HTTP routing + scraping + AI orchestration |
| `server/routes/hanziAndAiRoutes.ts` | `1.292` | 12 route sức khỏe/nét chữ/AI + bộ gọi Gemini/Anthropic/Groq | Gộp provider adapter với route controller |

---

## 3. Kiến trúc Frontend (Routing, State & Data Flow)

### 3.1. Bản đồ định tuyến (`src/App.tsx`)
- **Học viên (Public / Self-study / Enrolled)**:
  - `/` (`HomeDashboard` — tải ngay, không cần lazy)
  - `/hoc` (`SlideDeckStudio` mode học viên), `/viet-chu` (`WritingStudioPage`)
  - `/flashcard` (`FlashcardStudio` — SRS + Sổ tay từ khó)
  - `/tu-dien` (`DictionaryStudio` — Từ điển v2 lazy shards + Web Worker + bộ thủ + ngữ pháp + phân tích đoạn văn)
  - `/shadowing` (`ShadowingStudio` — câu, bài đọc, thơ Đường, Video Hub YouTube/Douyin/Xiaohongshu)
  - `/luyen-tap` & 8 route con (`HskPracticeHub` — kệ sách HSK 1–6, kỹ năng, đề thi, đề cá nhân) + `/luyen-tap/:tab` (`PracticeStudio` — HSKK 60s, ghép câu)
  - `/bai-tap`, `/bai-tap/:id` (`StudentAssignmentArena` — chỉ hiện bài giáo viên giao), `/bang-xep-hang` → redirect `/bai-tap/leaderboard`
  - `/dang-nhap` (`AuthModal` standalone), `/chinh-sach-rieng-tu` (`PrivacyPolicyPage`)
- **Giáo viên (Protected by `teacherLocked` gate + server RBAC)**:
  - `/giao-vien` → redirect `/giao-vien/lop/:classId`
  - `/giao-vien/lop/:classId` (`ClassroomManager` — lớp học, mã tham gia, slot học viên, giao bài, sổ điểm & duyệt chấm AI)
  - `/giao-vien/soan-bai` (`SlideDeckStudio` mode giáo viên)

### 3.2. Kiến trúc quản lý trạng thái (State Management — Điểm nghẽn hiện tại)
Hệ thống hiện vận hành **4 cơ chế trạng thái song song**, không có Single Source of Truth:
1. **React Local State tập trung trong `App.tsx`** (`slides`, `userProfile`, `activeSlideIndex`, `classroomStudentCount`, modal states).
2. **`AppStoreContext` (`src/context/AppStoreContext.tsx`)**: Điều phối ngăn Trợ giảng 咚咚 (`binbinIsOpen`, `binbinDisplayMode`, `askBinBinQuestion`) và một phần trạng thái dùng chung.
3. **`localStorage` + `window.CustomEvent` Bus** (`hanu_srs_updated`, `hanu_daily_progress_updated`, `DAILY_QUESTS_EVENT`, `hanu_active_assignment_v2`, `hanu_ui_theme`).
4. **Cloud Firestore `onSnapshot` & IndexedDB (`src/services/lexiconDb.ts`)**: Đồng bộ lớp học, bài tập, tiến độ SRS, Daily Quests và cache từ điển v2.

> **Nhận định kiến trúc**: Cơ chế sự kiện `CustomEvent` + `localStorage` hoạt động ổn định cho chế độ tự học offline, nhưng khi mở rộng đa thiết bị / đa lớp học sẽ dễ sinh race condition khi merge dữ liệu local với Firestore.

---

## 4. Kiến trúc Backend (`server.ts` & `server/`)

Toàn bộ API đi qua 1 Express app duy nhất (chạy qua `node dist-server/server.js` trên Cloud Run hoặc bọc bởi `api/[...path].js` trên Vercel Serverless):

- **4 nhóm route (`24` endpoints)**:
  1. `server/routes/hanziAndAiRoutes.ts` (`12` routes): `/healthz`, `/api/public-config`, `/api/client-errors`, `/api/hanzi/char/:char`, `/api/hanzi/enrich`, `/api/hanzi/suggest`, `/api/binbin/chat`, `/api/ai/translate-analyze`, `/api/ai/grade-writing`, `/api/ai/grade-assignment`, `/api/ai/mnemonic`, `/api/ai/shadowing-passage`.
  2. `server/routes/classroomRoutes.ts` (`5` routes): `/api/teachers/bootstrap`, `/api/classes/join`, `/api/classes/:classId/students/:studentCode/reset-slot`, `/api/assignments/start`, `/api/submissions`.
  3. `server/routes/youtubeRoutes.ts` (`5` routes): `GET /api/youtube/lesson`, `POST /api/ai/generate-video-script`, `GET/POST /api/video/extract-social`, `GET /api/youtube/feed`, `POST /api/youtube/ai-speaking-eval`.
  4. `server/routes/hskExamRoutes.ts` (`3` routes): `HSK_ANALYZE_PATH`, `HSK_UPLOAD_START_PATH`, `HSK_UPLOAD_CHUNK_PATH` (tải file đề HSK phân mảnh >1 MB + Gemini File API).
- **Lớp trung gian (`server/middleware/authAndRateLimitMiddleware.ts` — 1.030 dòng)**:
  - `apiRateLimiter` (RAM L1 trên `/api`), `checkSharedRateLimit` (Firestore L2 HMAC-SHA256), `verifyFirebaseIdToken` (`checkRevoked = true`), `verifyRequestAppCheck`, `isTrustedRequestOrigin`, `protectAiRoute`, `sanitizeAiUserInput`, `sanitizeAiOutputObject`.
- **Lớp dịch vụ (`server/services/`)**:
  - `storeAndGradingService.ts` (Adapter Firestore Admin + In-Memory Test Store + Transactions nguyên tử + Grading Engine).
  - `geminiAiService.ts` (khởi tạo SDK Gemini, retry & test override).
  - `geminiFileUpload.ts` (upload file lớn & `sealToken` / `openToken` AES-256-GCM dùng chung cho niêm phong kết quả chấm AI).

---

## 5. Kiến trúc Dữ liệu (Firestore Collections)

```
firestore (databaseId: ai-studio-hanu-09644848-ee7d-4963-8297-ede951f557d7)
├── teachers/{uid}                             # Hồ sơ giảng viên (server bootstrap + owner)
├── joinCodes/{code}                           # Ánh xạ mã lớp -> classId (chỉ teacher/server)
├── classes/{classId}                          # Thông tin lớp học
│   ├── students/{studentUid | slot-*}         # Học viên & điểm tổng hợp
│   ├── studentCodeLocks/{studentCode}         # [Server-only] Khóa nguyên tử chống race condition
│   ├── decks/{deckId}                         # Bộ bài giảng từ vựng
│   ├── assignments/{assignmentId}             # Đề bài đã lọc sạch đáp án
│   ├── answerKeys/{assignmentId}              # [Teacher/Server-only] Đáp án & maxAttempts
│   ├── assignmentStarts/{assignmentId}_{uid}  # [Server-only] Mốc giờ bắt đầu làm bài
│   ├── submissions/{assignmentId}_{uid}       # [Server-write] Bài nộp + điểm chấm + aiGrading
│   └── leaderboard/{studentUid}               # [Server-write] Bảng xếp hạng công khai trong lớp
├── users/{uid}                                # [Server-write] enrolledClassIds, activeClassId
│   ├── srs/{encodedWordId}                    # Tiến độ Flashcard SRS cá nhân (owner-only)
│   ├── videoLibrary/{videoId}                 # Video đã lưu / đang luyện (owner-only)
│   ├── dailyQuests/{dateKey}                  # Chuỗi ngày học, XP, nhiệm vụ ngày (owner-only)
│   └── studyState/{docId}                     # Trạng thái học đồng bộ (owner-only)
├── videoLessons/{videoId}                     # [Server-only] Cache phụ đề song ngữ YouTube
├── aiUsage/{uid}_{YYYY-MM-DD}                 # [Server-only] Hạn mức AI ngày (+ TTL expiresAt)
├── rateLimits/{scope}_{hmac}                  # [Server-only] Rate limit đa instance (+ TTL)
├── submissionNonces/{nonceHash}               # [Server-only] Chống replay bài nộp
└── clientErrors/{id}                          # [Server-only] Log lỗi trình duyệt
```

---

## 6. Đánh giá điểm mạnh & điểm yếu kiến trúc

- **Điểm mạnh**:
  1. Thiết kế **Server-Authoritative** rất chuẩn cho nghiệp vụ lớp học (atomic slot claim, server timer, answerKeys isolation, AES-256-GCM sealed AI grading token).
  2. Lớp `ServerStoreAdapter` tách biệt giúp chạy 299 bài test cực nhanh trên in-memory store mà vẫn giữ nguyên ngữ nghĩa transaction.
  3. Khả năng **Offline-First** vượt trội nhờ từ điển sharded v2 + Web Worker + `hanzi-writer-data` self-hosted + Workbox PWA.
- **Điểm yếu cần giải quyết ở lộ trình tái cấu trúc**:
  1. **Monolith trên cả Frontend lẫn Backend**: 6 tệp > 2.400 dòng gây khó bảo trì, khó chia team và dễ kéo lỗi dây chuyền.
  2. **Đa nguồn trạng thái**: `App.tsx` + `localStorage` + `CustomEvent` + Firestore chưa có lớp Repository/Store thống nhất.
  3. **Kiến trúc Single-Tenant**: Phân quyền giáo viên phụ thuộc biến môi trường `TEACHER_EMAIL_ALLOWLIST`, chưa có thực thể `Organization / Center / Subscription / Role Matrix` để bán SaaS.
