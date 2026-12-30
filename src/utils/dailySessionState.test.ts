import test from 'node:test';
import assert from 'node:assert/strict';
import { currentSession, mergeRun, parseRun, sessionReview, type DailyRun } from './dailySessionState';
import { getLocalDayKey } from './storageService';
import { beginDailyRun, restoreRun } from './dailyRun';
import { STARTER_DECK } from './starterDeck';
import { mergeTutorProgress } from './tutorHistory';

const now = Date.parse('2026-06-08T12:00:00Z');
const session: DailyRun = {
  day: '2026-06-08', round: 1, level: 1, scene: 0,
  ids: ['id1','id2','id3','id4'], cards: ['abc','def','ghi','xyz'],
  sounds: [{kind:'tone', word:'水'}, {kind:'pair', word:'山'}, {kind:'tone', word:'书'}],
  // Wrong sound, two wrong meanings. The same sound and the first meaning
  // are corrected during the retest. The last item still needs practice.
  results: ['miss','skip','hit', 'miss','miss','hit','hit', 'practice','practice', 'hit','hit','miss'],
  turns: ['miss','hit'], expiresAt: Date.parse('2026-06-08T17:00:00Z'), updatedAt: now - 5000,
};

test('Chỉ ôn lại mục còn nhầm, giữ nguyên điểm và không quy đổi lượt bỏ qua thành câu sai', () => {
  const summary = sessionReview(session);
  assert.deepEqual([summary.correct, summary.incorrect, summary.total, summary.skipped], [5, 4, 9, 1]);
  assert.deepEqual(summary.pending, [{ index: 4, task: { type: 'word', id: 'id2' }, reverse: true, resolved: false }]);
  assert.deepEqual(summary.items.map(item => [item.index, item.resolved]), [[0,true],[3,true],[4,false]]);
  const repaired = parseRun({ ...session, fixed: [4,4] });
  assert.ok(repaired);
  assert.deepEqual(repaired.fixed, [4]);
  assert.deepEqual(sessionReview(repaired).pending, []);
  assert.equal(sessionReview(repaired).correct, summary.correct);
  assert.deepEqual(repaired.results, session.results);
});

test('Hai kỹ năng của cùng một chữ được tách riêng, câu kiểm tra vừa nhầm cũng được ôn', () => {
  const run: DailyRun = { ...session, ids: ['水','id2','id3','id4'],
    results: ['miss','hit','hit', 'miss','hit','hit','hit', 'practice','practice','miss','miss','miss'] };
  assert.ok(parseRun(run));
  const review = sessionReview(run);
  assert.deepEqual(review.pending.map(x => [x.index, x.task.type]), [[0,'sound'],[3,'word'],[6,'word']]);
  const left = { ...run, fixed: [0] }, right = { ...run, fixed: [3] };
  assert.deepEqual(mergeRun(left, right)?.fixed, [0, 3]);
  assert.deepEqual(mergeRun(right, left), mergeRun(left, right));
  assert.deepEqual(sessionReview(mergeRun(right, left)!).pending.map(x => x.index), [6]);
  const other = { ...right, ids: ['2','3','4','5'], updatedAt: now };
  assert.deepEqual(mergeRun(left, other)?.fixed, [3]);
});

test('Bộ từ đổi thứ tự vẫn mở đúng bài, thay nghĩa, cách đọc hoặc xóa thẻ sẽ dừng khôi phục', () => {
  const words = STARTER_DECK.slice(0, 5);
  const run = beginDailyRun(words, {}, 1, now);
  const json = JSON.stringify(run);
  assert.deepEqual(restoreRun(json, words.slice().reverse(), getLocalDayKey(now)), run);
  for (const field of ['hanzi', 'pinyin', 'meaning'] as const) {
    const other = words.map(w => w.id === run.ids[0] ? { ...w, [field]: 'khác' } : w);
    assert.equal(restoreRun(json, other, run.day), null);
  }
  assert.equal(restoreRun(json, words.filter(w => w.id !== run.ids[0]), run.day), null);
  const legacy = { ...run, cards: undefined, round: undefined };
  assert.ok(restoreRun(JSON.stringify(legacy), words, run.day));
  assert.equal(currentSession(legacy, now), undefined);
});

test('Bản lưu chỉ nhận thời gian trong ngày và lượt đã chấm hợp lệ, không mang theo nội dung tự viết', () => {
  const publicRun = currentSession({ ...session, text: 'private', sounds: session.sounds.map(s => ({ ...s, chat: 'private' })) }, now);
  assert.deepEqual(publicRun, session);
  assert.equal(currentSession(session, session.expiresAt!), undefined);
  for (const invalid of [
    { round: 0 }, { ids: [null] }, { ids: [['bad']] }, { cards: ['text with spaces'] }, { day: '2026-02-31' },
    { results: [] }, { results: ['miss'], turns: ['hit'] }, { turns: [null] }, { turns: ['hit','hit','hit'] },
    { expiresAt: now + 86400001 }, { updatedAt: now + 60001 }, { updatedAt: now - 48 * 3600000 },
    { fixed: [3] }, { fixed: [1] }, { fixed: ['4'] }, { results: [...session.results, 'miss'] },
  ]) assert.equal(currentSession({ ...session, ...invalid }, now), undefined, JSON.stringify(invalid));
});

test('Hai máy nhận cùng bài qua lịch sử, không quay lùi hoặc hồi sinh lượt cũ sau học lại và xóa', () => {
  const phone = { session };
  const laptop = { session: { ...session, results: session.results.slice(0,8), turns: ['hit'], updatedAt: now - 4000 } };
  const sync = (a: unknown, b: unknown) => mergeTutorProgress(a, b, now);
  assert.deepEqual(sync(phone, laptop), sync(laptop, phone));
  assert.deepEqual(sync(laptop, phone).session, session);
  const restarted = { session: { ...session, turns: undefined, round: 2, results: [], updatedAt: now - 3000 } };
  assert.equal(sync(phone, restarted).session?.round, 2);
  assert.equal(sync(restarted, phone).session?.results.length, 0);
  const cleared = sync(restarted, { clearedAt: now - 2000 });
  assert.equal(sync(cleared, phone).session, undefined);
  assert.equal(sync(phone, cleared).session, undefined);
  assert.equal(sync(cleared, { session: { ...session, updatedAt: now } }).session?.results.length, 12);
});

test('Máy cũ gửi chậm không kéo lùi hội thoại, đổi tình huống chủ động vẫn bắt đầu từ lượt một', () => {
  const speaking = { ...session, results: session.results.slice(0, 8) };
  const delayed: DailyRun = { ...speaking, updatedAt: now, turns: ['miss'] };
  const switched: DailyRun = { ...speaking, sceneVersion: 1, scene: 1, turns: undefined };
  const sync = (a: DailyRun, b: DailyRun) => mergeTutorProgress({ session: a }, { session: b }, now).session;
  assert.deepEqual(sync(speaking, delayed), speaking);
  assert.deepEqual(sync(delayed, speaking), speaking);
  assert.equal(sync(speaking, switched)?.scene, 1);
  assert.equal(sync(switched, speaking)?.turns, undefined);
  assert.equal(parseRun({ ...switched, sceneVersion: -1 }), null);
  assert.equal(parseRun({ ...switched, results: [], sceneVersion: 100 }), null);
});
