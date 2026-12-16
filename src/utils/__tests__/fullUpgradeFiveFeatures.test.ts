import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_QUESTS_KEY,
  getDailyQuestItems,
  loadDailyQuests,
  mergeRemoteDailyQuests,
  recordCharWritingPractice,
  recordDailyQuestProgress,
} from '../storageService';
import { evaluateHskkSpeakingResponse } from '../../components/PracticeStudio';
import {
  clearMemoryAiCache,
  debounceLookup,
  dedupeInFlightRequest,
  executeOptimizedGeminiCall,
  fetchWithGeminiRetryBackoff,
  getCachedAiResponse,
  setCachedAiResponse,
} from '../geminiClientOptimizer';

// Minimal localStorage polyfill for Node test environment
const memoryStore = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  (globalThis as any).localStorage = {
    getItem: (k: string) => (memoryStore.has(k) ? memoryStore.get(k)! : null),
    setItem: (k: string, v: string) => memoryStore.set(k, String(v)),
    removeItem: (k: string) => memoryStore.delete(k),
    clear: () => memoryStore.clear(),
  };
}

test('Daily Quests & Streak: tracks Flashcard (10), Writing (3), and Shadowing (2) with XP rewards', () => {
  memoryStore.clear();
  const now = new Date('2026-05-15T09:00:00Z').getTime();

  const initial = loadDailyQuests(now);
  assert.equal(initial.flashcardCount, 0);
  assert.equal(initial.writingCount, 0);
  assert.equal(initial.shadowingCount, 0);

  // 1. Complete 10 Flashcard SRS reviews
  const afterFlashcards = recordDailyQuestProgress('flashcard', 10, now);
  assert.equal(afterFlashcards.state.flashcardCount, 10);
  assert.equal(afterFlashcards.state.completedQuestIds.includes('flashcard_10'), true);
  assert.equal(afterFlashcards.state.streakDays >= 1, true);
  assert.equal(afterFlashcards.state.xpEarnedToday >= 30, true);

  // 2. Practice writing 3 characters in MiZiGe via recordCharWritingPractice
  recordCharWritingPractice('温暖', '温', ['温', '暖'], 95, 'trace', now);
  recordCharWritingPractice('温暖', '暖', ['温', '暖'], 92, 'memory', now);
  recordCharWritingPractice('词典', '词', ['词', '典'], 96, 'memory', now);

  const afterWriting = loadDailyQuests(now);
  assert.equal(afterWriting.writingCount, 3);
  assert.equal(afterWriting.completedQuestIds.includes('writing_3'), true);

  // 3. Complete 2 Shadowing sentences in Video Hub
  const afterShadowing = recordDailyQuestProgress('shadowing', 2, now);
  assert.equal(afterShadowing.state.shadowingCount, 2);
  assert.equal(afterShadowing.state.completedQuestIds.includes('shadowing_2'), true);

  const items = getDailyQuestItems(afterShadowing.state);
  assert.equal(items.length, 3);
  assert.equal(items.every((q) => q.completed), true);

  // 4. Merge with Firestore remote state preserves highest values
  const merged = mergeRemoteDailyQuests(
    {
      dateKey: afterShadowing.state.dateKey,
      streakDays: 7,
      // Chuỗi từ máy khác chỉ được nhận khi còn sống (học lần cuối hôm nay/hôm qua).
      lastActiveDateKey: afterShadowing.state.dateKey,
      totalXp: 500,
      xpEarnedToday: 200,
      flashcardCount: 12,
      writingCount: 4,
      shadowingCount: 3,
      completedQuestIds: ['flashcard_10', 'writing_3', 'shadowing_2'],
    },
    now
  );
  assert.equal(merged.streakDays, 7);
  assert.equal(merged.totalXp, 500);
  assert.equal(Boolean(memoryStore.get(DAILY_QUESTS_KEY)), true);
});

test('HSKK identifies vocabulary and offers a reading hint without claiming to hear pitch', () => {
  const res = evaluateHskkSpeakingResponse({
    partId: 'part3-open-45s',
    transcript: '我每天都努力学习汉语，遇到不认识的生词我会查汉越词典，朋友也给我很多温暖的帮助。',
    expectedSentence: '我每天都努力学习汉语，遇到生词的时候我会查汉越词典。',
    targetWords: ['词典', '学习', '温暖', '习惯'],
    lessonWords: ['温暖', '词典', '银行'],
    spokenSeconds: 12,
  });

  assert.equal(res.fluencyScore >= 70, true);
  assert.equal(res.toneSandhiScore >= 70, true);
  assert.equal(res.hsk3VocabCount >= 3, true);
  assert.equal(res.hsk3VocabMatched.includes('词典'), true);
  assert.equal(res.hsk3VocabMatched.includes('温暖'), true);
  assert.equal(res.toneSandhiNotes.length > 0, true);
  assert.doesNotMatch(res.feedbackVi, /chuẩn thanh điệu|đạt yêu cầu|trôi chảy/i);
});

