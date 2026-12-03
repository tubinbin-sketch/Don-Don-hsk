import test from 'node:test';
import assert from 'node:assert/strict';
import type { ParsedSubtitleCue } from './don_don_hsk_youtube_openquiz_engine';
import { looksLikeVietnamese, mergeServerCuesKeepingRealVietnamese, realCueVietnamese } from './realCueVietnamese';

const cue = (o: Partial<ParsedSubtitleCue>): ParsedSubtitleCue =>
  ({ id: 'c', index: 0, text: '你好', ...o }) as ParsedSubtitleCue;

test('looksLikeVietnamese: có dấu, không dấu, và không phải tiếng Việt', () => {
  assert.equal(looksLikeVietnamese('Có ai hẹn hò cùng em chưa?'), true);
  assert.equal(looksLikeVietnamese('co ai hen ho cung em chua'), true);
  assert.equal(looksLikeVietnamese('Hello, how are you today?'), false);
  assert.equal(looksLikeVietnamese('有人和你约会了吗'), false);
});

test('realCueVietnamese ẩn bản ghép từng từ, giữ câu người dùng gõ', () => {
  assert.equal(realCueVietnamese(cue({ translationVi: 'Tôi bạn.', isAutoTranslatedLocally: true })), '');
  const typed = 'co ai hen ho cung em chua';
  assert.equal(
    realCueVietnamese(cue({ translationVi: typed, sourceText: typed, isAutoTranslatedLocally: true })),
    typed
  );
  assert.equal(realCueVietnamese(cue({ translationVi: 'Xin chào' })), 'Xin chào');
});

test('merge: bản ghép từng từ không ghi đè nghĩa thật; nghĩa thật mới thì được nhận', () => {
  const prev = [cue({ translationVi: 'Âm nhạc làm tôi vui' }), cue({ translationVi: 'Tôi bạn.', isAutoTranslatedLocally: true })];
  const server = [
    cue({ translationVi: 'Âm nhạc tôi vui.', isAutoTranslatedLocally: true }),
    cue({ translationVi: 'Bạn khỏe không?' }),
  ];
  const merged = mergeServerCuesKeepingRealVietnamese(prev, server);
  assert.equal(merged[0].translationVi, 'Âm nhạc làm tôi vui');
  assert.equal(merged[0].isAutoTranslatedLocally, false);
  assert.equal(merged[1].translationVi, 'Bạn khỏe không?');
});
