import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeToneSandhiAndProsody,
  computePassageHskCoverage,
  evaluateShadowingTake3Metrics,
  generateAiShadowingPassageLocally,
  getHskUnderlineClass,
  shouldDisplayTokenPinyin,
  TODAII_GRADED_SHADOWING_ARTICLES,
  tokenizeShadowSentenceWithHsk,
  toSimplifiedHanzi,
  toTraditionalHanzi,
} from './shadowingAdvancedEngine';

test('Tone Sandhi: detects 3 + 3 -> 2 + 3, 不 before tone 4 -> bú, and 一 -> yí / yì', () => {
  // 1. 3 + 3 -> 2 + 3 (你好 nǐ hǎo -> ní hǎo)
  const s1 = analyzeToneSandhiAndProsody('你好！', 'Nǐ hǎo!');
  assert.ok(s1.sandhiRules.some((r) => r.phrase === '你好' && r.ruleType === 'third-tone'));
  const nihaoRule = s1.sandhiRules.find((r) => r.phrase === '你好')!;
  assert.match(nihaoRule.spokenPinyin.toLowerCase(), /^ní\s+hǎo$/);

  // 2. 不 before tone 4 -> bú (不对 bú duì, 不要 bú yào)
  const s2 = analyzeToneSandhiAndProsody('不要放弃。', 'Bù yào fàngqì.');
  assert.ok(s2.sandhiRules.some((r) => r.phrase === '不要' && r.ruleType === 'bu-sandhi'));
  const buRule = s2.sandhiRules.find((r) => r.phrase === '不要')!;
  assert.match(buRule.spokenPinyin.toLowerCase(), /^bú\s+yào$/);

  // 3. 一 before tone 4 -> yí (一个 yí gè) and before tone 1 -> yì (一天 yì tiān)
  const s3 = analyzeToneSandhiAndProsody('一个人工作一天。', 'Yī gè rén gōngzuò yī tiān.');
  const yiGe = s3.sandhiRules.find((r) => r.phrase === '一个');
  const yiTian = s3.sandhiRules.find((r) => r.phrase === '一天');
  assert.ok(yiGe, 'Expected 一个 sandhi rule');
  assert.ok(yiTian, 'Expected 一天 sandhi rule');
  assert.match(yiGe.spokenPinyin.toLowerCase(), /^yí\s+gè$/);
  assert.match(yiTian.spokenPinyin.toLowerCase(), /^yì\s+tiān$/);

  // Prosody pause markers
  assert.ok(s3.annotatedHanzi.includes('//'));

  // 4. Punctuation boundary: 3 + 3 does NOT cross punctuation (e.g. 好！请 in 你好！请问你想喝什么奶茶？)
  const s4 = analyzeToneSandhiAndProsody(
    '你好！请问你想喝什么奶茶？',
    'Nǐ hǎo! Qǐngwèn nǐ xiǎng hē shénme nǎichá?'
  );
  assert.ok(s4.sandhiRules.some((r) => r.phrase === '你好'));
  assert.ok(s4.sandhiRules.some((r) => r.phrase === '你想'));
  assert.equal(
    s4.sandhiRules.some((r) => r.phrase === '好请'),
    false,
    'Sandhi must not cross punctuation boundary ！'
  );
});

test('shadowing distinguishes citation from spoken pinyin in a sequence of tone changes', () => {
  const result = analyzeToneSandhiAndProsody('请给我一杯水。', 'Qǐng gěi wǒ yì bēi shuǐ.');
  assert.equal(result.spokenPinyinLine, 'Qíng géi wǒ yì bēi shuǐ');
  assert.deepEqual(result.sandhiRules.map(r => [r.phrase, r.originalPinyin, r.spokenPinyin]), [
    ['请给我', 'Qǐng gěi wǒ', 'Qíng géi wǒ'],
    ['一杯', 'yī bēi', 'yì bēi'],
  ]);
  const separated = analyzeToneSandhiAndProsody('第一天，不来。你，好！', 'Dìyī tiān, bù lái. Nǐ, hǎo!');
  assert.deepEqual(separated.sandhiRules, []);
});

test('shadowing keeps a neutral 一 and avoids false third tones in 游泳', () => {
  const result = analyzeToneSandhiAndProsody('看一看，游泳。', 'Kàn yi kàn, yóu yǒng.');
  assert.equal(result.spokenPinyinLine, 'Kàn yi kàn yóu yǒng');
  assert.deepEqual(result.sandhiRules, []);
});

