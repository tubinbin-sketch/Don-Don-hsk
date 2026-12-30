import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { StudyShortcuts, TodayPlanCard } from './TodayPlanCard';

function render(hasMistakes: boolean, dueCount: number) {
  const quest = { title: '', subtitle: '', xpReward: 5, completed: false, current: 0 };
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TodayPlanCard, {
    dueCount, xp: 5, onOpen() {},
    quests: [
      { ...quest, id: 'flashcard_10', target: 10 },
      { ...quest, id: 'writing_3', target: 3, current: 3, completed: true },
      { ...quest, id: 'shadowing_2', target: 2 },
    ],
  }), createElement(StudyShortcuts, { dueCount, hasMistakes })));
}

test('Lối tắt gia sư giữ nguyên số bài luyện, tiến độ và điểm thưởng', () => {
  const html = render(true, 4);
  assert.equal(html.match(/href="\/\?muc=gia-su"/g)?.length, 1);
  assert.match(html, /Ôn từ hay nhầm/);
  assert.match(html, /4 từ đến hạn ôn/);
  assert.match(html, /1\/3 bài · \+5 XP/);
  assert.match(html, /daily-quest-check-writing_3/);
  assert.match(html, /href="\/luyen-tap\/phan-xa-thanh"/);
});

test('Không gợi ý lỗi sai hay thẻ đến hạn khi học viên mới bắt đầu', () => {
  assert.doesNotMatch(render(false, 0), /hay nhầm|đến hạn ôn/);
});
