import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { lessonRecording } from './speech';
import test from 'node:test';
import { STARTER_DECK } from './starterDeck';
import { EVERYDAY_SHADOWING } from '../data/shadowingEveryday';
import { SMART_HANZI_DICTIONARY } from './chineseEngine';
import { alignPinyinToChars } from './pinyinSyllables';
import { buildShadowingLibrary, HSK_LEVELS } from './shadowing';
import { tokenizeShadowSentenceWithHsk } from './shadowingAdvancedEngine';

test('Câu giao tiếp hiển thị đủ 5 tình huống hỏi đáp mỗi cấp sau khi gộp bài học và từ điển', () => {
  const library = buildShadowingLibrary({ slides: STARTER_DECK, dictionary: SMART_HANZI_DICTIONARY });
  const added = library.filter(row => row.source === 'everyday');
  assert.equal(added.length, EVERYDAY_SHADOWING.length);
  assert.equal(new Set(library.map(row => row.id)).size, library.length);
  for (const level of HSK_LEVELS) {
    const sentences = library.filter(row => row.level === level);
    const pairs = sentences.filter(row => row.source === 'everyday');
    assert.ok(pairs.length >= 10 && pairs.length % 2 === 0);
    assert.deepEqual(sentences.slice(-pairs.length), pairs, 'Nhóm giao tiếp đứng sau các câu cũ');
    const topics = new Set<string>();
    for (let i = 0; i < pairs.length; i += 2) {
      const question = pairs[i], answer = pairs[i + 1];
      const topic = question.sourceLabel.split(' · ')[0];
      topics.add(topic);
      assert.equal(question.sourceLabel, topic + ' · Hỏi');
      assert.equal(answer.sourceLabel, topic + ' · Đáp');
      assert.match(question.hanzi, /？$/);
      assert.match(answer.hanzi, /[。？！]$/);
    }
    assert.ok(topics.size >= 5);
  }
});

test('Câu giao tiếp có nghĩa tiếng Việt, pinyin khớp từng chữ và đọc đúng từ đa âm', () => {
  for (const row of EVERYDAY_SHADOWING) {
    const chars = Array.from(row.hanzi.replace(/[^\p{Script=Han}]/gu, ''));
    assert.ok(row.meaning.trim());
    assert.ok(alignPinyinToChars(row.pinyin, chars.length), row.hanzi);
  }
  for (const [word, expected] of [['还书', 'huán shū'], ['银行', 'yín háng'], ['重新', 'chóng xīn'], ['尽量', 'jǐn liàng']]) {
    const { hanzi, pinyin } = EVERYDAY_SHADOWING.find(row => row.hanzi.includes(word))!;
    const { words } = tokenizeShadowSentenceWithHsk(hanzi, pinyin);
    const chars = words.flatMap(w => w.chars);
    const start = chars.map(c => c.char).join('').indexOf(word);
    assert.equal(chars.slice(start, start + word.length).map(c => c.spokenPinyin).join(' '), expected);
  }
});

test('Cả 30 cặp hỏi đáp và ba câu mở đầu mỗi cấp đều có bản đọc cục bộ', () => {
  const library = buildShadowingLibrary({ slides: STARTER_DECK, dictionary: SMART_HANZI_DICTIONARY });
  const opening = HSK_LEVELS.flatMap(level => library.filter(s => s.level === level).slice(0, 3));
  assert.equal(new Set(EVERYDAY_SHADOWING.map(s => lessonRecording(s.hanzi))).size, 60);
  for (const { hanzi } of [...EVERYDAY_SHADOWING, ...opening]) {
    const recording = lessonRecording(hanzi);
    assert.ok(recording && statSync('public' + recording.split('?')[0]).size > 1000, hanzi);
  }
});

test('Biến điệu tôn trọng nhóm từ trong bản đọc giao tiếp', () => {
  for (const [phrase, expected] of [
    ['上午九点', 'shàng wǔ jiú diǎn'], ['也可以', 'yě ké yǐ'],
    ['下午五点以前', 'xià wǔ wú diǎn yǐ qián'], ['万一', 'wàn yī'],
    ['影响理解', 'yíng xiǎng lí jiě'], ['正好可以', 'zhèng hǎo ké yǐ'],
    ['采访里有几', 'cái fáng lǐ yóu jǐ'],
  ]) {
    const { hanzi, pinyin } = EVERYDAY_SHADOWING.find(row => row.hanzi.includes(phrase))!;
    const chars = tokenizeShadowSentenceWithHsk(hanzi, pinyin).words.flatMap(w => w.chars);
    const start = chars.map(c => c.char).join('').indexOf(phrase);
    assert.equal(chars.slice(start, start + phrase.length).map(c => c.spokenPinyin.toLowerCase()).join(' '), expected, phrase);
  }
});
