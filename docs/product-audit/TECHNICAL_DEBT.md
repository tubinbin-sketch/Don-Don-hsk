# KIỂM TOÁN NỢ KỸ THUẬT — DON DON HSK (TECHNICAL DEBT)

Tài liệu liệt kê toàn bộ nợ kỹ thuật thực tế trong mã nguồn (`100.016` dòng), đánh giá chi phí lãi suất bảo trì (maintenance drag), rủi ro khi mở rộng và kế hoạch trả nợ theo thứ tự ưu tiên.

---

## 1. Bảng phân loại 12 khoản nợ kỹ thuật chính

| Mã | Loại nợ | Vị trí mã nguồn thực tế | Mức độ | Tác động thực tế | Hướng xử lý đề xuất |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **TD-01** | God File / Monolith Utility | `src/utils/chineseEngine.ts` (`4.352` dòng) | **P0** | Kéo `hsk-engine` (`89,11 kB` gzip) vào tải đầu `/`; trộn từ điển tĩnh, hàm Pinyin, API client và auth header trong 1 file. | Tách thành 4 module: `apiClient.ts`, `pinyinHelpers.ts`, `slideFactory.ts`, `fallbackVocab.ts` (lazy). |
| **TD-02** | God Component (Video Hub) | `src/components/video/YouTubeOpenQuizHub.tsx` (`3.048` dòng) & `don_don_hsk_youtube_openquiz_engine.ts` (`3.040` dòng) | **P0** | Khó sửa 1 chế độ (Cloze/Dictation/Shorts) mà không làm vỡ chế độ khác; `ShadowingStudio` chunk nặng `285 kB`. | Tách `CURATED_OPENQUIZ_LESSONS` thành JSON lazy; tách 5 sub-component: `VideoPlayerStage`, `SubtitleSyncPanel`, `DictationClozePanel`, `ShortsFeed`, `CustomTranscriptDrawer`. |
| **TD-03** | Trộn 2 vai trò Student & Teacher | `src/components/SlideDeckStudio.tsx` (`3.016` dòng) | **P1** | Học viên phải tải cả code soạn bài giảng giáo viên; logic rẽ nhánh `roleMode === 'teacher'` chằng chịt. | Tách hẳn `StudentLessonView` và `TeacherDeckEditor` dùng chung `VocabCardPresenter`. |
| **TD-04** | Backend Monolith Service | `server/services/storeAndGradingService.ts` (`2.483` dòng) | **P1** | Gộp Firebase Admin init, Firestore Adapter, In-Memory Test Adapter, Transactions và Grading Engine trong 1 file. | Tách thành `firebaseAdmin.ts`, `firestoreAdapter.ts`, `inMemoryAdapter.ts`, `gradingEngine.ts`. |
| **TD-05** | Monolith DAL Client | `src/firebase.ts` (`2.022` dòng) + static imports tại `AuthModal`, `ClassroomManager`, `StudentAssignmentArena` | **P1** | Mọi thay đổi Firestore/Auth đều tập trung 1 file lớn; 3 component vẫn import tĩnh `../firebase`. | Tách thành `firebase/init.ts`, `firebase/auth.ts`, `firebase/classroomApi.ts`, `firebase/srsSync.ts` và thống nhất đi qua `loadFirebase()`. |
| **TD-06** | Đa nguồn trạng thái (4 lớp) | `App.tsx` (`1.855` dòng) + `AppStoreContext` + `localStorage` + `CustomEvent` + Firestore `onSnapshot` | **P1** | Re-render rộng khi đổi slide/trạng thái học; dễ lệch dữ liệu giữa tab hoặc giữa local với Firestore. | Chuẩn hóa 1 lớp Store phân mảnh theo miền (`Auth`, `Deck`, `SrsProgress`, `Classroom`) kèm bộ đồng bộ 2 chiều duy nhất. |
| **TD-07** | Trùng lặp dữ liệu từ điển `2× 1,21 MB` | `src/data/dictionary/hskDictionary.json` bị đóng gói vào cả `hsk-dictionary-*.js` và `dictionaryWorker-*.js` | **P1** | Tăng gấp đôi băng thông tải từ điển lần đầu (`2,42 MB` raw). | Gom về 1 nguồn duy nhất: Worker đọc từ `/dict/v2/` + IndexedDB `lexiconDb.ts`. |
| **TD-08** | Mã bán dư thừa & 2 hub Luyện tập | `src/utils/selfPracticeTest.ts`, `HskPracticeHub.tsx` vs `PracticeStudio.tsx` | **P2** | `selfPracticeTest.ts` còn hàm không dùng sau khi `/bai-tap` chỉ hiện bài giáo viên giao; 2 trang `/luyen-tap` có UX rời rạc. | Dọn hàm dư trong `selfPracticeTest.ts`; hợp nhất lộ trình `/luyen-tap`. |
| **TD-09** | CSS toàn cục quá lớn + màu cứng lẻ | `src/index.css` (`2.741` dòng / `205,83 kB` raw) + `emerald-*`/`rose-*` rải rác | **P2** | Khó kiểm soát độ tương phản trên cả 5 theme; CSS tải đầu lớn (`33,58 kB` gzip). | Tách `tokens.css`, `animations.css`, `print-a4.css`; chạy lại codemod chuẩn hóa màu trạng thái. |
| **TD-10** | Lệch `firebase-blueprint.json` vs `firestore.rules` | `UserSrsRecord` trong `firebase-blueprint.json` vs `firestore.rules:346` | **P2** | Gây hiểu nhầm cho kỹ sư mới khi mở rộng tính năng SRS. | Đồng bộ `firebase-blueprint.json` khớp 100% với `firestore.rules`. |
| **TD-11** | Lockfile & CI Audit Gap | Repo dùng `bun.lock`, không có `package-lock.json` (`npm audit` lỗi `ENOLOCK`); `test:rules` chạy local mirror khi thiếu Java Emulator | **P1** | Không phát hiện tự động CVE dependency và lỗi CEL thực tế của Firestore Rules trên CI. | Bổ sung `bun audit` + `firebase emulators:exec --only firestore "npm run test:rules"` vào `.github/workflows/ci.yml`. |
| **TD-12** | E2E Coupling với TestID dễ vỡ | `scripts/e2e-browser-flows.mjs` (`659` dòng nối tiếp 1 hàm lớn) | **P2** | 1 bước UI đổi nút làm dừng cả kịch bản 659 dòng (như đã thấy ở V9 với 3 testid đổi tên). | Tách thành các spec độc lập theo phân hệ (`auth.spec`, `srs.spec`, `assignment.spec`, `video.spec`, `lesson.spec`) bằng Playwright Test runner. |

---

## 2. Nguyên tắc trả nợ an toàn (Strangler Fig Pattern)

- **Không viết lại từ đầu (No Big Bang Rewrite)**: Ứng dụng đang có 299 unit test + 4 luồng E2E chạy thật — giữ xanh toàn bộ test sau mỗi PR nhỏ.
- **Tách dữ liệu tĩnh trước, tách logic sau**: Đẩy `CURATED_OPENQUIZ_LESSONS` và dữ liệu từ điển fallback ra JSON lười trước để giảm ngay bundle size mà không đổi hành vi.
- **Khóa biên giao diện (Contract First)**: Trước khi tách `storeAndGradingService.ts` hay `firebase.ts`, giữ nguyên barrel re-export ở file cũ để không làm vỡ bất kỳ import nào trong cùng một PR.
