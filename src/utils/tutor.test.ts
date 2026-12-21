import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SrsWordRecord } from './hskStudyHelpers';
import { getTutorFeedback, sentenceIssue } from './tutorFeedback';
import {
  examSnapshot, parseTutorProgress, readTutorProgress, recentExams, rememberPractice,
  tutorKey, type ExamSummary, type Recall,
} from './tutorProgress';
import { makeSession, retryMisses, type TutorWord } from './tutorSession';

const now = Date.UTC(2026, 1, 1);
const day = 86_400_000;
const random = () => 0.4;
function word(hanzi: string, meaning: string, hskLevel = 'HSK 1'): TutorWord {
  return { hanzi, meaning, hskLevel, pinyin: '', exampleHanzi: '', exampleMeaning: '' };
}
function card(hanzi: string, rating: SrsWordRecord['rating'], nextReviewTimestamp: number): SrsWordRecord {
  return { ...word(hanzi, ''), slideId: hanzi, rating, nextReviewTimestamp, inMistakeBook: false,
    reviewCount: 1, updatedAt: '', hanViet: '', intervalLabel: '' };
}
const miss: Recall = { word: '水', mode: 'meaning', at: now - 100, missed: true };
const deck = [word('你好', 'xin chào'), word('茶', 'trà'), word('花', 'hoa', 'HSK 2'),
  word('米饭', 'cơm'), word('家', 'nhà'), word('水', 'nước')];

test('Tutor prioritizes recent mistakes, flashcard lapses, due reviews and the target level', () => {
  const records = { a: card('米饭', 'good', now), b: card('家', 'forgot', now + day) };
  const history = [miss, { ...miss, word: '明天' }, { ...miss, word: '你好', missed: false }];
  const round = makeSession(deck, records, history, 2, 'writing', random, now);
  assert.deepEqual(round.map(q => q.word.hanzi), ['水', '家', '米饭', '花', '茶']);
  // Repair the specific missed skill even when the overall goal is writing.
  assert.equal(round[0].mode, 'meaning');
  history.push({ ...miss, missed: false, at: now });
  assert.equal(makeSession(deck, records, history, 2, 'writing', random, now)[0].word.hanzi, '家');
});

test('Tutor skips ambiguous choices and switches to text when no recorded audio exists', () => {
  const words = [word('你好', 'xin chào'), word('您好', 'chào; Xin chào'), word('你好', 'chào bạn'),
    word('蔚蓝天空', 'trời xanh'), word('abc', 'không hợp lệ'), word('茶', '')];
  assert.deepEqual(makeSession(words.slice(0, 3), {}, [], 1, 'reading', random, now), []);
  const round = makeSession(words, {}, [], 1, 'listening', random, now);
  assert.deepEqual(round.map(q => q.word.hanzi), ['你好', '您好', '蔚蓝天空']);
  assert.equal(round[0].mode, 'listen');
  assert.equal(round[2].mode, 'meaning');
  for (const q of round) {
    assert.equal(q.choices.length, 2);
    assert.ok(q.choices.includes(q.word));
    assert.ok(q.choices.some(choice => choice.hanzi === '蔚蓝天空'));
  }
});

test('Retry keeps only missed items and leaves original questions intact', () => {
  const round = makeSession(deck, {}, [], 1, 'reading', random, now);
  const answers = round.map(q => q.word.hanzi);
  const original = structuredClone(round);
  assert.deepEqual(retryMisses(round, answers, random), []);
  answers[1] = round[1].choices.find(c => c.hanzi !== round[1].word.hanzi)!.hanzi;
  const retry = retryMisses(round, answers, random);
  assert.deepEqual(retry.map(q => q.word), [round[1].word]);
  assert.deepEqual(round, original);
});

const exam: ExamSummary = {
  id: 'a', level: 2, score: 120, max: 200, pass: 120, at: now,
  skills: [{ skill: 'listening', correct: 2, total: 5 }, { skill: 'reading', correct: 4, total: 5 }],
};

test('Tutor history rejects malformed data, invalid scores and future answers and keeps the latest records', () => {
  const empty = { answers: [], exams: [] };
  for (const raw of [null, '{', 'null', ' '.repeat(60001)]) assert.deepEqual(parseTutorProgress(raw, now), empty);
  const answers = [{ ...miss, sentence: 'private' }, { ...miss, missed: 1 }, { ...miss, at: now + day }, { ...miss, word: 'abc' }, null];
  const imported = { ...exam, uid: 'private', skills: exam.skills.map(s => ({ ...s, response: 'private' })) };
  const exams = [imported, { ...exam, score: 201 }, { ...exam, skills: [{ skill: 'reading', total: 2, correct: 3 }] }];
  assert.deepEqual(parseTutorProgress(JSON.stringify({ answers, exams }), now), { answers: [miss], exams: [exam] });
  const many = {
    answers: Array.from({ length: 101 }, (_, i) => ({ ...miss, at: now - 101 + i })),
    exams: Array.from({ length: 19 }, (_, i) => ({ ...exam, id: String(i) })),
  };
  assert.deepEqual(parseTutorProgress(JSON.stringify(many), now),
    { answers: many.answers.slice(1), exams: many.exams.slice(1) });
});

