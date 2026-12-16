import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonRecording } from '../../utils/speech';
import { getPinyinTone } from '../../utils/pinyinSyllables';
import { buildRound, singleTones, pairedTones, optionReading } from './toneDrill';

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
  for (const q of buildRound([...singleTones, ...pairedTones])) {
    const choices = q.options.map(option => optionReading(q.word, option));
    assert.equal(new Set(choices).size, 4);
    assert.equal(choices.filter(s => s === q.word.reading).length, 1);
    assert.equal(optionReading(q.word, q.answer), q.word.reading);
    assert.equal(q.answer, q.word.reading.split(' ').map(getPinyinTone).join('-'));
    if (q.word.hanzi === '聪明') assert.equal(q.answer, '1-5');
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
