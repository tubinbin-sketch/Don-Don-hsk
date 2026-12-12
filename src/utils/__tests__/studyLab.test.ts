import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoUrl } from '../videoLinks';
import { buildSocialVideoLessonFallback } from '../don_don_hsk_youtube_openquiz_engine';
import { buildRoomQuiz, leaderboard, studyDay } from '../roomQuiz';

test('Copying a post preserves its actual slug, source URL and caption', () => {
  const share = parseVideoUrl('小红书分享：我们一起去喝茶！ http://xhslink.com/o/Xy77abc，复制本条信息打开【小红书】App查看精彩内容！');
  assert.equal(share?.normalizedUrl, 'https://xhslink.com/o/Xy77abc');
  assert.equal(share?.videoId, 'xhs_Xy77abc');
  assert.equal(share?.extractedCaptionText, '我们一起去喝茶');
  assert.equal(parseVideoUrl('xhslink.com/a/other123')?.videoId, 'xhs_other123');
  assert.equal(parseVideoUrl('https://www.douyin.com/?modal_id=7391827364551234567')?.videoId, 'dy_7391827364551234567');
  assert.equal(parseVideoUrl('https://www.iesdouyin.com/share/video/7391827364551234567/')?.platform, 'douyin');
  for (const url of [
    'https://www.xiaohongshu.com/discovery/item/abcdef123456?xsec_token=abc',
    'https://v.douyin.com/JgH52Xv/',
  ]) {
    const source = parseVideoUrl(url)!;
    assert.equal(source.normalizedUrl, url);
    assert.deepEqual(parseVideoUrl(source.normalizedUrl), source);
  }
});

test('Only valid posts on supported hosts may be shared', () => {
  for (const url of [
    'https://example.com/?v=9bZkp7q19f0', 'https://evil.test/embed/9bZkp7q19f0',
    'https://douyin.com.evil.test/video/7391827364551234567',
    'https://evil.test/https://v.douyin.com/abc123/', 'https://a@xhslink.com/o/abc123',
    'https://xhslink.com:8888/a/abc123', 'https://www.douyin.com/', 'https://xiaohongshu.com/explore',
    'https://www.youtube.com/watch?v=9bZkp7q19f0more', 'javascript:alert(1)',
  ]) assert.equal(parseVideoUrl(url), null, url);
});

test('An inaccessible post needs a transcript. Manual lines override its description.', () => {
  const options = { platform: 'douyin' as const, videoId: 'dy_iYTest88', sourceUrl: 'https://v.douyin.com/iYTest88/' };
  const empty = buildSocialVideoLessonFallback(options);
  assert.equal(empty.requiresManualTranscript, true);
  assert.deepEqual(empty.cues, []);
  const lesson = buildSocialVideoLessonFallback({ ...options, description: '你好吗？', customTranscriptText: '请坐。\n喝茶。' });
  assert.deepEqual(lesson.cues.map(c => c.text), ['请坐。', '喝茶。']);
});

test('Room rounds change at midnight in Vietnam and stay consistent for all players', () => {
  const today = studyDay(Date.parse('2026-12-11T16:59:59Z'));
  const tomorrow = studyDay(Date.parse('2026-12-11T17:00:00Z'));
  assert.equal(today, '2026-12-11');
  assert.equal(tomorrow, '2026-12-12');
  const round = buildRoomQuiz(today + 'ABC123');
  assert.deepEqual(round, buildRoomQuiz(today + 'ABC123'));
  assert.notDeepEqual(round, buildRoomQuiz(tomorrow + 'ABC123'));
  assert.equal(new Set(round.map(q => q.word.hanzi)).size, 6);
  for (const { word, choices } of round) {
    assert.equal(new Set(choices).size, 4);
    assert.ok(choices.includes(word.meaning));
  }
});

test('Room standings include only the highest valid result per member today', () => {
  const an = { name: 'An', uid: 'A', quizDay: '2026-12-12' };
  assert.deepEqual(leaderboard([
    { ...an, score: 3 }, { ...an, score: 2 }, { ...an, score: 7 }, { ...an, score: 4.5 },
    { ...an, score: 6, quizDay: '2026-12-11' }, { ...an, uid: 'B', name: 'Hà', score: 4 },
    { name: 'An', uid: 'A' },
  ], '2026-12-12'), [{ name: 'Hà', uid: 'B', score: 4 }, { name: 'An', uid: 'A', score: 3 }]);
});
