import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./StudyCalendar.tsx', import.meta.url).pathname, 'utf8');

test('lịch học xếp cột bắt đầu từ Thứ Hai như lịch Việt Nam', () => {
  assert.match(source, /\['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'\]/);
  // Chủ nhật của JS là 0, phải dịch thành cột cuối (index 6).
  assert.match(source, /\(jsDay \+ 6\) % 7/);
});

test('ngày đã học không chỉ phân biệt bằng màu mà còn có chấm dưới số', () => {
  assert.match(source, /Chấm dưới số/);
  assert.match(source, /h-1 w-1 rounded-full/);
});

test('không dựng ngày học mẫu khi chưa có dữ liệu', () => {
  assert.match(source, /Chưa có ngày học nào trong tháng này/);
  assert.match(source, /activeDates = \[\]/);
});

test('hai nút đổi tháng đều có nhãn cho screen reader', () => {
  assert.match(source, /aria-label="Tháng trước"/);
  assert.match(source, /aria-label="Tháng sau"/);
});
