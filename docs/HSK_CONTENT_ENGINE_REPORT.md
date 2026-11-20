# Báo cáo Động cơ Học liệu HSK & Văn học Trung Hoa (Prompt 05)

## 1. Chuẩn hóa mô hình dữ liệu 12 loại học liệu (`src/utils/hskContentEngine.ts`)

Hệ thống học liệu được chuẩn hóa với schema TypeScript chặt chẽ, hỗ trợ quản lý phiên bản (`version`, `updatedAt`), phân cấp HSK 1–6 và sẵn sàng mở rộng sang khung **HSK 3.0** (`hsk30Band`):

1. `vocabulary` (Từ vựng)
2. `hanzi_stroke` (Chữ Hán & thứ tự nét)
3. `grammar` (Điểm ngữ pháp chuẩn hóa)
4. `dialogue` (Hội thoại)
5. `reading` (Bài đọc hiểu phân cấp)
6. `listening` (Bài luyện nghe)
7. `speaking_prompt` (Chủ đề luyện nói)
8. `writing_prompt` (Đề luyện viết)
9. `video_lesson` (Bài học qua video)
10. `literature` (Thơ văn Trung Hoa cổ điển)
11. `idiom_chengyu` (Thành ngữ `成语`)
12. `mock_exam` (Đề mô phỏng HSK)

---

## 2. Thư viện Ngữ pháp & Văn học Phạm vi Công cộng (`/van-hoc`)

Component `LiteratureAndGrammarBrowser` (`src/components/content/LiteratureAndGrammarBrowser.tsx`, chunk lazy `23.41 kB` / `7.04 kB` gzip) mang tới hai trải nghiệm chuyên sâu:

- **Văn học & Thành ngữ Trung Hoa (Public Domain)**:
  - Các tác phẩm kinh điển hoàn toàn thuộc phạm vi công cộng (không vi phạm bản quyền): *Tĩnh Dạ Tứ* (`静夜思` — Lý Bạch), *Xuân Hiểu* (`春晓` — Mạnh Hạo Nhiên), và thành ngữ *Họa Xà Thiêm Túc* (`画蛇添足` — Chiến Quốc Sách).
  - Bật/tắt Pinyin và bản dịch tiếng Việt độc lập.
  - Phát âm từng dòng bằng TTS tiếng Trung (`speakChinese`).
  - Bấm vào từ Hán mở trực tiếp từ điển `/tu-dien?q=...` để tra cứu tức thì.
  - Kèm ghi chú văn hóa – lịch sử và câu hỏi đọc hiểu tương tác có giải thích chi tiết.
- **Ngữ pháp HSK chuẩn hóa**:
  - Công thức cấu trúc rõ ràng, ví dụ song ngữ (Hán – Pinyin – Việt), mục đối chiếu **Lỗi người Việt thường gặp** (câu sai vs câu đúng) và bài luyện tập kiểm tra ngay tại chỗ.

---

## 3. Quy trình Kiểm duyệt Nội dung & Bản nháp AI (Moderation Workflow)

`VersionedContentRepository` trong `src/utils/hskContentEngine.ts` triển khai vòng đời kiểm duyệt chặt chẽ:

`draft` → `in_review` → `published` → `archived`

- **Nguyên tắc bắt buộc cho học liệu do AI tạo** (`source === 'ai_draft'`):
  - **Cấm xuất bản trực tiếp** từ trạng thái `draft` sang `published` nếu chưa có người kiểm duyệt (`reviewedBy`) thông qua bước duyệt (`in_review` / phê duyệt rõ ràng).
  - Mỗi lần cập nhật tạo phiên bản mới có lịch sử thay đổi (`history`) giúp truy vết và khôi phục khi cần.

---

## 4. Kết quả kiểm thử (`src/utils/hskContentEngine.test.ts`)

Toàn bộ các ca kiểm thử đơn vị trong `hskContentEngine.test.ts` đều **PASS**:
- Xác nhận đủ 12 loại học liệu và hàm ánh xạ sang HSK 3.0.
- Xác nhận toàn bộ tác phẩm văn học đều có `license: 'public_domain'` và nguồn gốc rõ ràng.
- Xác nhận kho lưu trữ có phiên bản (`VersionedContentRepository`) **từ chối** xuất bản trực tiếp bản nháp AI chưa qua giáo viên/biên tập viên duyệt, và cho phép xuất bản sau khi được phê duyệt đúng quy trình.
