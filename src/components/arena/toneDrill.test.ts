import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonRecording } from '../../utils/speech';
import { getPinyinTone } from '../../utils/pinyinSyllables';
import { buildRound, connectedTones, singleTones, toneReferences, pairedTones, optionReading } from './toneDrill';

test('The four reference tones have distinct contours and every prompt has both voice packs', () => {
  assert.deepEqual(singleTones.map(w => w.reading), ['shū', 'chá', 'shuǐ', 'huàn']);
  const all = [...singleTones, ...pairedTones];
  assert.equal(new Set(all.map(w => w.hanzi)).size, 12);
  for (const word of all) {
    assert.ok(lessonRecording(word.hanzi, 'xiaoxiao'));
    assert.ok(lessonRecording(word.hanzi, 'yunxi'));
    assert.equal(word.reading.split(' ').length, word.hanzi.length);
  }
});

test('Each randomised question has a single valid answer, including the neutral tone', () => {
  for (const q of buildRound([...singleTones, ...pairedTones, ...connectedTones])) {
    const choices = q.options.map(option => optionReading(q.word, option));
    assert.equal(new Set(choices).size, 4);
    assert.equal(choices.filter(s => s === q.word.reading).length, 1);
    assert.equal(optionReading(q.word, q.answer), q.word.reading);
    assert.equal(q.answer, q.word.reading.split(' ').map(getPinyinTone).join('-'));
    if (q.word.hanzi === '聪明') assert.equal(q.answer, '1-5');
  }
});

test('Connected prompts use complete recordings and distinguish the written and spoken readings', () => {
  const keys = new Map(Object.entries({
    你好: '2-3', 可以: '2-3', 一天: '4-1', 一样: '2-4',
    不是: '2-4', 不对: '2-4', 朋友: '2-5', 咱们: '2-5',
  }));
  const prompts = buildRound(connectedTones);
  assert.equal(prompts.length, keys.size);
  for (const { word, answer, options } of prompts) {
    assert.equal(keys.get(word.hanzi), answer, word.hanzi);
    keys.delete(word.hanzi);
    assert.ok(lessonRecording(word.hanzi), word.hanzi);
    assert.ok(options.includes(word.citation!.split(' ').map(getPinyinTone).join('-')), word.hanzi);
  }
});

test('A retry has only missed prompts, with fresh independent choices', () => {
  const words = [singleTones[2], pairedTones[0]];
  const round = buildRound(words);
  assert.deepEqual(round.map(q => q.word.hanzi).sort(), ['水', '温暖'].sort());
  assert.equal(words[0].hanzi, '水');
  assert.notEqual(round[0].options, buildRound([round[0].word])[0].options);
  assert.deepEqual(buildRound([]), []);
});

test('Mỗi nhóm nghe đối chiếu có bốn thanh theo thứ tự và bốn tệp phát âm khác nhau', () => {
  for (const { words } of toneReferences) {
    assert.deepEqual(words.map(w => getPinyinTone(w.reading)), [1, 2, 3, 4]);
    const urls = words.map(w => lessonRecording(w.hanzi, 'xiaoxiao', w.reading));
    assert.ok(urls.every(Boolean));
    assert.equal(new Set(urls).size, words.length);
  }
  assert.ok(lessonRecording('你忙吗？'));
});
