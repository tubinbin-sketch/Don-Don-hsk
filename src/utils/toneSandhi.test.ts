import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeConnectedTones, analyzeToneSandhi, getToneReadingHint } from './toneSandhi';

test('Unstressed 一 and 不 in conversational patterns take precedence over the following tone', () => {
  for (const [hanzi, pinyin, spoken] of [
    ['看一看', 'kànyīkàn', 'kàn yi kàn'],
    ['想一想', 'xiǎng yì xiǎng', 'xiǎng yi xiǎng'],
    ['试一试', 'shi4yi1shi4', 'shì yi shì'],
    ['是不是', 'shì bú shì', 'shì bu shì'],
    ['好不好', 'hǎo bù hǎo', 'hǎo bu hǎo'],
    ['看不见', 'kàn bù jiàn', 'kàn bu jiàn'],
    ['听不懂', 'tīng bù dǒng', 'tīng bu dǒng'],
    ['對不起', 'duì bù qǐ', 'duì bu qǐ'],
  ]) {
    const hint = getToneReadingHint(hanzi, pinyin);
    assert.equal(hint?.spokenPinyin, spoken, hanzi);
    assert.match(hint!.explanationVi, /nhẹ/);
  }
  assert.equal(analyzeToneSandhi('看，一看', 'kàn yī kàn').spokenPinyin, 'kàn yí kàn');
  assert.equal(analyzeToneSandhi('是，不是', 'shì bù shì').spokenPinyin, 'shì bú shì');
  assert.equal(analyzeToneSandhi('一百一', 'yī bǎi yī').spokenPinyin, 'yì bǎi yī');
});

test('Linked explanations and displayed readings agree even for overlapping changes', () => {
  const umbrella = analyzeConnectedTones('一把伞', ['yī', 'bǎ', 'sǎn']);
  assert.deepEqual(umbrella.spoken, ['yì', 'bá', 'sǎn']);
  assert.deepEqual(umbrella.sandhiRules.map(r => r.spokenPinyin), ['yì bá', 'bá sǎn']);
  const question = analyzeConnectedTones('可不可以', ['kě', 'bù', 'kě', 'yǐ']);
  assert.deepEqual(question.spoken, ['kě', 'bu', 'ké', 'yǐ']);
  for (const rule of question.sandhiRules) {
    assert.equal(question.spoken.slice(rule.startHanziIndex, rule.endHanziIndex + 1).join(' '), rule.spokenPinyin);
  }
});

test('T3 grouping respects common word boundaries, punctuation and non-BMP Hanzi', () => {
  assert.equal(analyzeToneSandhi('我很好', 'wǒ hěn hǎo').spokenPinyin, 'wǒ hén hǎo');
  assert.equal(analyzeToneSandhi('买水果', 'mǎi shuǐ guǒ').spokenPinyin, 'mǎi shuí guǒ');
  assert.equal(analyzeToneSandhi('我\n很好', 'wǒ hěn hǎo').spokenPinyin, 'wǒ hén hǎo');
  const phrase = analyzeConnectedTones('𠮷。你　好！买水果', ['jí', 'nǐ', 'hǎo', 'mǎi', 'shuǐ', 'guǒ']);
  assert.deepEqual(phrase.sandhiRules.map(r => [r.startHanziIndex, r.phrase]), [[1, '你好'], [4, '水果']]);
});

test('Short dictionary hints handle neutral tones without inventing missing pinyin', () => {
  assert.equal(getToneReadingHint('喜欢', 'xǐhuan')?.ruleTitle, 'Thanh nhẹ');
  assert.equal(getToneReadingHint('老师', 'lǎoshī')?.ruleTitle, 'Nửa thanh 3');
  assert.equal(getToneReadingHint('一个', 'yī ge')?.spokenPinyin, 'yí ge');
  assert.match(getToneReadingHint('一个', 'yī ge')!.explanationVi, /gốc.*4/);
  assert.equal(getToneReadingHint('朋友们', 'péng you men')?.ruleTitle, 'Thanh nhẹ');
  for (const [hanzi, pinyin] of [
    ['第一天', 'dì yī tiān'], ['不！对', 'bù duì'], ['你好', 'ni hao'], ['你好', 'nǐ'],
    ['你', 'nǐ hǎo'], ['你\n好', 'nǐ hǎo'], ['我', 'wǒ'], ['朋友', 'peng you'],
  ]) assert.equal(getToneReadingHint(hanzi, pinyin), null);
});
