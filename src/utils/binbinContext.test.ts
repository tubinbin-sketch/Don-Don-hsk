import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VOCAB_SLIDES } from '../data/chineseData';
import { contextSuggestionsFor, looksLikePinyin, splitReplyIntoSegments } from './binbinContext';

test('suggestions for 温暖: compare with 暖和, three sentences, 暖 vs 爱', () => {
  const slide = INITIAL_VOCAB_SLIDES.find((s) => s.hanzi === '温暖')!;
  const labels = contextSuggestionsFor(slide).map((s) => s.label);
  assert.deepEqual(labels, ['Phân biệt 温暖 và 暖和', 'Đặt 3 câu với 温暖', 'Mẹo nhớ chữ 暖 không nhầm với 爱']);
  assert.deepEqual(contextSuggestionsFor(null), []);
});

test('pinyin detection separates pinyin from Vietnamese', () => {
  assert.equal(looksLikePinyin('Wǒ hěn hǎo.'), true);
  assert.equal(looksLikePinyin('(chūntiān)'), true);
  assert.equal(looksLikePinyin('Tôi rất khỏe.'), false);
  assert.equal(looksLikePinyin('温暖'), false);
});

test('splits one-line and multi-line examples out of a reply', () => {
  const reply = [
    'Đây là 3 câu ví dụ:',
    '1. 春天的阳光很温暖。(Chūntiān de yángguāng hěn wēnnuǎn.) – Nắng mùa xuân rất ấm áp.',
    '2. 他的话温暖了我的心。',
    'Tā de huà wēnnuǎnle wǒ de xīn.',
    'Lời anh ấy sưởi ấm trái tim tôi.',
    'Chúc bạn học tốt!',
  ].join('\n');
  const segs = splitReplyIntoSegments(reply);
  assert.deepEqual(segs.map((s) => s.kind), ['text', 'example', 'example', 'text']);
  const [, a, b] = segs as Extract<(typeof segs)[number], { kind: 'example' }>[];
  assert.equal(a.hanzi, '春天的阳光很温暖。');
  assert.equal(a.pinyin, 'Chūntiān de yángguāng hěn wēnnuǎn.');
  assert.equal(a.meaning, 'Nắng mùa xuân rất ấm áp.');
  assert.equal(b.hanzi, '他的话温暖了我的心。');
  assert.equal(b.meaning, 'Lời anh ấy sưởi ấm trái tim tôi.');
});

test('lines that only mention a word stay as text', () => {
  const segs = splitReplyIntoSegments('Từ “温暖” nghĩa là ấm áp.\n温 = ấm');
  assert.deepEqual(segs.map((s) => s.kind), ['text', 'text']);
});
