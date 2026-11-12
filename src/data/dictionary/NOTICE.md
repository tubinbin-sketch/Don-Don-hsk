# Nguồn dữ liệu từ điển

`hskDictionary.json` (10.969 từ HSK 3.0 cấp 1–9) được tạo bằng
`scripts/build-dictionary-data.py` từ ba nguồn mở:

| Nguồn | Dùng cho | Giấy phép |
|---|---|---|
| [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) | danh sách từ theo cấp HSK 3.0, chữ phồn thể, pinyin, từ loại, bộ thủ, độ phổ biến | MIT |
| [ph0ngp/CVDICT](https://github.com/ph0ngp/CVDICT) | nghĩa tiếng Việt (dịch từ CC-CEDICT) | **CC BY-SA 4.0** |
| [ph0ngp/hanviet-pinyin-wordlist](https://github.com/ph0ngp/hanviet-pinyin-wordlist) | âm Hán Việt theo từng chữ, khớp với pinyin | MIT |

Phần nghĩa tiếng Việt kế thừa **CC BY-SA 4.0**: khi phát hành lại dữ liệu này
(nguyên bản hoặc đã sửa) cần ghi công các nguồn trên và giữ cùng giấy phép.
Ứng dụng ghi công ngay trong giao diện trang Tra từ.

Nghĩa tiếng Việt trong CVDICT được dịch tự động rồi soát lại bằng tay, nên vẫn
có thể sai sót; từ vựng trong bài học (`src/data/chineseData.ts`) do giáo viên
soạn nên được ưu tiên hiển thị khi có.

Tạo lại dữ liệu:

```bash
python3 build-dictionary-data.py complete.min.json CVDICT.u8 hanviet.csv \
  ../src/data/dictionary/hskDictionary.json
```
