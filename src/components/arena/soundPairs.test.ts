import { strict as assert } from 'node:assert';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { soundReview } from '../../utils/soundReview';
import { mergeTutorProgress, parseTutorProgress, type SoundAttempt } from '../../utils/tutorHistory';
import { recordingFor } from '../../utils/recordingCatalog';
import { getPinyinTone } from '../../utils/pinyinSyllables';
import { soundPairs, contrasts, pairRound, soundPrompt, toneModels } from './soundPairs';

test('Cặp âm giữ nguyên thanh điệu, luôn có hai lựa chọn và hai bản thu khác nhau', () => {
  assert.equal(contrasts.length, 5);
  assert.equal(soundPairs.length, 10);
  const files = new Set<string>();
  for (const group of contrasts) {
    const questions = pairRound(group);
    assert.equal(questions.length, 4);
    assert.equal(new Set(questions.map(q => q.word)).size, 4);
    for (const target of questions) {
      const q = soundPrompt(target);
      assert.ok(q);
      assert.equal(q.label, group);
      assert.equal(q.options.filter(option => option === q.answer).length, 1);
      assert.equal(new Set(q.models.map(model => getPinyinTone(model.reading))).size, 1);
      const file = recordingFor(target.word, 'xiaoxiao', q.target.reading);
      assert.ok(file && existsSync('public' + file.split('?')[0]));
      assert.ok(!files.has(file));
      files.add(file);
    }
  }
  for (const word of toneModels) {
    const q = soundPrompt({ kind: 'tone', word: word.hanzi });
    assert.ok(q && q.options.includes(q.answer));
  }
  assert.equal(soundPrompt({ kind: 'tone', word: '废' }), null);
});

test('Luyện lại ngay vẫn hẹn ngày mai, đúng vào hôm sau mới bỏ khỏi hàng ôn', () => {
  const night = new Date(2026, 11, 31, 23, 57).getTime();
  const event: SoundAttempt = { kind: 'tone', word: '水', at: night, missed: true };
  const pair: SoundAttempt = { ...event, kind: 'pair', word: '四' };
  const a = { sounds: [event, { ...event, missed: false, at: night + 4000 }] };
  const b = { sounds: [event, pair, { ...pair, at: night + 5000 }] };
  const now = night + 600000;
  const merge = mergeTutorProgress(a,b,now);
  assert.deepEqual(merge, mergeTutorProgress(b,a,now));
  assert.equal(merge.sounds?.length, 4);
  assert.equal(soundReview(merge.sounds, '2026-12-31').tomorrow.length, 2);
  const tomorrow = soundReview(merge.sounds, '2027-01-01');
  assert.deepEqual(tomorrow.due.map(i => i.target.word), ['四','水']);
  const repeat = mergeTutorProgress(merge, { sounds: [{ ...pair, at: now, missed: false }] }, now);
  assert.deepEqual(soundReview(repeat.sounds, '2027-01-01').due.map(i => i.target.word), ['水']);
  assert.equal(mergeTutorProgress(repeat, { clearedAt: now }, now).sounds, undefined);
});

test('Đồng bộ giới hạn lịch sử, bỏ trường lạ và dữ liệu không đúng kiểu', () => {
  const sound = { word: '四', kind: 'pair', at: 1000, missed: true };
  const raw = { sounds: [{ ...sound, text: 'private', voice: 'private' }, { ...sound, word: 'profile' },
    { ...sound, kind: 'video' }, { ...sound, missed: 'true' }, { ...sound, at: 999999 }] };
  assert.deepEqual(parseTutorProgress(JSON.stringify(raw), 2000).sounds, [sound]);
  assert.equal(mergeTutorProgress({}, { sounds: Array.from({length: 200}, (_, i) => ({ ...sound, at: i + 1 })) }).sounds?.length, 96);
});
