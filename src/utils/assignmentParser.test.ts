import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSIGNMENT_TEXT_TEMPLATE,
  countAssignmentQuestions,
  EMPTY_ASSIGNMENT,
  getStoredAssignment,
  hasAssignmentQuestions,
  parseAssignmentContent,
  sanitizeAssignmentForPublic,
  type UploadedAssignmentPackage,
} from './assignmentParser';

test('no stored assignment means an empty assignment, never a sample one', () => {
  const pkg = getStoredAssignment();
  assert.equal(hasAssignmentQuestions(pkg), false);
  assert.equal(pkg, EMPTY_ASSIGNMENT);
});

test('parser reads the documented template: MC with answer, ordering and sentence writing', () => {
  const { pkg, warnings } = parseAssignmentContent(ASSIGNMENT_TEXT_TEMPLATE, 'de.txt', 'Buổi 1');
  assert.deepEqual(warnings, []);
  assert.equal(pkg.sessionTitle, 'Buổi 1');
  assert.equal(pkg.multipleChoiceList.length, 1);
  const mc = pkg.multipleChoiceList[0];
  assert.equal(mc.options.length, 4);
  assert.equal(mc.options.find((o) => o.isCorrect)?.key, 'A');
  assert.equal(mc.targetWord, '温暖');

  assert.equal(pkg.sentenceOrderingList.length, 1);
  const so = pkg.sentenceOrderingList[0];
  assert.deepEqual(so.correctTokens, ['我', '每天', '学习', '汉语']);
  assert.notDeepEqual(so.tokensShuffled, so.correctTokens);
  assert.deepEqual([...so.tokensShuffled].sort(), [...so.correctTokens].sort());
  assert.equal(so.vietnameseMeaning, 'Tôi học tiếng Trung mỗi ngày.');

  assert.equal(pkg.essayList.length, 1);
  assert.equal(pkg.essayList[0].targetWord, '温暖');
  assert.equal(pkg.essayList[0].meaning, 'ấm áp');
  assert.equal(countAssignmentQuestions(pkg), 3);
});

test('parser accepts a starred option as the answer and never guesses one', () => {
  const text = ['1. 我___学生。', 'A. 是', '*B. 在', 'C. 有', '', 'Câu 2: 你好吗？', 'A. 好', 'B. 不'].join('\n');
  const { pkg, warnings } = parseAssignmentContent(text, '', '');
  assert.equal(pkg.multipleChoiceList.length, 1);
  assert.equal(pkg.multipleChoiceList[0].options.find((o) => o.isCorrect)?.key, 'B');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Đáp án/);
});

test('text without recognisable questions yields no questions (no sample fallback)', () => {
  const { pkg } = parseAssignmentContent('Bài tập về nhà buổi 14, các em làm đầy đủ nhé.', 'x.docx', 'Buổi 14');
  assert.equal(countAssignmentQuestions(pkg), 0);
});

test('sanitizeAssignmentForPublic strips raw source text and answer-bearing hints', () => {
  const pkg: UploadedAssignmentPackage = {
    id: 'a1',
    fileName: 'de.txt',
    fileType: 'pasted',
    sessionTitle: 'Buổi 1',
    sessionNumber: 1,
    uploadedAt: '2026-01-01T00:00:00.000Z',
    dueDate: '',
    teacherName: 'Giáo viên',
    rawContent: 'Câu 1: ...\nĐáp án: A',
    multipleChoiceList: [
      {
        id: 'mc1',
        type: 'meaning',
        targetWord: '温暖',
        question: '温暖 nghĩa là gì?',
        options: [
          { key: 'A', label: 'ấm áp', isCorrect: true },
          { key: 'B', label: 'lạnh', isCorrect: false },
        ],
        explanation: 'Đáp án A vì 温暖 là ấm áp.',
        grammarTip: 'Gợi ý lộ đáp án.',
      },
    ],
    sentenceOrderingList: [
      {
        id: 'so1',
        targetWord: '学习',
        vietnameseMeaning: 'Tôi học tiếng Trung mỗi ngày.',
        pinyin: 'Wǒ měitiān xuéxí Hànyǔ.',
        correctTokens: ['我', '每天', '学习', '汉语'],
        tokensShuffled: ['汉语', '学习', '每天', '我'],
        explanation: 'Thứ tự đúng là 我每天学习汉语。',
        grammarTip: 'Chủ ngữ đứng đầu.',
        modelSentence: '我每天学习汉语。',
      },
    ],
    essayList: [
      {
        id: 'es1',
        targetWord: '温暖',
        pinyin: 'wēnnuǎn',
        meaning: 'ấm áp',
        suggestedPrompt: 'Đặt câu với 温暖',
        sampleSentence: '春天很温暖。',
        samplePinyin: 'Chūntiān hěn wēnnuǎn.',
        sampleTranslation: 'Mùa xuân rất ấm áp.',
      },
    ],
  };

  const publicPkg = sanitizeAssignmentForPublic(pkg);
  const serialized = JSON.stringify(publicPkg);
  assert.equal(publicPkg.rawContent, undefined);
  assert.ok(!serialized.includes('Đáp án: A'));
  assert.ok(!serialized.includes('我每天学习汉语'));
  assert.ok(!serialized.includes('春天很温暖'));
  assert.equal(publicPkg.multipleChoiceList[0].explanation, '');
  assert.equal(publicPkg.multipleChoiceList[0].options[0].isCorrect, false);
  assert.equal(publicPkg.sentenceOrderingList[0].pinyin, '');
  assert.equal(publicPkg.essayList[0].sampleTranslation, '');
  // The prompt itself stays: students still need the question.
  assert.equal(publicPkg.sentenceOrderingList[0].vietnameseMeaning, 'Tôi học tiếng Trung mỗi ngày.');
});