test('the shadowing pinyin toggle uses the same base and spoken tones as the explanation', () => {
  const { words } = tokenizeShadowSentenceWithHsk('一杯水，不要。', 'yì bēi shuǐ, bú yào.');
  const chars = words.flatMap(w => w.chars);
  assert.deepEqual(chars.map(c => c.pinyin), ['yī', 'bēi', 'shuǐ', 'bù', 'yào']);
  assert.deepEqual(chars.map(c => c.spokenPinyin), ['yì', 'bēi', 'shuǐ', 'bú', 'yào']);
});

test('Adaptive Pinyin filter & HSK level underline highlighter work accurately', () => {
  // Filter 'all' shows everything, 'none' hides everything, numeric threshold >= X masks lower levels
  assert.equal(shouldDisplayTokenPinyin(1, 'all'), true);
  assert.equal(shouldDisplayTokenPinyin(6, 'none'), false);
  assert.equal(shouldDisplayTokenPinyin(1, 3), false);
  assert.equal(shouldDisplayTokenPinyin(2, 3), false);
  assert.equal(shouldDisplayTokenPinyin(3, 3), true);
  assert.equal(shouldDisplayTokenPinyin(5, 3), true);

  assert.equal(getHskUnderlineClass(2, 'none', 3), '');
  assert.equal(getHskUnderlineClass(2, 'target-and-above', 3), '');
  assert.match(getHskUnderlineClass(3, 'target-and-above', 3), /underline/);
  assert.match(getHskUnderlineClass(1, 'all', 3), /emerald/);
});

test('Simplified <-> Traditional script conversion & word tokenization', () => {
  const trad = toTraditionalHanzi('认识新朋友，学习汉语');
  assert.ok(trad.includes('認識'));
  assert.ok(trad.includes('學習漢語'));
  assert.equal(toSimplifiedHanzi(trad), '认识新朋友，学习汉语');

  const { words } = tokenizeShadowSentenceWithHsk(
    '我对中国文化很感兴趣。',
    'Wǒ duì Zhōngguó wénhuà hěn gǎn xìngqù.'
  );
  const nonPunct = words.filter((w) => !w.isPunctuation);
  assert.ok(nonPunct.some((w) => w.hanzi === '中国' && w.hskLevel === 1));
  assert.ok(nonPunct.some((w) => w.hanzi === '文化' && w.hskLevel === 3));
});

test('3-Metric Pronunciation & Prosody Scorer computes Accuracy, Tone & Fluency', () => {
  const exact = evaluateShadowingTake3Metrics({
    targetHanzi: '我是越南人。',
    targetPinyin: 'Wǒ shì Yuènán rén.',
    alternatives: ['我是越南人'],
    spokenDurationMs: 2000,
    expectedDurationMs: 2000,
  });
  assert.equal(exact.totalScore, 100);
  assert.equal(exact.accuracyScore, 100);
  assert.equal(exact.toneScore, 100);
  assert.equal(exact.fluencyScore, 100);

  const toneError = evaluateShadowingTake3Metrics({
    targetHanzi: '我想买书。',
    targetPinyin: 'Wǒ xiǎng mǎi shū.',
    alternatives: ['我想卖书'],
    spokenDurationMs: 3600,
    expectedDurationMs: 1800,
  });
  assert.ok(toneError.accuracyScore > toneError.toneScore, 'Segmental accuracy should exceed tone score when only tone differs');
  assert.ok(toneError.fluencyScore < 100, 'Slow hesitant pacing should reduce fluency score');
});

test('Graded Todaii-style library has >= 6 articles spanning HSK 1 through HSK 6 and calculates coverage', () => {
  assert.ok(TODAII_GRADED_SHADOWING_ARTICLES.length >= 6);
  for (let lv = 1; lv <= 6; lv++) {
    assert.ok(
      TODAII_GRADED_SHADOWING_ARTICLES.some((a) => a.hskLevel === lv),
      `Expected at least one graded article at HSK ${lv}`
    );
  }

  const hsk1Article = TODAII_GRADED_SHADOWING_ARTICLES.find((a) => a.hskLevel === 1)!;
  const cov1 = computePassageHskCoverage(hsk1Article.lines, 2);
  assert.ok(cov1.coveragePercent >= 70, `Expected high HSK 1-2 coverage, got ${cov1.coveragePercent}%`);

  const aiDialogue = generateAiShadowingPassageLocally({
    hskLevel: 3,
    topic: 'doi-song',
    format: 'dialogue',
    targetWords: ['温暖', '坚持'],
  });
  assert.equal(aiDialogue.format, 'dialogue');
  assert.ok(aiDialogue.lines.some((l) => l.speaker === 'A'));
  assert.ok(aiDialogue.lines.some((l) => l.speaker === 'B'));
  assert.ok(aiDialogue.lines.some((l) => l.hanzi.includes('温暖')));
});