test('HSKK gives no credit to an empty, whitespace-only or non-Hanzi answer', () => {
  for (const transcript of ['', '  ', 'shui3', '...123']) {
    const result = evaluateHskkSpeakingResponse({
      partId: 'part3-open-45s', transcript, targetWords: ['水'], lessonWords: [], spokenSeconds: 8,
    });
    assert.equal(result.totalScore, 0);
    assert.equal(result.hsk3VocabCount, 0);
    assert.deepEqual(result.toneSandhiNotes, []);
    assert.match(result.feedbackVi, /chữ Hán/);
  }
});

test('HSKK repeat compares ordered characters and gives no bonus for time or duplicates', () => {
  function compare(transcript: string, spokenSeconds = 1) {
    return evaluateHskkSpeakingResponse({
      partId: 'part1-repeat', transcript, expectedSentence: '你好吗？', spokenSeconds,
      targetWords: ['你好'], lessonWords: [],
    });
  }
  assert.equal(compare('你好 吗').totalScore, 100);
  assert.ok(compare('好吗你').totalScore < 100);
  assert.ok(compare('你好好吗').totalScore < 100);
  assert.match(compare('你好').feedbackVi, /吗/);
  assert.equal(compare('花茶').totalScore, 0);
  assert.deepEqual(compare('你好', 2), compare('你好', 45));
});

test('HSKK does not score unrelated lesson words as open prompt targets', () => {
  const result = evaluateHskkSpeakingResponse({
    partId: 'part3-open-45s', transcript: '我买了一杯水。', targetWords: ['词典', '学习'],
    lessonWords: ['水', '买'],
  });
  assert.equal(result.totalScore, 0);
  assert.deepEqual(result.hsk3VocabMatched, ['水', '买']);
  assert.match(result.toneSandhiNotes[0], /yì/);
});

test('Gemini Client Optimizer: caches responses, dedupes in-flight calls, debounces lookups, and retries on 429', async () => {
  memoryStore.clear();
  clearMemoryAiCache();

  // 1. Cache read/write
  await setCachedAiResponse('test_vocab:温暖', { hanzi: '温暖', meaning: 'ấm áp' });
  const cached = await getCachedAiResponse<{ hanzi: string; meaning: string }>('test_vocab:温暖');
  assert.deepEqual(cached, { hanzi: '温暖', meaning: 'ấm áp' });

  // 2. In-flight request deduplication
  let networkCalls = 0;
  const slowTask = () =>
    new Promise<string>((resolve) => {
      networkCalls += 1;
      setTimeout(() => resolve('shared-result'), 30);
    });

  const [r1, r2, r3] = await Promise.all([
    dedupeInFlightRequest('inflight:1', slowTask),
    dedupeInFlightRequest('inflight:1', slowTask),
    dedupeInFlightRequest('inflight:1', slowTask),
  ]);
  assert.equal(r1, 'shared-result');
  assert.equal(r2, 'shared-result');
  assert.equal(r3, 'shared-result');
  assert.equal(networkCalls, 1);

  // 3. Debounce rapid lookups (earlier lookup is superseded with AbortError, latest resolves)
  let debounceCalls = 0;
  const p1 = debounceLookup('group-a', async () => {
    debounceCalls += 1;
    return 'first';
  }, 40).catch((err) => err?.name);
  const p2 = debounceLookup('group-a', async () => {
    debounceCalls += 1;
    return 'second';
  }, 40);
  const [d1, d2] = await Promise.all([p1, p2]);
  assert.equal(d1, 'AbortError');
  assert.equal(d2, 'second');
  assert.equal(debounceCalls, 1);

  // 4. Retry with exponential backoff on HTTP 429
  let fetchAttempts = 0;
  const origFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => {
    fetchAttempts += 1;
    if (fetchAttempts < 3) {
      return new Response(JSON.stringify({ error: 'Quota exceeded' }), { status: 429 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    const resp = await fetchWithGeminiRetryBackoff('/api/ai/mock', undefined, {
      maxRetries: 3,
      baseDelayMs: 15,
    });
    assert.equal(resp.status, 200);
    assert.equal(fetchAttempts, 3);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 5. executeOptimizedGeminiCall returns cached value without invoking fetcher again
  let execCount = 0;
  const val1 = await executeOptimizedGeminiCall('opt_key:1', async () => {
    execCount += 1;
    return { answer: 42 };
  });
  const val2 = await executeOptimizedGeminiCall('opt_key:1', async () => {
    execCount += 1;
    return { answer: 99 };
  });
  assert.deepEqual(val1, { answer: 42 });
  assert.deepEqual(val2, { answer: 42 });
  assert.equal(execCount, 1);
});
