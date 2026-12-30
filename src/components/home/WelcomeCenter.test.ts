import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STARTER_DECK } from '../../utils/starterDeck';
import { studyWeek, WelcomeCenter, type WelcomeCenterProps } from './WelcomeCenter';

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

test('Mục tiêu từ và thời gian có tiến độ riêng, giữ số thực khi vượt mục tiêu', () => {
  const html = render({ reviewedToday: 13, minutesToday: 7, goalMinutes: 20, streakDays: 3 });
  assert.equal(html.match(/role="progressbar"/g)?.length, 2);
  assert.match(html, /aria-label="Tiến độ mục tiêu từ ôn hôm nay"[^>]*aria-valuemax="10" aria-valuenow="10"/);
  assert.match(html, /aria-label="Tiến độ thời gian học hôm nay"[^>]*aria-valuemax="20" aria-valuenow="7"/);
  assert.match(html, /13\/10 từ/);
  assert.match(html, /aria-valuetext="13 trên 10 từ"/);
  assert.match(html, /7\/20 phút/);
  assert.match(html, /3 ngày liên tiếp/);
  assert.equal(render({}).match(/role="progressbar"/g)?.length, 1);
});

test('Tuần bắt đầu vào thứ hai, giữ đúng thứ tự khi qua năm và chỉ đánh dấu ngày đã học', () => {
  const week = studyWeek('2026-12-30', ['2026-12-28', '2027-01-01']);
  assert.equal(week[0].key, '2026-12-28');
  assert.equal(week[6].key, '2027-01-03');
  assert.deepEqual(week.filter(d => d.current).map(d => d.label), ['T4']);
  assert.deepEqual(week.filter(d => d.active).map(d => d.date), [28]);
  assert.equal(studyWeek('2027-01-03')[0].key, '2026-12-28');
});

test('Ngày đã học và vị trí buổi học có nội dung đọc được khi chỉ hiện dấu tích', () => {
  const html = render({ today: '2026-12-30', activeDates: ['2026-12-30'],
    primaryAction: { label: 'Học tiếp hôm nay', description: 'Hội thoại · Lượt 2/2', progress: 3.5, onClick() {} } });
  assert.match(html, /<time datetime="2026-12-30">.*30, đã học/i);
  assert.doesNotMatch(html, /<time [^>]*aria-label/);
  assert.match(html, /aria-valuenow="3.5" aria-valuetext="Phần 4\/5 · Hội thoại · Lượt 2\/2"/);
});
