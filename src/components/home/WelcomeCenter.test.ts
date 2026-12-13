import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STARTER_DECK } from '../../utils/starterDeck';
import { WelcomeCenter, type WelcomeCenterProps } from './WelcomeCenter';

const lesson = { slide: STARTER_DECK[0], position: 1, total: STARTER_DECK.length };

function render(extra: Partial<WelcomeCenterProps>) {
  return renderToStaticMarkup(createElement(WelcomeCenter, {
    greeting: { vi: 'Chào buổi sáng', zh: '早上好', pinyin: 'zǎoshang hǎo' },
    name: '', currentLevel: 1, streakDays: 0, freezeCards: 0,
    reviewedToday: 0, dailyGoal: 10, onSelectGoal() {},
    ...extra,
  }));
}

test('Tổng quan chỉ đánh dấu bước đang học, kể cả bước đầu tiên', () => {
  for (const [stepIndex, label] of [[0, 'Nhận diện'], [2, 'Nói'], [4, 'Kiểm tra']] as const) {
    const html = render({ lesson, stepIndex });
    assert.equal(html.match(/aria-current="step"/g)?.length, 1);
    assert.ok(html.match(/<li aria-current="step".*?<\/li>/)?.[0].includes(label));
  }
});

test('Câu mẫu dùng đúng nội dung của thẻ và mặc định thu gọn', () => {
  const html = render({ lesson });
  assert.match(html, /id="overview-example" hidden/);
  for (const text of [lesson.slide.exampleHanzi, lesson.slide.examplePinyin, lesson.slide.exampleMeaning]) {
    assert.ok(text && html.includes(text));
  }
});

test('Bộ từ trống hoặc thẻ chưa có ví dụ không hiện nút mở câu mẫu', () => {
  const blank = { ...lesson, slide: { ...lesson.slide, exampleHanzi: '   ' } };
  for (const html of [render({}), render({ lesson: blank })]) {
    assert.doesNotMatch(html, /Câu mẫu|overview-example|aria-current="step"/);
  }
});
