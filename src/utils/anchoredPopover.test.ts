import test from 'node:test';
import assert from 'node:assert/strict';
import { placeAnchoredPopover } from './anchoredPopover';

test('canh giữa ô theo từ được chạm, ngay dưới từ', () => {
  // Từ rộng 40px bắt đầu ở 300px, khung 800px → tâm 320, ô 360 → trái 140.
  assert.deepEqual(placeAnchoredPopover({ left: 300, width: 40, bottom: 60 }, 800), {
    left: 140,
    top: 68,
    width: 360,
    caretLeft: 180,
  });
});

test('từ sát mép trái: ô không tràn ra ngoài, mũi nhọn vẫn chỉ vào từ', () => {
  const p = placeAnchoredPopover({ left: 4, width: 40, bottom: 60 }, 800)!;
  assert.equal(p.left, 0);
  assert.equal(p.caretLeft, 24);
});

test('từ sát mép phải: ô dừng ở mép phải khung', () => {
  const p = placeAnchoredPopover({ left: 760, width: 36, bottom: 60 }, 800)!;
  assert.equal(p.left, 800 - 360);
  assert.equal(p.caretLeft, 778 - 440);
});

test('mũi nhọn không chạm góc bo của ô', () => {
  const p = placeAnchoredPopover({ left: 0, width: 4, bottom: 10 }, 800)!;
  assert.equal(p.caretLeft, 16);
});

test('khung hẹp hơn ô thì ô bằng khung', () => {
  const p = placeAnchoredPopover({ left: 100, width: 40, bottom: 10 }, 500, { popoverWidth: 600 })!;
  assert.equal(p.width, 500);
  assert.equal(p.left, 0);
});

test('điện thoại (khung hẹp) hoặc số đo hỏng → null để hiện kiểu cũ', () => {
  assert.equal(placeAnchoredPopover({ left: 10, width: 40, bottom: 10 }, 390), null);
  assert.equal(placeAnchoredPopover({ left: NaN, width: 40, bottom: 10 }, 800), null);
  assert.equal(placeAnchoredPopover({ left: 10, width: 40, bottom: 10 }, NaN), null);
});
