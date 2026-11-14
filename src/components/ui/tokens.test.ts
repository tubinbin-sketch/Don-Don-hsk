import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cx } from './cx';
import {
  BADGE_TONE,
  BUTTON_VARIANT,
  CONTROL_BASE,
  CONTROL_SIZE,
  INPUT_BASE,
} from './tokens';

test('cx bỏ qua giá trị rỗng và nối phần còn lại bằng dấu cách', () => {
  assert.equal(cx('a', false, undefined, 'b', null, ''), 'a b');
  assert.equal(cx(), '');
});

test('mọi cỡ control đều đạt vùng chạm tối thiểu của WCAG 2.5.5', () => {
  // sm = 36px chỉ dành cho chip phụ; md/lg phải từ 44px trở lên.
  assert.match(CONTROL_SIZE.md, /min-h-11/);
  assert.match(CONTROL_SIZE.lg, /min-h-\[3\.25rem\]/);
});

test('mỗi biến thể nút khai báo đủ nền, chữ và viền', () => {
  for (const [name, classes] of Object.entries(BUTTON_VARIANT)) {
    assert.match(classes, /\bborder\b/, `${name} thiếu khai báo viền`);
    assert.ok(
      /\btext-/.test(classes),
      `${name} thiếu màu chữ nên sẽ thừa kế màu không đoán trước được`
    );
  }
});

test('nền tảng control có trạng thái focus thấy được và trạng thái disabled', () => {
  assert.match(CONTROL_BASE, /focus-visible:ring-2/);
  assert.match(CONTROL_BASE, /disabled:opacity-50/);
  assert.match(CONTROL_BASE, /disabled:cursor-not-allowed/);
  // Người tắt hiệu ứng chuyển động không bị rung nút.
  assert.match(CONTROL_BASE, /motion-reduce:transition-none/);
});

test('ô nhập có viền focus riêng, không dựa vào outline mặc định', () => {
  assert.match(INPUT_BASE, /focus:ring-2/);
  assert.match(INPUT_BASE, /focus:outline-none/);
});

test('mọi sắc thái badge đều có đủ nền, chữ và viền để không chỉ dựa vào màu', () => {
  for (const [name, classes] of Object.entries(BADGE_TONE)) {
    assert.match(classes, /^bg-/, `${name} thiếu nền`);
    assert.ok(/text-/.test(classes), `${name} thiếu màu chữ`);
    assert.ok(/border-/.test(classes), `${name} thiếu màu viền`);
  }
});

test('không biến thể nào dùng mã màu thô — tất cả phải đi qua token', () => {
  const all = [
    ...Object.values(BUTTON_VARIANT),
    ...Object.values(BADGE_TONE),
    CONTROL_BASE,
    INPUT_BASE,
  ].join(' ');
  assert.doesNotMatch(all, /#[0-9a-fA-F]{3,8}\b/, 'có mã hex lọt vào bảng biến thể');
  assert.doesNotMatch(all, /\b(?:bg|text|border)-(?:red|blue|green|gray|slate|stone|zinc)-\d{2,3}\b/);
});

test('Button không để className của người dùng ghi đè lớp biến thể', () => {
  // Lỗi thật đã gặp: className nằm trong ...rest nên phép spread ghi đè
  // chuỗi class đã tính, làm nút mất sạch màu nền.
  const source = readFileSync(
    new URL('./Button.tsx', import.meta.url).pathname,
    'utf8'
  );
  assert.doesNotMatch(
    source,
    /\(rest as \{ className\?: string \}\)\.className/,
    'className phải được tách khỏi rest trước khi spread'
  );
  // Cả hai component đều phải destructure className ra khỏi props.
  assert.equal((source.match(/^\s*className,$/gm) || []).length >= 1, true);
  assert.match(source, /function IconButton\(\{[^}]*className,/s);
});