test('Tutor history refuses writes after a learner switch and tolerates full storage', t => {
  t.mock.method(Date, 'now', () => now);
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem(key: string, value: string) { saved.set(key, value); },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  assert.equal(rememberPractice('another-learner', miss), false);
  assert.equal(saved.size, 0);
  assert.equal(rememberPractice(tutorKey(), miss), true);
  assert.deepEqual(readTutorProgress(), { answers: [miss], exams: [] });
  storage.setItem = () => { throw new Error('quota'); };
  assert.equal(rememberPractice(tutorKey(), exam), false);
});

test('Tutor aggregates only the latest three distinct in-level exams within 90 days', () => {
  const exams = [
    { ...exam, at: now - 91 * day }, { ...exam, id: 'b', score: 0 }, { ...exam, id: 'b' },
    { ...exam, id: 'c', level: 1 as const }, { ...exam, id: 'd', score: 110 },
  ];
  const stats = recentExams(exams, 2, now);
  assert.deepEqual(stats.recent.map(e => e.id), ['d', 'b']);
  assert.equal(stats.passes, 1);
  assert.deepEqual(stats.weakest, { skill: 'listening', correct: 4, total: 10, accuracy: 0.4 });
  assert.deepEqual(recentExams([...exams, exam, { ...exam, id: 'e' }], 2, now).recent.map(e => e.id), ['e', 'a', 'd']);
  assert.equal(recentExams(exams, 3, now).weakest, undefined);
});

test('Exam snapshot keeps only scores and skill counts and avoids inventing weaknesses', () => {
  const summary = examSnapshot('a', 2, {
    correct: 2, total: 2, score: 200, maxScore: 200, passScore: 120, passed: true,
    bySkill: [{ skill: 'reading', correct: 2, total: 2, score: 100, maxScore: 100 }],
  }, now);
  assert.deepEqual(summary, { ...exam, score: 200, skills: [{ skill: 'reading', correct: 2, total: 2 }] });
  assert.equal(recentExams([summary], 2, now).weakest, undefined);
});

const input = { word: '水', level: 2, focus: 'writing', sentence: ' 我喝水。 ' };
const headers = { Authorization: 'Bearer test', 'X-Firebase-AppCheck': 'mock' };
const reply = { replyText: 'Câu đúng.', chinesePhrase: '我喝水。', pinyinPhrase: 'Wǒ hē shuǐ.', vietnamesePhrase: 'Tôi uống nước.' };

test('Guests and incomplete writing exercises never contact AI', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected network'); });
  const { signal } = new AbortController();
  await assert.rejects(getTutorFeedback(input, {}, signal), /đăng nhập/i);
  for (const sentence of ['我喝茶。', '水！', '我'.repeat(220) + '水']) {
    assert.ok(sentenceIssue({ ...input, sentence }));
    await assert.rejects(getTutorFeedback({ ...input, sentence }, headers, signal));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('Tutor sends only the active sentence and exercise parameters with authenticated, uncached requests', async t => {
  const { signal } = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(reply));
  const exercise = { ...input, history: ['other text'], uid: 'student', grade: 55 };
  assert.deepEqual(await getTutorFeedback(exercise, headers, signal), reply);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, '/api/binbin/chat');
  assert.equal(init?.method, 'POST');
  assert.equal(init?.cache, 'no-store');
  assert.equal(init?.signal, signal);
  assert.deepEqual(init?.headers, { 'Content-Type': 'application/json', ...headers });
  const { prompt, ...rest } = JSON.parse(String(init?.body));
  assert.deepEqual(rest, { actionType: 'tutor' });
  assert.deepEqual(JSON.parse(prompt), { level: 'HSK 2', focus: 'writing', target: '水', sentence: '我喝水。' });
});

test('Tutor distinguishes access, quota and service failures and rejects incomplete or fallback feedback', async t => {
  const { signal } = new AbortController();
  let response: Response;
  t.mock.method(globalThis, 'fetch', async () => response);
  for (const [status, message] of [[401, /đăng nhập/i], [403, /học viên/i], [429, /giới hạn/i], [503, /thử lại/i]] as const) {
    response = Response.json({ error: 'internal' }, { status });
    await assert.rejects(getTutorFeedback(input, headers, signal), message);
  }
  for (const body of [null, { ...reply, fallback: true }, { ...reply, chinesePhrase: 'abc' }, { ...reply, pinyinPhrase: '' }]) {
    response = Response.json(body);
    await assert.rejects(getTutorFeedback(input, headers, signal), /chưa gửi đủ/i);
  }
});
