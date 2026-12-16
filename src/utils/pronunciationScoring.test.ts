import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPronunciationTips,
  normalizeTranscript,
  scoreBestAlternative,
  scoreSentence,
  splitInitialFinal,
} from './pronunciationScoring';

test('normalizes punctuation, spaces, full-width forms and digits', () => {
  assert.equal(normalizeTranscript('我 有 2 个，朋友！'), '我有二个朋友');
  assert.equal(normalizeTranscript('ＡＢ。'), 'AB');
});

test('exact reading scores every syllable green', () => {
  const r = scoreSentence('我是越南人。', 'Wǒ shì Yuènán rén.', '我是越南人');
  assert.equal(r.score, 100);
  assert.ok(r.syllables.every((s) => s.status === 'good'));
  assert.deepEqual(r.syllables.map((s) => s.pinyin), ['wǒ', 'shì', 'yuè', 'nán', 'rén']);
});

test('homophones are not punished (他/她, 在/再)', () => {
  const r = scoreSentence('她在家。', 'Tā zài jiā.', '他再家');
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.equal(r.syllables[0].reason, 'homophone');
  assert.equal(r.syllables[1].reason, 'homophone');
  assert.equal(r.syllables[2].reason, 'exact');
});

test('wrong tone is yellow, missing syllable is red', () => {
  const tone = scoreSentence('我想买书。', 'Wǒ xiǎng mǎi shū.', '我想卖书');
  assert.equal(tone.syllables[2].reason, 'tone');
  assert.equal(tone.syllables[2].status, 'warn');

  const missing = scoreSentence('我想喝茶。', 'Wǒ xiǎng hē chá.', '我想茶');
  assert.equal(missing.syllables[2].status, 'bad');
  assert.equal(missing.syllables[2].reason, 'missing');
  assert.equal(missing.syllables[3].status, 'good');
});

test('pinyin transcripts (with or without tone marks) are matched', () => {
  const marked = scoreSentence('你好', 'nǐ hǎo', 'nǐ hǎo');
  assert.ok(marked.score >= 95);
  const plain = scoreSentence('你好', 'nǐ hǎo', 'ni hao');
  assert.ok(plain.score >= 90, `plain ${plain.score}`);
});

test('numbered pinyin distinguishes a wrong tone from an unspecified one', () => {
  const correct = scoreSentence('水', 'shuǐ', 'shui3');
  assert.equal(correct.score, scoreSentence('水', 'shuǐ', 'shuǐ').score);
  assert.equal(correct.syllables[0].status, 'good');
  for (const spoken of ['shui1', 'shui5']) {
    const wrong = scoreSentence('水', 'shuǐ', spoken);
    assert.equal(wrong.syllables[0].reason, 'tone');
    assert.equal(wrong.syllables[0].status, 'warn');
    assert.equal(wrong.score, scoreSentence('水', 'shuǐ', 'shuī').score);
  }
  assert.deepEqual(scoreSentence('你好', 'ni3hao3', 'ni3hao4').syllables.map(s => s.status), ['good', 'warn']);
  assert.equal(scoreSentence('绿', 'lǜ', 'lv4').syllables[0].status, 'good');
  assert.equal(scoreSentence('绿', 'lǜ', 'lu4').syllables[0].reason, 'final');
});

test('typical Vietnamese initial confusion (sh → s) is flagged', () => {
  const r = scoreSentence('是', 'shì', '四');
  assert.equal(r.syllables[0].reason, 'initial');
  const tips = getPronunciationTips(r.syllables[0]);
  assert.ok(tips.some((t) => t.title.includes('uốn lưỡi')));
});

test('best alternative wins and empty input scores 0-ish', () => {
  const r = scoreBestAlternative('谢谢', 'xièxie', ['写写', '谢谢']);
  assert.equal(r.score, 100);
  const empty = scoreBestAlternative('谢谢', 'xièxie', []);
  assert.ok(empty.syllables.every((s) => s.reason === 'missing'));
  assert.deepEqual(splitInitialFinal('zhōng'), { initial: 'zh', final: 'ong' });
});

test('third-tone sandhi tip when two third tones meet', () => {
  const tips = getPronunciationTips({ pinyin: 'nǐ', reason: 'tone', heardPinyin: 'ní' }, 'hǎo');
  assert.ok(tips[0].tip.includes('ní hǎo'));
});
