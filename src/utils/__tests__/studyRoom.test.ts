import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTubeId, nextStreak } from '../../components/studyroom/StudyRoom';

test('parseYouTubeId handles common link shapes', () => {
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('not a link'), null);
});

test('nextStreak grows, holds, and resets', () => {
  assert.deepEqual(nextStreak(undefined, '2026-12-07', '2026-12-06'), { count: 1, lastDate: '2026-12-07' });
  assert.deepEqual(nextStreak({ count: 4, lastDate: '2026-12-06' }, '2026-12-07', '2026-12-06'), { count: 5, lastDate: '2026-12-07' });
  assert.deepEqual(nextStreak({ count: 4, lastDate: '2026-12-07' }, '2026-12-07', '2026-12-06'), { count: 4, lastDate: '2026-12-07' });
  assert.deepEqual(nextStreak({ count: 4, lastDate: '2026-12-01' }, '2026-12-07', '2026-12-06'), { count: 1, lastDate: '2026-12-07' });
});
