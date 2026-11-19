# Nguồn dữ liệu từ điển & Giấy phép mở

Dự án **汉萌羊 HSK (Don-Don HSK)** sử dụng hoàn toàn các nguồn dữ liệu từ điển mã nguồn mở, đã kiểm tra trực tiếp file `LICENSE` / header giấy phép trước khi tích hợp. **Không cào, không sao chép dữ liệu từ bất kỳ trang từ điển đóng nào.**

## 1. Bảng nguồn dữ liệu đã xác minh

| Nguồn | Phiên bản / Commit | Ngày phát hành | Dùng cho | Giấy phép |
|---|---|---|---|---|
| [ph0ngp/CVDICT](https://github.com/ph0ngp/CVDICT) | `v1.0.1` · commit `c379d909e308343a247e51619f7839a2060a271c` | `2024-12-02` | Nghĩa tiếng Việt (~122.591 mục, dịch từ CC-CEDICT) | **CC BY-SA 4.0** (khai báo trong `README.md` và header `CVDICT.u8`) |
| [MDBG CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | `v1.0` (`cedict_1_0_ts_utf-8_mdbg.txt.gz`) | `2026-11-19` | Nghĩa tiếng Anh (~125.446 mục), lượng từ (`CL:`), biến thể / xem thêm (`see also`), kế thừa CEDICT © 1997, 1998 Paul Andrew Denisowski | **CC BY-SA 4.0** (khai báo trong header file) |
| [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) | commit `7ac65bf1a6387d35f1ade478906172a19311c7f9` | `2026-03-23` | Cấp HSK 2.0 (1–6), HSK 3.0 (1–9), chữ phồn thể, pinyin, từ loại, bộ thủ, tần suất | **MIT** (file `LICENSE`) |
| [ph0ngp/hanviet-pinyin-wordlist](https://github.com/ph0ngp/hanviet-pinyin-wordlist) | commit `b9923df92c8b55f013001390e37cddd35e986dc1` | `2024-12-02` | Âm Hán Việt theo từng chữ phồn thể khớp âm tiết pinyin | **MIT** (file `LICENSE`) |
| [Tatoeba](https://tatoeba.org/) (`downloads.tatoeba.org`) | export `2026-11-14` (`cmn_sentences`, `vie_sentences`, `cmn-vie_links`, `cmn-eng_links`, `vie-eng_links`, `cmn_transcriptions`) | `2026-11-14` | 3.674 cặp câu ví dụ song ngữ Trung – Việt (kèm mã câu gốc `cmnId`, `vieId`, phiên âm Pinyin và liên kết về `tatoeba.org`) | **CC BY 2.0 FR** (`https://creativecommons.org/licenses/by/2.0/fr/`) |
| [skishore/makemeahanzi](https://github.com/skishore/makemeahanzi) (`dictionary.txt`) | commit `bddc96d41bef78427ed0e034e9f7e31d71fd1b92` | `2026-03-08` | 9.574 chữ Hán & 293 bộ thủ: chiết tự IDS, bộ thủ chính, tổng số nét chuẩn, Lục thư (dẫn xuất từ Unicode Unihan & CJKlib; KHÔNG dùng `graphics.txt`) | **GNU LGPL-3.0-or-later** (file `COPYING` & `LGPL`) |

## 2. Quy định phân phối & Ghi công

- Dữ liệu dẫn xuất từ **CVDICT** và **CC-CEDICT** (cả kho HSK gọn `src/data/dictionary/hskDictionary.json` và kho mở rộng `public/dict/v2/`) được phát hành lại theo cùng giấy phép **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)** (`https://creativecommons.org/licenses/by-sa/4.0/`).
- Câu ví dụ song ngữ dẫn xuất từ **Tatoeba** (`public/dict/v2/examples/`) tuân thủ giấy phép **CC BY 2.0 FR**, luôn lưu giữ mã câu gốc và hiển thị liên kết trực tiếp về `https://tatoeba.org/en/sentences/show/<cmnId>` trên giao diện thẻ chi tiết từ.
- Dữ liệu chiết tự, bộ thủ và tổng số nét dẫn xuất từ **Make Me a Hanzi** (`dictionary.txt`, `public/dict/v2/hanzi/`) tuân thủ **GNU LGPL-3.0-or-later** (không sử dụng `kVietnamese` của Unihan làm âm Hán Việt để tránh lẫn âm Nôm).
- Thư viện Ngữ pháp HSK 1–6 (`src/data/grammarLibrary.ts` — 42 cấu trúc trọng tâm) được biên soạn gốc bằng tiếng Việt cho dự án 汉萌羊 HSK.
- Ứng dụng ghi công rõ ràng ngay trên giao diện trang Từ điển (`DictionaryStudio`).
- Từ vựng trong bài học (`src/data/chineseData.ts`) do giáo viên tự soạn luôn được ưu tiên hiển thị lên đầu khi trùng khớp.

## 3. Cấu trúc dữ liệu & Cách tạo lại

1. **Kho HSK gọn offline** (`src/data/dictionary/hskDictionary.json` — 10.969 mục HSK 3.0):
   ```bash
   python3 scripts/build-dictionary-data.py complete.min.json CVDICT.u8 hanviet.csv \
     src/data/dictionary/hskDictionary.json
   ```

2. **Kho Từ điển lớn v2 tải lười** (`public/dict/v2/` — 127.296 mục từ hợp nhất theo khóa ổn định `wordId = "${giản thể}|${pinyin số}"`, phân mảnh `< 100 KB` gzip mỗi file, kèm chỉ mục chữ Hán, Pinyin, Hán Việt, tra ngược Việt→Trung và Anh→Trung):
   ```bash
   python3 scripts/build-dictionary-v2.py complete.min.json CVDICT.u8 cedict_ts.u8 hanviet.csv \
     public/dict/v2
   ```

3. **Kho Câu ví dụ song ngữ Tatoeba** (`public/dict/v2/examples/` — 3.674 cặp câu Trung–Việt, chỉ mục 6.282 từ/chữ Hán, phân mảnh `<= 10 KB` gzip mỗi file):
   ```bash
   python3 scripts/build-tatoeba-examples.py /tmp/dict-sources/tatoeba \
     public/dict/v2/examples public/dict/v2
   ```

4. **Kho Chiết tự, Bộ thủ & Số nét Make Me a Hanzi** (`public/dict/v2/hanzi/` — 9.574 chữ Hán, 293 bộ thủ, phân mảnh `<= 27 KB` gzip mỗi file):
   ```bash
   python3 scripts/build-hanzi-decomp.py /tmp/dict-sources/makemeahanzi/dictionary.txt \
     public/dict/v2/hanzi
   ```

5. **Kiểm tra toàn vẹn dữ liệu từ điển** (bắt buộc chạy sau khi tạo lại bất kỳ phần nào; báo lỗi nếu thiếu `shards/`, `idx/`, `examples/`, `hanzi/`, có file rỗng, vượt quá 100 KB gzip, hoặc lệch số file/checksum so với `manifest.json` tương ứng):
   ```bash
   python3 scripts/check-dict-data.py
   # hoặc chỉ định đường dẫn cụ thể:
   python3 scripts/check-dict-data.py public/dict/v2
   ```
   > **Cơ chế ghi an toàn:** Cả 3 script tạo dữ liệu (`build-dictionary-v2.py`, `build-tatoeba-examples.py`, `build-hanzi-decomp.py`) đều ghi vào thư mục tạm cạnh thư mục đích, kiểm tra đủ số file, không rỗng, `< 100 KB` gzip và đúng checksum rồi mới thay thế đúng phạm vi file của mình (không xóa nhầm thư mục con của script khác và từ chối chạy nếu thư mục đích không nằm đúng trong `public/dict/v2`).
