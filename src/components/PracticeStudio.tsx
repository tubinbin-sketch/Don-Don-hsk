import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  EyeOff,
  FileCheck2,
  HelpCircle,
  Image as ImageIcon,
  ListChecks,
  Mic,
  MicOff,
  Music2,
  PenTool,
  Play,
  Puzzle,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import { useReveal } from '../hooks/useReveal';
import type { VocabSlide } from '../data/chineseData';
import { appStore } from '../context/AppStoreContext';
import {
  analyzeToneSandhi,
  applySrsRatingToRecords,
  evaluateSentenceBuilderOrder,
  HSK3_SENTENCE_BUILDER_CHALLENGES,
  loadStoredSrsRecords,
  recordDailyWordReview,
  recordFlashcardReview,
  saveStoredSrsRecords,
  type SentenceBuilderEvaluation,
  type SrsRating,
} from '../utils/hskStudyHelpers';
import {
  isSpeechRecognitionSupported,
  playGentleChime,
  speakChinese,
  startChineseSpeechRecognition,
} from '../utils/speech';
import { getAuthBearerHeaders } from '../utils/chineseEngine';
import {
  executeOptimizedGeminiCall,
  fetchWithGeminiRetryBackoff,
} from '../utils/geminiClientOptimizer';
import { recordDailyQuestProgress } from '../utils/storageService';
import { SlideIllustration } from './SlideIllustration';
import { ArenaSentenceBuilderSection } from './arena/ArenaSentenceBuilderSection';
import { ArenaSpeedTestSection } from './arena/ArenaSpeedTestSection';
import { SPEED_TEST_10_QUESTIONS } from './arena/arenaDataAndHelpers';
import { MiZiGeBackdrop } from './ui/MiZiGe';
import { Tabs } from './ui';

type PracticeTab =
  | 'ghep-cau'
  | 'trac-nghiem'
  | 'dien-tu'
  | 'phan-xa-thanh'
  | 'viet-chu-mu'
  | 'cham-viet-ai'
  | 'luyen-thi-hskk';

const TABS: { id: PracticeTab; label: string; icon: typeof Puzzle }[] = [
  { id: 'ghep-cau', label: 'Ghép câu', icon: Puzzle },
  { id: 'trac-nghiem', label: 'Trắc nghiệm nhanh', icon: ListChecks },
  { id: 'dien-tu', label: 'Điền từ (Cloze)', icon: HelpCircle },
  { id: 'phan-xa-thanh', label: 'Phản xạ Thanh điệu', icon: Music2 },
  { id: 'viet-chu-mu', label: 'Viết chữ mù & 2 chiều', icon: EyeOff },
  { id: 'cham-viet-ai', label: 'Chấm viết HSK AI', icon: FileCheck2 },
  { id: 'luyen-thi-hskk', label: 'Luyện thi HSKK & Phản xạ 60s', icon: Mic },
];

const QUIZ_SECONDS = 15 * 60;

export interface ClozeQuestion {
  id: string;
  sentenceWithBlank: string;
  pinyinHint: string;
  vietnameseTranslation: string;
  correctWord: string;
  options: string[];
  grammarNote: string;
}

export const CLOZE_QUESTIONS: ClozeQuestion[] = [
  {
    id: 'cloze-1',
    sentenceWithBlank: '我买了一本汉越____，用来查生词。',
    pinyinHint: 'Wǒ mǎile yì běn Hànyuè ____, yòng lái chá shēngcí.',
    vietnameseTranslation: 'Tôi đã mua một cuốn từ điển Hán-Việt để tra từ mới.',
    correctWord: '词典',
    options: ['词典', '温暖', '银行', '打算'],
    grammarNote: 'Lượng từ "本" (běn) đi với danh từ chỉ sách vở, từ điển (词典 cídiǎn).',
  },
  {
    id: 'cloze-2',
    sentenceWithBlank: '春天的阳光非常____，让人觉得很舒服。',
    pinyinHint: 'Chūntiān de yángguāng fēicháng ____, ràng rén juéde hěn shūfu.',
    vietnameseTranslation: 'Ánh nắng mùa xuân vô cùng ấm áp, khiến người ta cảm thấy rất dễ chịu.',
    correctWord: '温暖',
    options: ['温暖', '词典', '担心', '方便'],
    grammarNote: 'Phó từ chỉ mức độ "非常" đứng trước tính từ song âm tiết "温暖" (wēnnuǎn - ấm áp).',
  },
  {
    id: 'cloze-3',
    sentenceWithBlank: '请问，附近有中国____吗？我想换一点人民币。',
    pinyinHint: 'Qǐngwèn, fùjìn yǒu Zhōngguó ____ ma? Wǒ xiǎng huàn yìdiǎn Rénmínbì.',
    vietnameseTranslation: 'Xin hỏi gần đây có Ngân hàng Trung Quốc không? Tôi muốn đổi một ít Nhân dân tệ.',
    correctWord: '银行',
    options: ['银行', '环境', '行李', '经理'],
    grammarNote: 'Trong từ "银行" (yínháng - ngân hàng), chữ 行 đọc là háng (ngành nghề).',
  },
  {
    id: 'cloze-4',
    sentenceWithBlank: '今天作业我已经写____了，可以去打篮球吗？',
    pinyinHint: 'Jīntiān zuòyè wǒ yǐjīng xiě ____ le, kěyǐ qù dǎ lánqiú ma?',
    vietnameseTranslation: 'Bài tập hôm nay con đã viết xong rồi, có thể đi chơi bóng rổ không?',
    correctWord: '完',
    options: ['完', '到', '懂', '清楚'],
    grammarNote: 'Bổ ngữ kết quả "写完" (viết xong) diễn tả hành động đã hoàn tất.',
  },
];

export interface ToneDrillItem {
  id: string;
  hanzi: string;
  baseSyllable: string;
  correctPinyin: string;
  correctTonePattern: string;
  meaning: string;
  options: { label: string; tonePattern: string }[];
}

export const TONE_DRILL_ITEMS: ToneDrillItem[] = [
  {
    id: 'tone-1',
    hanzi: '词典',
    baseSyllable: 'ci dian',
    correctPinyin: 'cídiǎn',
    correctTonePattern: '2-3',
    meaning: 'từ điển (Thanh 2 + Thanh 3)',
    options: [
      { label: 'cídiǎn (Thanh 2 + Thanh 3)', tonePattern: '2-3' },
      { label: 'cīdiàn (Thanh 1 + Thanh 4)', tonePattern: '1-4' },
      { label: 'cǐdián (Thanh 3 + Thanh 2)', tonePattern: '3-2' },
      { label: 'cìdiǎn (Thanh 4 + Thanh 3)', tonePattern: '4-3' },
    ],
  },
  {
    id: 'tone-2',
    hanzi: '温暖',
    baseSyllable: 'wen nuan',
    correctPinyin: 'wēnnuǎn',
    correctTonePattern: '1-3',
    meaning: 'ấm áp (Thanh 1 + Thanh 3)',
    options: [
      { label: 'wēnnuǎn (Thanh 1 + Thanh 3)', tonePattern: '1-3' },
      { label: 'wénnuàn (Thanh 2 + Thanh 4)', tonePattern: '2-4' },
      { label: 'wěnnuǎn (Thanh 3 + Thanh 3)', tonePattern: '3-3' },
      { label: 'wènnuān (Thanh 4 + Thanh 1)', tonePattern: '4-1' },
    ],
  },
  {
    id: 'tone-3',
    hanzi: '银行',
    baseSyllable: 'yin hang',
    correctPinyin: 'yínháng',
    correctTonePattern: '2-2',
    meaning: 'ngân hàng (Thanh 2 + Thanh 2)',
    options: [
      { label: 'yínháng (Thanh 2 + Thanh 2)', tonePattern: '2-2' },
      { label: 'yīnháng (Thanh 1 + Thanh 2)', tonePattern: '1-2' },
      { label: 'yínhàng (Thanh 2 + Thanh 4)', tonePattern: '2-4' },
      { label: 'yǐnxíng (Thanh 3 + Thanh 2)', tonePattern: '3-2' },
    ],
  },
  {
    id: 'tone-4',
    hanzi: '漂亮',
    baseSyllable: 'piao liang',
    correctPinyin: 'piàoliang',
    correctTonePattern: '4-5',
    meaning: 'xinh đẹp (Thanh 4 + Thanh nhẹ)',
    options: [
      { label: 'piàoliang (Thanh 4 + Thanh nhẹ)', tonePattern: '4-5' },
      { label: 'piāoliàng (Thanh 1 + Thanh 4)', tonePattern: '1-4' },
      { label: 'piǎoliáng (Thanh 3 + Thanh 2)', tonePattern: '3-2' },
      { label: 'piàoliàng (Thanh 4 + Thanh 4)', tonePattern: '4-4' },
    ],
  },
];

export interface WritingEvaluationResult {
  score: number;
  grammarScore: number;
  vocabScore: number;
  naturalnessScore: number;
  correctedSentence: string;
  feedback: string;
  matchedKeywords: string[];
}

export function evaluateWritingLocally(
  sentence: string,
  targetKeywords: string[]
): WritingEvaluationResult {
  const clean = sentence.trim();
  const matchedKeywords = targetKeywords.filter((kw) => clean.includes(kw));
  const hasPunctuation = /[。！？!?]$/.test(clean);
  const charLen = Array.from(clean).length;

  const vocabScore = Math.min(
    100,
    Math.round((matchedKeywords.length / Math.max(1, targetKeywords.length)) * 85) +
      (charLen >= 8 ? 15 : 5)
  );
  const grammarScore = Math.min(
    100,
    (charLen >= 6 ? 78 : 55) + (hasPunctuation ? 12 : 0) + (matchedKeywords.length > 0 ? 10 : 0)
  );
  const naturalnessScore = Math.min(100, Math.round((vocabScore + grammarScore) / 2));
  const score = Math.round(grammarScore * 0.4 + vocabScore * 0.35 + naturalnessScore * 0.25);

  const correctedSentence = hasPunctuation ? clean : `${clean}。`;
  const missing = targetKeywords.filter((k) => !matchedKeywords.includes(k));
  const feedback =
    missing.length === 0
      ? `Câu văn sử dụng đầy đủ từ mục tiêu (${matchedKeywords.join(', ')}) đúng ngữ cảnh HSK 3.0. Cấu trúc mạch lạc và tự nhiên!`
      : `Bạn đã dùng được ${matchedKeywords.length}/${targetKeywords.length} từ khóa. Gợi ý bổ sung từ "${missing.join(', ')}" và kiểm tra dấu câu cuối câu để đạt điểm tối đa.`;

  return {
    score,
    grammarScore,
    vocabScore,
    naturalnessScore,
    correctedSentence,
    feedback,
    matchedKeywords,
  };
}

export type HskkPartId = 'part1-repeat' | 'part2-picture' | 'part3-open-45s';

export interface HskkEvaluationResult {
  totalScore: number;
  fluencyScore: number;
  toneSandhiScore: number;
  hsk3VocabCount: number;
  hsk3VocabMatched: string[];
  hsk3VocabScore: number;
  toneSandhiNotes: string[];
  transcript: string;
  feedbackVi: string;
}

export function evaluateHskkSpeakingResponse(params: {
  partId: HskkPartId;
  transcript: string;
  expectedSentence?: string;
  targetWords: string[];
  lessonWords: string[];
  spokenSeconds?: number;
}): HskkEvaluationResult {
  const clean = (params.transcript || '').trim();
  const cjkChars = Array.from(clean).filter((ch) => /[\u3400-\u9fff]/.test(ch));
  const poolSet = new Set<string>(
    [...params.targetWords, ...params.lessonWords, '温暖', '词典', '银行', '学习', '朋友', '习惯', '准备', '环境']
      .map((w) => w.trim())
      .filter(Boolean)
  );

  const matchedWords: string[] = [];
  poolSet.forEach((word) => {
    if (clean.includes(word)) {
      matchedWords.push(word);
    }
  });

  // 1. Fluency score (Độ trôi chảy)
  const expectedLen = params.expectedSentence
    ? Array.from(params.expectedSentence).filter((ch) => /[\u3400-\u9fff]/.test(ch)).length
    : 12;
  const lengthRatio = Math.min(1.15, cjkChars.length / Math.max(4, expectedLen));
  const paceBonus =
    params.spokenSeconds && params.spokenSeconds >= 2 && params.spokenSeconds <= 45 ? 12 : 8;
  const fluencyScore = Math.min(
    100,
    Math.max(45, Math.round(lengthRatio * 78 + paceBonus + (matchedWords.length > 0 ? 6 : 0)))
  );

  // 2. Tone Sandhi & Phonological accuracy (Chuẩn thanh điệu - Tone Sandhi)
  const toneSandhiNotes: string[] = [];
  if (clean.includes('一')) {
    toneSandhiNotes.push('Quy tắc biến điệu "一" (yī → yí trước thanh 4, yì trước thanh 1/2/3).');
  }
  if (clean.includes('不')) {
    toneSandhiNotes.push('Quy tắc biến điệu "不" (bù → bú khi đứng trước âm tiết thanh 4).');
  }
  const sandhiAnalysis = analyzeToneSandhi(clean, '');
  if (sandhiAnalysis.hasSandhi) {
    toneSandhiNotes.push(`${sandhiAnalysis.ruleTitle}: ${sandhiAnalysis.spokenPinyin}`);
  }
  if (toneSandhiNotes.length === 0) {
    toneSandhiNotes.push('Giữ chuẩn 4 thanh điệu Bắc Kinh & nửa thanh 3 (半三声 211) ở âm tiết nối.');
  }

  let charOverlapScore = 88;
  if (params.partId === 'part1-repeat' && params.expectedSentence) {
    const expChars = Array.from(params.expectedSentence).filter((ch) => /[\u3400-\u9fff]/.test(ch));
    const hits = expChars.filter((ch) => clean.includes(ch)).length;
    charOverlapScore = Math.round((hits / Math.max(1, expChars.length)) * 100);
  }

  const toneSandhiScore = Math.min(
    100,
    Math.max(55, Math.round(charOverlapScore * 0.65 + fluencyScore * 0.35))
  );

  // 3. HSK 3.0 Vocabulary usage count & score (Số lượng từ vựng HSK 3.0 đã vận dụng)
  const hsk3VocabCount = matchedWords.length;
  const targetGoal = params.partId === 'part1-repeat' ? 1 : 2;
  const hsk3VocabScore = Math.min(
    100,
    Math.max(50, Math.round(Math.min(1, hsk3VocabCount / targetGoal) * 85 + (cjkChars.length >= 6 ? 15 : 5)))
  );

  const totalScore = Math.round(
    fluencyScore * 0.35 + toneSandhiScore * 0.35 + hsk3VocabScore * 0.3
  );

  const feedbackVi =
    hsk3VocabCount >= targetGoal
      ? `Phản xạ khẩu ngữ HSKK rất tốt! Bạn đã vận dụng ${hsk3VocabCount} từ vựng HSK 3.0 (${matchedWords.join(
          ', '
        )}) với nhịp độ trôi chảy ${fluencyScore}% và độ chuẩn thanh điệu ${toneSandhiScore}%.`
      : `Câu trả lời rõ ràng (Độ trôi chảy ${fluencyScore}%). Hãy lồng ghép thêm từ vựng mục tiêu HSK 3.0 (${params.targetWords
          .slice(0, 3)
          .join(', ')}) để tối ưu điểm từ vựng.`;

  return {
    totalScore,
    fluencyScore,
    toneSandhiScore,
    hsk3VocabCount,
    hsk3VocabMatched: matchedWords,
    hsk3VocabScore,
    toneSandhiNotes,
    transcript: clean,
    feedbackVi,
  };
}

/** Self-practice: nothing here is graded for the class or sent to the teacher. */
export const PracticeStudio: React.FC<{ slides: VocabSlide[]; studentName: string }> = ({
  slides,
  studentName,
}) => {
  useReveal();
  const navigate = useNavigate();
  const { tab } = useParams<{ tab?: string }>();
  const activeTab: PracticeTab = TABS.some((t) => t.id === tab) ? (tab as PracticeTab) : 'ghep-cau';

  // Sentence builder
  const [builderSelected, setBuilderSelected] = useState<Record<string, string[]>>({});
  const [builderEvals, setBuilderEvals] = useState<Record<string, SentenceBuilderEvaluation>>({});
  const [showTilePinyin, setShowTilePinyin] = useState(true);
  const [builderBanner, setBuilderBanner] = useState<string | null>(null);

  // Quick quiz
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(QUIZ_SECONDS);

  // 1. Cloze Deletion state
  const [clozeAnswers, setClozeAnswers] = useState<Record<string, string>>({});

  // 2. Tone Matching Drill state
  const [toneAnswers, setToneAnswers] = useState<Record<string, string>>({});

  // 3. Blind Stroke Recall Quiz & Bi-directional Recall state
  const [blindSlideIdx, setBlindSlideIdx] = useState(0);
  const [blindStrokesDone, setBlindStrokesDone] = useState(0);
  const [blindMistakes, setBlindMistakes] = useState(0);
  const [blindSrsResult, setBlindSrsResult] = useState<{
    rating: SrsRating;
    label: string;
    mistakes: number;
  } | null>(null);
  const [biDirInput, setBiDirInput] = useState('');
  const [biDirChecked, setBiDirChecked] = useState<boolean | null>(null);

  // 4. AI HSK Writing Grader state
  const targetKeywords = useMemo(() => ['词典', '温暖', '银行'], []);
  const [writingDraft, setWritingDraft] = useState(
    '今天春天的阳光很温暖，我去中国银行换钱，然后去书店买了一本汉越词典。'
  );
  const [writingEval, setWritingEval] = useState<WritingEvaluationResult | null>(null);
  const [isGradingWriting, setIsGradingWriting] = useState(false);

  const activeBlindSlide = slides[blindSlideIdx % Math.max(1, slides.length)] || slides[0];
  const blindTargetChar = activeBlindSlide?.characters?.[0];
  const blindTotalStrokes = Math.max(
    1,
    blindTargetChar?.hanziWriterStrokes?.length ||
      blindTargetChar?.strokes?.length ||
      blindTargetChar?.strokeCount ||
      5
  );

  // 5. HSKK & 60s Reflex Studio state
  const [hskkPart, setHskkPart] = useState<HskkPartId>('part1-repeat');
  const [hskkQuestionIdx, setHskkQuestionIdx] = useState(0);
  const [hskkResponseText, setHskkResponseText] = useState(
    '春天的阳光非常温暖，我每天都用汉越词典努力学习汉语。'
  );
  const [hskkIsRecording, setHskkIsRecording] = useState(false);
  const [hskkCountdownSec, setHskkCountdownSec] = useState(45);
  const [hskkTimerRunning, setHskkTimerRunning] = useState(false);
  const [hskkEvalResult, setHskkEvalResult] = useState<HskkEvaluationResult | null>(null);
  const hskkStopRecRef = React.useRef<(() => void) | null>(null);
  const hskkRecordStartMsRef = React.useRef<number>(0);

  const hskkRepeatPrompts = useMemo(
    () => [
      {
        id: 'rep-1',
        hanzi: '春天的阳光非常温暖，我们一起去公园散步吧。',
        pinyin: 'Chūntiān de yángguāng fēicháng wēnnuǎn, wǒmen yìqǐ qù gōngyuán sànbù ba.',
        meaning: 'Ánh nắng mùa xuân vô cùng ấm áp, chúng mình cùng đi dạo công viên nhé.',
        targetWords: ['温暖'],
      },
      {
        id: 'rep-2',
        hanzi: '我买了一本汉越词典，每天都认真复习生词。',
        pinyin: 'Wǒ mǎile yì běn Hànyuè cídiǎn, měitiān dōu rènzhēn fùxí shēngcí.',
        meaning: 'Tôi đã mua một cuốn từ điển Hán-Việt, mỗi ngày đều chăm chỉ ôn từ mới.',
        targetWords: ['词典'],
      },
      {
        id: 'rep-3',
        hanzi: '请问附近有中国银行吗？我想换一点人民币。',
        pinyin: 'Qǐngwèn fùjìn yǒu Zhōngguó yínháng ma? Wǒ xiǎng huàn yìdiǎn Rénmínbì.',
        meaning: 'Xin hỏi gần đây có Ngân hàng Trung Quốc không? Tôi muốn đổi một ít Nhân dân tệ.',
        targetWords: ['银行'],
      },
    ],
    []
  );

  const hskkOpenQuestions = useMemo(
    () => [
      {
        id: 'open-1',
        questionZh: '请说一说你平时怎么学习汉语？遇到不认识的生词你会怎么做？',
        questionPinyin:
          'Qǐng shuō yī shuō nǐ píngshí zěnme xuéxí Hànyǔ? Yùdào bú rènshi de shēngcí nǐ huì zěnme zuò?',
        questionVi:
          'Hãy chia sẻ cách bạn học tiếng Trung hàng ngày? Khi gặp từ mới chưa biết bạn sẽ làm thế nào?',
        targetWords: ['词典', '学习', '温暖', '习惯'],
        sampleAnswerZh: '我每天都努力学习汉语，遇到生词的时候我会查汉越词典，老师和朋友也给我很多温暖的帮助。',
      },
      {
        id: 'open-2',
        questionZh: '周末你喜欢和家人或者朋友去哪里放松？为什么？',
        questionPinyin: 'Zhōumò nǐ xǐhuan hé jiārén huòzhě péngyou qù nǎlǐ fàngsōng? Wèishénme?',
        questionVi: 'Cuối tuần bạn thích cùng gia đình hoặc bạn bè đi đâu thư giãn? Vì sao?',
        targetWords: ['温暖', '朋友', '环境', '准备'],
        sampleAnswerZh: '周末我喜欢和朋友去公园散步，因为那里的环境很好，阳光也很温暖。',
      },
    ],
    []
  );

  const activeRepeatPrompt = hskkRepeatPrompts[hskkQuestionIdx % hskkRepeatPrompts.length];
  const activePictureSlide = slides[hskkQuestionIdx % Math.max(1, slides.length)] || slides[0];
  const activeOpenQuestion = hskkOpenQuestions[hskkQuestionIdx % hskkOpenQuestions.length];

  // 45s Countdown timer for Part 3 (and 60s reflex drill)
  useEffect(() => {
    if (!hskkTimerRunning || activeTab !== 'luyen-thi-hskk') return;
    const timer = window.setInterval(() => {
      setHskkCountdownSec((prev) => {
        if (prev <= 1) {
          setHskkTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hskkTimerRunning, activeTab]);

  const handleEvaluateHskk = (customText?: string, spokenSec?: number) => {
    const textToGrade = (customText ?? hskkResponseText).trim();
    if (!textToGrade) return;
    const currentTargets =
      hskkPart === 'part1-repeat'
        ? activeRepeatPrompt.targetWords
        : hskkPart === 'part2-picture'
        ? [activePictureSlide?.hanzi || '温暖', ...slides.slice(0, 4).map((s) => s.hanzi)]
        : activeOpenQuestion.targetWords;

    const result = evaluateHskkSpeakingResponse({
      partId: hskkPart,
      transcript: textToGrade,
      expectedSentence:
        hskkPart === 'part1-repeat'
          ? activeRepeatPrompt.hanzi
          : hskkPart === 'part2-picture'
          ? activePictureSlide?.exampleHanzi
          : activeOpenQuestion.sampleAnswerZh,
      targetWords: currentTargets,
      lessonWords: slides.map((s) => s.hanzi),
      spokenSeconds: spokenSec ?? (45 - hskkCountdownSec || 6),
    });

    setHskkEvalResult(result);
    setHskkTimerRunning(false);
    recordDailyQuestProgress('shadowing', 1);
    playGentleChime(result.totalScore >= 80 ? 880 : 659.25, 0.2);
  };

  const handleToggleHskkRecording = () => {
    if (hskkIsRecording) {
      hskkStopRecRef.current?.();
      setHskkIsRecording(false);
      return;
    }

    setHskkEvalResult(null);
    setHskkIsRecording(true);
    hskkRecordStartMsRef.current = performance.now();
    if (hskkPart === 'part3-open-45s') {
      setHskkCountdownSec(45);
      setHskkTimerRunning(true);
    }

    if (!isSpeechRecognitionSupported()) {
      window.setTimeout(() => {
        setHskkIsRecording(false);
        const fallbackSentence =
          hskkPart === 'part1-repeat'
            ? activeRepeatPrompt.hanzi
            : hskkPart === 'part2-picture'
            ? activePictureSlide?.exampleHanzi || '春天的阳光非常温暖。'
            : activeOpenQuestion.sampleAnswerZh;
        const finalTranscript = hskkResponseText.trim() || fallbackSentence;
        setHskkResponseText(finalTranscript);
        handleEvaluateHskk(finalTranscript, 5);
      }, 800);
      return;
    }

    hskkStopRecRef.current = startChineseSpeechRecognition(
      ({ transcript }) => {
        setHskkIsRecording(false);
        const spokenSec = Math.max(2, Math.round((performance.now() - hskkRecordStartMsRef.current) / 1000));
        const finalTranscript = (transcript || hskkResponseText).trim();
        if (finalTranscript) {
          setHskkResponseText(finalTranscript);
          handleEvaluateHskk(finalTranscript, spokenSec);
        }
      },
      () => {
        setHskkIsRecording(false);
      },
      {
        continuousUntilStop: true,
        maxDurationSeconds: 45,
        onInterim: (interim) => {
          if (interim) setHskkResponseText(interim);
        },
      }
    );
  };

  useEffect(() => {
    if (activeTab !== 'trac-nghiem' || quizSubmitted) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTab, quizSubmitted]);

  const askBinBin = (targetWord: string, questionText: string, explanationText = '') =>
    appStore.askBinBinQuestion({
      questionPrompt: `Giải thích giúp mình${targetWord ? ` từ “${targetWord}” trong` : ''}: ${questionText}`,
      explanation: explanationText || undefined,
    });

  const completeBlindStrokeStep = (isMistake: boolean) => {
    if (!activeBlindSlide) return;
    if (isMistake) {
      setBlindMistakes((m) => m + 1);
      return;
    }
    const nextDone = blindStrokesDone + 1;
    setBlindStrokesDone(nextDone);
    if (nextDone >= blindTotalStrokes) {
      const rating: SrsRating =
        blindMistakes === 0 ? 'mastered' : blindMistakes <= 2 ? 'good' : 'forgot';
      const label =
        rating === 'mastered'
          ? 'Thuộc lòng (Mastered · 0 lỗi — Tăng mạnh chu kỳ SRS)'
          : rating === 'good'
          ? `Nhớ (Good · ${blindMistakes} lỗi — Giữ nhịp SRS)`
          : `Quên (Forgot · ${blindMistakes} lỗi — Đưa vào Sổ tay lỗi sai & ôn lại ngay)`;
      setBlindSrsResult({ rating, label, mistakes: blindMistakes });
      const srsMap = loadStoredSrsRecords(slides);
      const updatedMap = applySrsRatingToRecords(srsMap, activeBlindSlide, rating);
      saveStoredSrsRecords(updatedMap);
      recordFlashcardReview(activeBlindSlide.id, slides);
      playGentleChime(rating === 'mastered' ? 880 : rating === 'good' ? 659.25 : 440, 0.2);
    }
  };

  const handleGradeWriting = async () => {
    const cleanSentence = writingDraft.trim();
    if (!cleanSentence) return;
    setIsGradingWriting(true);
    try {
      const cacheKey = `grade_writing:${targetKeywords.join(',')}:${cleanSentence}`;
      const data = await executeOptimizedGeminiCall<WritingEvaluationResult | null>(
        cacheKey,
        async () => {
          const headers = await getAuthBearerHeaders();
          const res = await fetchWithGeminiRetryBackoff('/api/ai/grade-writing', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...headers,
            },
            body: JSON.stringify({
              sentence: cleanSentence,
              targetKeywords,
              hskLevel: 'HSK 3',
            }),
          });
          if (!res.ok) return null;
          const json = await res.json();
          return typeof json?.score === 'number' ? (json as WritingEvaluationResult) : null;
        },
        { debounceMs: 800 }
      );
      if (data) {
        setWritingEval(data);
        setIsGradingWriting(false);
        return;
      }
    } catch {
      // Fallback to deterministic local HSK writing evaluator
    }
    setWritingEval(evaluateWritingLocally(writingDraft, targetKeywords));
    setIsGradingWriting(false);
  };

  const PRACTICE_CARDS: {
    id: PracticeTab;
    title: string;
    subtitle: string;
    badge: string;
    tintClass: string;
    icon: typeof Puzzle;
  }[] = [
    {
      id: 'ghep-cau',
      title: 'Ghép câu',
      subtitle: 'Sắp xếp cụm từ thành câu chuẩn ngữ pháp HSK',
      badge: `${HSK3_SENTENCE_BUILDER_CHALLENGES.length} câu`,
      tintClass: 'bg-[var(--tint-violet)] text-[var(--tint-violet-ink)]',
      icon: Puzzle,
    },
    {
      id: 'trac-nghiem',
      title: 'Trắc nghiệm nhanh',
      subtitle: 'Đề 10 câu có đồng hồ đếm ngược 15 phút',
      badge: '10 câu',
      tintClass: 'bg-[var(--tint-blue)] text-[var(--tint-blue-ink)]',
      icon: ListChecks,
    },
    {
      id: 'dien-tu',
      title: 'Điền từ',
      subtitle: 'Chọn từ và lượng từ phù hợp vào chỗ trống',
      badge: `${CLOZE_QUESTIONS.length} câu`,
      tintClass: 'bg-[var(--tint-green)] text-[var(--tint-green-ink)]',
      icon: HelpCircle,
    },
    {
      id: 'phan-xa-thanh',
      title: 'Phản xạ thanh điệu',
      subtitle: 'Nhận diện tổ hợp thanh 1–4 và thanh nhẹ',
      badge: `${TONE_DRILL_ITEMS.length} từ`,
      tintClass: 'bg-[var(--tint-amber)] text-[var(--tint-amber-ink)]',
      icon: Music2,
    },
    {
      id: 'viet-chu-mu',
      title: 'Viết chữ mù',
      subtitle: 'Nhớ nét chữ Hán không nhìn gợi ý & dịch 2 chiều',
      badge: `${slides.length} từ`,
      tintClass: 'bg-[var(--tint-rose)] text-[var(--tint-rose-ink)]',
      icon: EyeOff,
    },
    {
      id: 'cham-viet-ai',
      title: 'Chấm viết AI',
      subtitle: 'Đặt câu với từ khóa HSK và nhận góp ý ngữ pháp',
      badge: 'Tự luận',
      tintClass: 'bg-[var(--tint-teal)] text-[var(--tint-teal-ink)]',
      icon: FileCheck2,
    },
    {
      id: 'luyen-thi-hskk',
      title: 'Luyện thi HSKK',
      subtitle: 'Nghe nhắc lại, mô tả tranh & trả lời mở 45 giây',
      badge: '3 phần thi',
      tintClass: 'bg-[var(--tint-violet)] text-[var(--tint-violet-ink)]',
      icon: Mic,
    },
  ];

  return (
    <div className="space-y-5 pb-24">
      <button
        type="button"
        onClick={() => navigate('/luyen-tap')}
        className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Đề thi và luyện kỹ năng HSK
      </button>
      {/* PRACTICE CENTER — 7 EXERCISE CARDS */}
      <section
        data-testid="practice-center-hub"
        aria-label="Trung tâm luyện tập HSK"
        data-skill="exam"
        className="skill-card reveal overflow-hidden rounded-[20px] bg-surface border border-border p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="skill-text inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <span className="skill-chip skill-card-icon h-6 w-6 !rounded-md" aria-hidden="true">
                <ClipboardCheck className="h-3.5 w-3.5" />
              </span>
              Trung tâm luyện tập HSK
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-ink mt-0.5">
              Chọn bài luyện tập phù hợp mục tiêu hôm nay
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            7 chế độ thực hành
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Kiểu luyện tập"
          data-testid="practice-exercise-cards-grid"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5"
        >
          {PRACTICE_CARDS.map((card) => {
            const Icon = card.icon;
            const isActive = activeTab === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`practice-tab-${card.id}`}
                onClick={() => navigate(`/luyen-tap/${card.id}`)}
                className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-primary-soft/90 border-primary shadow-xs ring-1 ring-primary/30'
                    : 'bg-surface-2/60 border-border hover:bg-surface hover:border-border-strong'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${card.tintClass}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive ? 'bg-primary text-on-primary' : 'bg-surface text-ink-muted border border-border'
                      }`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold ${isActive ? 'text-primary' : 'text-ink group-hover:text-primary'}`}>
                      {card.title}
                    </h3>
                    <p className="text-xs text-ink-muted line-clamp-2 mt-0.5 leading-snug">
                      {card.subtitle}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {activeTab === 'ghep-cau' && (
        <ArenaSentenceBuilderSection
          sentenceBuilderSelectedIds={builderSelected}
          onChangeSentenceBuilderSelectedIds={setBuilderSelected}
          sentenceBuilderEvals={builderEvals}
          onChangeSentenceBuilderEvals={setBuilderEvals}
          showTilePinyin={showTilePinyin}
          onToggleShowTilePinyin={() => setShowTilePinyin((v) => !v)}
          sentenceBuilderSyncBanner={builderBanner}
          onCheckAllSentenceBuilder={() => {
            const next: Record<string, SentenceBuilderEvaluation> = {};
            let correct = 0;
            HSK3_SENTENCE_BUILDER_CHALLENGES.forEach((ch) => {
              const ev = evaluateSentenceBuilderOrder(builderSelected[ch.id] || [], ch);
              next[ch.id] = ev;
              if (ev.isCorrect) correct += 1;
            });
            setBuilderEvals(next);
            setBuilderBanner(
              `Đúng ${correct}/${HSK3_SENTENCE_BUILDER_CHALLENGES.length} câu. Đây là bài tự luyện, không tính vào điểm lớp.`
            );
            playGentleChime(correct === HSK3_SENTENCE_BUILDER_CHALLENGES.length ? 880 : 587.33, 0.2);
          }}
          onAskBinBinAboutQuestion={askBinBin}
        />
      )}

      {activeTab === 'trac-nghiem' && (
        <ArenaSpeedTestSection
          speedTestSecondsLeft={secondsLeft}
          isSpeedTestSubmitted={quizSubmitted}
          speedTestScore={quizScore}
          activeStudentName={studentName}
          speedTestAnswers={quizAnswers}
          onSelectSpeedTestAnswer={(qId, opt) => {
            if (quizSubmitted) return;
            setQuizAnswers((prev) => ({ ...prev, [qId]: opt }));
          }}
          isListeningExamMode={false}
          onResetSpeedTest={() => {
            setQuizAnswers({});
            setQuizSubmitted(false);
            setQuizScore(0);
            setSecondsLeft(QUIZ_SECONDS);
          }}
          onSubmitSpeedTest={() => {
            const correct = SPEED_TEST_10_QUESTIONS.filter((q) => quizAnswers[q.id] === q.correctAnswer).length;
            setQuizScore(Math.round((correct / SPEED_TEST_10_QUESTIONS.length) * 100));
            setQuizSubmitted(true);
            playGentleChime(783.99, 0.25);
          }}
          onAskBinBinAboutQuestion={askBinBin}
        />
      )}

      {/* Mode 1: Cloze Deletion (Điền từ vào chỗ trống) */}
      {activeTab === 'dien-tu' && (
        <section
          data-testid="practice-cloze-section"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-ink">
                Điền từ vào chỗ trống (Cloze Deletion · HSK 3.0)
              </h3>
              <p className="text-xs text-ink-muted">
                Ẩn từ mục tiêu trong câu ngữ cảnh thực tế để rèn phản xạ ngữ pháp & lượng từ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClozeAnswers({})}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface-2 text-xs font-semibold text-ink hover:bg-primary-soft cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Làm lại
            </button>
          </div>

          <div className="space-y-4">
            {CLOZE_QUESTIONS.map((q, idx) => {
              const chosen = clozeAnswers[q.id];
              const isCorrect = chosen === q.correctWord;
              return (
                <div
                  key={q.id}
                  data-testid={`cloze-card-${q.id}`}
                  /* Chấm xong: thẻ nảy nhẹ khi đúng, rung nhẹ khi sai — phản hồi
                     thấy được ngay, không phải đi tìm dòng chữ kết quả. */
                  className={`rounded-2xl bg-surface-2/60 border border-border p-4 space-y-2.5 ${
                    chosen ? (isCorrect ? 'answer-correct' : 'answer-wrong') : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p lang="zh-CN" className="font-hanzi text-lg font-semibold text-ink">
                        {idx + 1}. {q.sentenceWithBlank}
                      </p>
                      <p className="text-xs text-primary mt-0.5">{q.pinyinHint}</p>
                      <p className="text-xs text-ink-muted mt-0.5">{q.vietnameseTranslation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(q.sentenceWithBlank.replace('____', q.correctWord))}
                      className="tap-feedback h-9 px-2.5 rounded-xl bg-surface border border-border text-xs font-semibold text-ink hover:text-primary inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-primary" />
                      Nghe
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {q.options.map((opt) => {
                      const active = chosen === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          lang="zh-CN"
                          data-testid={`cloze-opt-${q.id}-${opt}`}
                          onClick={() => setClozeAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`h-9 px-3.5 rounded-xl font-hanzi text-sm font-semibold border transition cursor-pointer ${
                            active
                              ? opt === q.correctWord
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                : 'bg-rose-500/20 border-rose-500 text-rose-400'
                              : 'bg-surface border-border text-ink hover:border-primary'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {chosen && (
                    <p
                      className={`flex items-start gap-1.5 text-xs font-medium ${
                        isCorrect ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isCorrect ? 'Chính xác! ' : `Đáp án đúng là “${q.correctWord}”. `}
                        {q.grammarNote}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mode 2: Tone Matching Drill (Phản xạ Thanh điệu 1-4 + thanh nhẹ) */}
      {activeTab === 'phan-xa-thanh' && (
        <section
          data-testid="practice-tone-drill-section"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-4"
        >
          <div>
            <h3 className="text-lg font-semibold text-ink">
              Phản xạ Thanh điệu (Tone Matching Drill · Thanh 1–4 & Thanh nhẹ)
            </h3>
            <p className="text-xs text-ink-muted">
              Nghe phát âm chuẩn và chọn đúng tổ hợp thanh điệu Pinyin cho từ vựng.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TONE_DRILL_ITEMS.map((item) => {
              const selected = toneAnswers[item.id];
              const isCorrect = selected === item.correctTonePattern;
              return (
                <div
                  key={item.id}
                  data-testid={`tone-drill-card-${item.id}`}
                  className="rounded-2xl bg-surface-2/60 border border-border p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span lang="zh-CN" className="font-hanzi text-2xl font-bold text-ink">
                        {item.hanzi}
                      </span>
                      <span className="ml-2 text-xs text-ink-muted">({item.meaning})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(item.hanzi, 0.85)}
                      className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe thanh điệu
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {item.options.map((opt) => {
                      const active = selected === opt.tonePattern;
                      return (
                        <button
                          key={opt.tonePattern}
                          type="button"
                          data-testid={`tone-opt-${item.id}-${opt.tonePattern}`}
                          onClick={() =>
                            setToneAnswers((prev) => ({ ...prev, [item.id]: opt.tonePattern }))
                          }
                          className={`h-9 px-3 rounded-xl text-left text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? isCorrect
                                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                : 'bg-rose-500/20 border-rose-500 text-rose-400'
                              : 'bg-surface border-border text-ink hover:border-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mode 3: Blind Stroke Recall Quiz (Kiểm tra viết chữ mù) & Bi-directional Recall */}
      {activeTab === 'viet-chu-mu' && activeBlindSlide && (
        <section
          data-testid="practice-blind-stroke-section"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-ink">
                Kiểm tra Viết Chữ Mù (Blind Stroke Recall Quiz) & Phản xạ 2 chiều
              </h3>
              <p className="text-xs text-ink-muted">
                Ẩn bóng mờ trên ô Mễ Tự Cách (<code className="font-mono">showOutline: false</code>, gợi ý sau 3 lần sai) & tự động chấm điểm vào SRS: 0 lỗi → Thuộc lòng, 1–2 lỗi → Nhớ, ≥ 3 lỗi → Quên.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="blind-quiz-next-word-btn"
                onClick={() => {
                  setBlindSlideIdx((i) => (i + 1) % Math.max(1, slides.length));
                  setBlindStrokesDone(0);
                  setBlindMistakes(0);
                  setBlindSrsResult(null);
                  setBiDirInput('');
                  setBiDirChecked(null);
                }}
                className="h-9 px-3.5 rounded-xl bg-surface-2 hover:bg-primary-soft text-xs font-semibold text-ink cursor-pointer"
              >
                Đổi từ tiếp theo →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: Blind Stroke Quiz Box */}
            <div className="rounded-2xl bg-surface-2/60 border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-semibold text-primary">
                    Đề bài viết chữ mù
                  </span>
                  <p className="text-base font-bold text-ink mt-0.5">
                    Nghĩa: “{activeBlindSlide.meaning}” · Pinyin: {activeBlindSlide.pinyin}
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-surface border border-border tabular-nums">
                  Nét: {blindStrokesDone}/{blindTotalStrokes} · Lỗi: {blindMistakes}
                </span>
              </div>

              <div className="relative mx-auto w-52 h-52 rounded-2xl bg-[#111317] border-2 border-border overflow-hidden grid place-items-center">
                <MiZiGeBackdrop />
                {blindStrokesDone >= blindTotalStrokes || blindMistakes >= 3 ? (
                  <span
                    lang="zh-CN"
                    data-testid="blind-quiz-revealed-hanzi"
                    className={`relative font-hanzi text-7xl font-bold ${
                      blindStrokesDone >= blindTotalStrokes
                        ? 'text-emerald-400'
                        : 'text-amber-400/55'
                    }`}
                  >
                    {blindTargetChar?.char || activeBlindSlide.hanzi[0]}
                  </span>
                ) : (
                  <span className="relative text-xs text-ink-subtle text-center px-4">
                    Đã ẩn bóng chữ (<code className="font-mono">showOutline: false</code>)<br />
                    Hãy nhớ lại thứ tự nét của chữ Pinyin <strong>{activeBlindSlide.pinyin}</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="blind-quiz-correct-stroke-btn"
                  onClick={() => completeBlindStrokeStep(false)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Viết nét đúng (+1 nét)
                </button>
                <button
                  type="button"
                  data-testid="blind-quiz-miss-stroke-btn"
                  onClick={() => completeBlindStrokeStep(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface border border-border text-xs font-semibold text-ink hover:text-amber-400 cursor-pointer"
                >
                  Giả lập nhầm nét (+1 lỗi)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBlindStrokesDone(0);
                    setBlindMistakes(0);
                    setBlindSrsResult(null);
                  }}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-surface border border-border text-xs font-semibold text-ink-muted cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Xóa
                </button>
              </div>

              {blindSrsResult && (
                <div
                  data-testid="blind-quiz-srs-result"
                  className="rounded-xl bg-primary/15 border border-primary/30 px-3.5 py-2.5 text-xs font-semibold text-primary flex items-center gap-2"
                >
                  <Award className="w-4 h-4 shrink-0" />
                  <span>Kết quả SRS tự động: {blindSrsResult.label}</span>
                </div>
              )}
            </div>

            {/* Right: Bi-directional Recall (Việt + Pinyin -> Gõ Chữ Hán) */}
            <div className="rounded-2xl bg-surface-2/60 border border-border p-4 space-y-3">
              <span className="text-xs uppercase font-semibold text-gold">
                Phản xạ 2 chiều (Việt + Pinyin → Gõ Chữ Hán)
              </span>
              <p className="text-sm text-ink">
                Từ cần gõ: <strong>{activeBlindSlide.meaning}</strong> ({activeBlindSlide.pinyin} · Hán Việt:{' '}
                <span className="text-gold font-semibold">{activeBlindSlide.hanViet}</span>)
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  lang="zh-CN"
                  data-testid="bidir-hanzi-input"
                  value={biDirInput}
                  onChange={(e) => {
                    setBiDirInput(e.target.value);
                    setBiDirChecked(null);
                  }}
                  placeholder="Gõ chữ Hán tương ứng..."
                  className="flex-1 h-10 rounded-xl bg-surface border border-border px-3 text-sm font-hanzi text-ink focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  data-testid="bidir-check-btn"
                  onClick={() => {
                    const ok = biDirInput.trim() === activeBlindSlide.hanzi;
                    setBiDirChecked(ok);
                    if (ok) {
                      recordDailyWordReview(activeBlindSlide.id, slides);
                      playGentleChime(880, 0.18);
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  Kiểm tra
                </button>
              </div>

              {biDirChecked !== null && (
                <p
                  data-testid="bidir-feedback"
                  className={`flex items-start gap-1.5 text-xs font-semibold ${
                    biDirChecked ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {biDirChecked ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {biDirChecked
                      ? `Chính xác! Bạn đã gõ đúng chữ “${activeBlindSlide.hanzi}” (${activeBlindSlide.pinyin}).`
                      : `Chưa khớp. Đáp án chuẩn là “${activeBlindSlide.hanzi}” (${activeBlindSlide.pinyin}).`}
                  </span>
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Mode 4: AI HSK Writing Grader (Chấm bài viết HSK AI) */}
      {activeTab === 'cham-viet-ai' && (
        <section
          data-testid="practice-writing-grader-section"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-4"
        >
          <div>
            <h3 className="text-lg font-semibold text-ink">
              Chấm bài viết HSK bằng AI (HSK Writing Rubric Grader)
            </h3>
            <p className="text-xs text-ink-muted">
              Đặt câu hoặc viết đoạn văn ngắn có sử dụng các từ khóa mục tiêu:{' '}
              {targetKeywords.map((kw) => (
                <span
                  key={kw}
                  lang="zh-CN"
                  className="inline-flex items-center mx-1 px-2 py-0.5 rounded-md bg-primary-soft text-primary font-hanzi font-semibold"
                >
                  {kw}
                </span>
              ))}
            </p>
          </div>

          <textarea
            rows={3}
            lang="zh-CN"
            data-testid="writing-grader-textarea"
            value={writingDraft}
            onChange={(e) => setWritingDraft(e.target.value)}
            placeholder="Nhập câu hoặc đoạn văn tiếng Trung của bạn..."
            className="w-full rounded-2xl bg-surface-2 border border-border p-3.5 text-sm font-hanzi text-ink focus:outline-none focus:border-primary"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-ink-subtle">
              Tiêu chí chấm: Ngữ pháp (40%) · Từ vựng HSK (35%) · Độ tự nhiên (25%)
            </span>
            <button
              type="button"
              data-testid="writing-grader-submit-btn"
              disabled={isGradingWriting}
              onClick={handleGradeWriting}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {isGradingWriting ? 'Đang chấm bài...' : 'Chấm điểm bài viết'}
            </button>
          </div>

          {writingEval && (
            <div
              data-testid="writing-grader-result"
              className="rounded-2xl bg-surface-2/80 border border-border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-base font-bold text-ink">
                    Điểm tổng: {writingEval.score}/100
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-surface border border-border">
                    Ngữ pháp: <strong>{writingEval.grammarScore}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-surface border border-border">
                    Từ vựng HSK: <strong>{writingEval.vocabScore}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-surface border border-border">
                    Tự nhiên: <strong>{writingEval.naturalnessScore}</strong>
                  </span>
                </div>
              </div>

              <p className="text-xs text-ink leading-relaxed">{writingEval.feedback}</p>
              <p className="text-xs text-ink-muted">
                Câu chuẩn gợi ý:{' '}
                <strong lang="zh-CN" className="font-hanzi text-primary">
                  {writingEval.correctedSentence}
                </strong>
              </p>
            </div>
          )}
        </section>
      )}

      {/* Mode 5: Luyện thi HSKK & Phản xạ 60s (3 Phần thi chuẩn HSKK + Chấm điểm 3 tiêu chí) */}
      {activeTab === 'luyen-thi-hskk' && (
        <section
          data-testid="practice-hskk-section"
          className="rounded-3xl liquid-glass-card border border-border p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-primary/15 text-primary text-xs font-bold">
                  HSKK Sơ - Trung Cấp · HSK 3.0
                </span>
                <h3 className="text-lg font-bold text-ink">
                  Luyện thi HSKK &amp; Phản xạ Khẩu ngữ 60s
                </h3>
              </div>
              <p className="text-xs text-ink-muted mt-1">
                3 phần thi chuẩn HSKK: Nghe nhắc lại câu · Nhìn tranh mô tả từ vựng · Trả lời câu hỏi mở 45s.
              </p>
            </div>

            {/* 3 HSKK Exam Part Switcher */}
            <div
              role="tablist"
              aria-label="3 phần thi chuẩn HSKK"
              data-testid="hskk-part-tabs"
              className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-surface-2 border border-border p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={hskkPart === 'part1-repeat'}
                data-testid="hskk-part-1-btn"
                onClick={() => {
                  setHskkPart('part1-repeat');
                  setHskkEvalResult(null);
                  setHskkTimerRunning(false);
                  setHskkResponseText(activeRepeatPrompt.hanzi);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  hskkPart === 'part1-repeat'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>1. Nghe nhắc lại</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hskkPart === 'part2-picture'}
                data-testid="hskk-part-2-btn"
                onClick={() => {
                  setHskkPart('part2-picture');
                  setHskkEvalResult(null);
                  setHskkTimerRunning(false);
                  setHskkResponseText(
                    activePictureSlide?.exampleHanzi || '春天的阳光非常温暖，让人觉得很舒服。'
                  );
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  hskkPart === 'part2-picture'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>2. Nhìn tranh mô tả</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hskkPart === 'part3-open-45s'}
                data-testid="hskk-part-3-btn"
                onClick={() => {
                  setHskkPart('part3-open-45s');
                  setHskkEvalResult(null);
                  setHskkCountdownSec(45);
                  setHskkTimerRunning(true);
                  setHskkResponseText(activeOpenQuestion.sampleAnswerZh);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  hskkPart === 'part3-open-45s'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>3. Hỏi mở (45s)</span>
              </button>
            </div>
          </div>

          {/* Part 1: Nghe nhắc lại câu (听后重复) */}
          {hskkPart === 'part1-repeat' && (
            <div
              data-testid="hskk-part1-panel"
              className="rounded-2xl bg-surface-2/75 border border-border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Phần 1 · Nghe nhắc lại câu (听后重复)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="hskk-play-model-btn"
                    onClick={() => speakChinese(activeRepeatPrompt.hanzi, 0.9)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Nghe câu mẫu zh-CN</span>
                  </button>
                  <button
                    type="button"
                    data-testid="hskk-next-prompt-btn"
                    onClick={() => {
                      const next = hskkQuestionIdx + 1;
                      setHskkQuestionIdx(next);
                      setHskkResponseText(hskkRepeatPrompts[next % hskkRepeatPrompts.length].hanzi);
                      setHskkEvalResult(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface border border-border text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Đổi câu</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-surface border border-border p-3.5 space-y-1">
                <p lang="zh-CN" className="font-hanzi text-xl font-bold text-ink">
                  {activeRepeatPrompt.hanzi}
                </p>
                <p className="text-sm text-primary font-medium">{activeRepeatPrompt.pinyin}</p>
                <p className="text-xs text-ink-muted">{activeRepeatPrompt.meaning}</p>
              </div>
            </div>
          )}

          {/* Part 2: Nhìn tranh mô tả bằng từ vựng HSK đang học (看图说话) */}
          {hskkPart === 'part2-picture' && activePictureSlide && (
            <div
              data-testid="hskk-part2-panel"
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch rounded-2xl bg-surface-2/75 border border-border p-4"
            >
              <div className="md:col-span-5 rounded-2xl overflow-hidden border border-border bg-[#18221D] min-h-[180px]">
                <SlideIllustration
                  illustrationKey={activePictureSlide.illustrationKey}
                  hanzi={activePictureSlide.hanzi}
                  pinyin={activePictureSlide.pinyin}
                  meaning={activePictureSlide.meaning}
                  exampleHanzi={activePictureSlide.exampleHanzi}
                  exampleMeaning={activePictureSlide.exampleMeaning}
                  imageUrl={activePictureSlide.imageUrl}
                />
              </div>
              <div className="md:col-span-7 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Phần 2 · Nhìn tranh mô tả bằng từ vựng HSK (看图说话)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = hskkQuestionIdx + 1;
                        setHskkQuestionIdx(next);
                        const nextSlide = slides[next % Math.max(1, slides.length)] || slides[0];
                        setHskkResponseText(nextSlide?.exampleHanzi || '');
                        setHskkEvalResult(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Đổi tranh</span>
                    </button>
                  </div>
                  <p className="text-sm text-ink">
                    Hãy quan sát bức tranh và nói 1–2 câu mô tả có vận dụng từ trọng tâm{' '}
                    <strong lang="zh-CN" className="font-hanzi text-primary text-base">
                      {activePictureSlide.hanzi}
                    </strong>{' '}
                    ({activePictureSlide.pinyin} — {activePictureSlide.meaning}) cùng các từ HSK 3.0 bên dưới:
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {slides.slice(0, 6).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          speakChinese(s.hanzi, 0.9);
                          if (!hskkResponseText.includes(s.hanzi)) {
                            setHskkResponseText((prev) => `${prev}${s.hanzi}`);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface border border-border hover:border-primary/40 text-xs cursor-pointer"
                      >
                        <span lang="zh-CN" className="font-hanzi font-bold text-primary">
                          {s.hanzi}
                        </span>
                        <span className="text-ink-muted">{s.pinyin}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-xs text-ink-muted bg-surface/80 rounded-xl p-2.5 border border-border">
                  Gợi ý mẫu: <span lang="zh-CN" className="font-hanzi text-ink font-medium">{activePictureSlide.exampleHanzi}</span> ({activePictureSlide.exampleMeaning})
                </div>
              </div>
            </div>
          )}

          {/* Part 3: Trả lời câu hỏi mở trong 45s có đồng hồ đếm ngược (回答问题 · 45s Countdown) */}
          {hskkPart === 'part3-open-45s' && (
            <div
              data-testid="hskk-part3-panel"
              className="rounded-2xl bg-surface-2/75 border border-border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Phần 3 · Trả lời câu hỏi mở trong 45 giây (回答问题)
                </span>
                <div className="flex items-center gap-2">
                  <div
                    data-testid="hskk-countdown-timer"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold tabular-nums ${
                      hskkCountdownSec <= 10
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-500 animate-pulse'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Đồng hồ đếm ngược: {hskkCountdownSec}s / 45s</span>
                  </div>
                  <button
                    type="button"
                    data-testid="hskk-timer-toggle-btn"
                    onClick={() => {
                      if (hskkCountdownSec === 0) setHskkCountdownSec(45);
                      setHskkTimerRunning((r) => !r);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    {hskkTimerRunning ? 'Tạm dừng' : 'Bắt đầu 45s'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHskkCountdownSec(45);
                      setHskkTimerRunning(true);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Đặt lại 45s
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-surface border border-border p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p lang="zh-CN" className="font-hanzi text-lg font-bold text-ink">
                    {activeOpenQuestion.questionZh}
                  </p>
                  <button
                    type="button"
                    onClick={() => speakChinese(activeOpenQuestion.questionZh, 0.9)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-soft text-primary text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Nghe câu hỏi</span>
                  </button>
                </div>
                <p className="text-xs text-primary">{activeOpenQuestion.questionPinyin}</p>
                <p className="text-xs text-ink-muted">{activeOpenQuestion.questionVi}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-ink-subtle">Từ vựng HSK 3.0 gợi ý:</span>
                  {activeOpenQuestion.targetWords.map((w) => (
                    <span
                      key={w}
                      lang="zh-CN"
                      className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-hanzi font-semibold"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recording & Response Input Controls */}
          <div className="space-y-3">
            <input
              type="text"
              lang="zh-CN"
              data-testid="hskk-response-input"
              value={hskkResponseText}
              onChange={(e) => setHskkResponseText(e.target.value)}
              placeholder="Bản ghi âm tiếng Trung (hoặc nhập câu trả lời để chấm thử)..."
              className="w-full h-11 rounded-2xl bg-surface-2 border border-border px-3.5 text-sm font-hanzi text-ink focus:outline-none focus:border-primary"
            />
            <div className="flex flex-wrap items-center justify-start gap-2.5">
              <button
                type="button"
                data-testid="hskk-record-btn"
                onClick={handleToggleHskkRecording}
                className={`inline-flex items-center justify-center gap-2 h-11 px-4 rounded-2xl text-xs sm:text-sm font-bold transition cursor-pointer shrink-0 ${
                  hskkIsRecording
                    ? 'bg-rose-500 text-white animate-pulse shadow-lg'
                    : 'bg-primary text-on-primary hover:bg-primary-hover shadow-sm'
                }`}
              >
                {hskkIsRecording ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span>Dừng thu âm &amp; Chấm điểm</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Thu âm trả lời HSKK</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="hskk-submit-eval-btn"
                onClick={() => handleEvaluateHskk()}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-2xl bg-surface-2 hover:bg-primary-soft border border-primary/35 text-primary text-xs sm:text-sm font-bold transition cursor-pointer shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>Chấm 3 tiêu chí HSKK</span>
              </button>
            </div>
          </div>

          {/* 3-Criteria HSKK Scorecard: Độ trôi chảy · Chuẩn thanh điệu (Tone Sandhi) · Số lượng từ vựng HSK 3.0 */}
          {hskkEvalResult && (
            <div
              data-testid="hskk-scorecard"
              className="rounded-2xl bg-surface-2/90 border border-primary/30 p-4 sm:p-5 space-y-4 animate-rise-in"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  <span className="text-base font-bold text-ink">
                    Kết quả chấm thi HSKK: {hskkEvalResult.totalScore}/100 điểm
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-xs font-bold">
                  {hskkEvalResult.totalScore >= 85 ? 'Đạt chuẩn HSKK Xuất sắc' : 'Đạt yêu cầu HSKK'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Tiêu chí 1: Độ trôi chảy */}
                <div
                  data-testid="hskk-metric-fluency"
                  className="rounded-2xl bg-surface border border-border p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                    <span>1. Độ trôi chảy (Fluency)</span>
                    <span className="text-sm font-bold text-primary tabular-nums">
                      {hskkEvalResult.fluencyScore}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${hskkEvalResult.fluencyScore}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Nhịp nói liên tục, ngắt nghỉ tự nhiên đúng cụm ý.
                  </p>
                </div>

                {/* Tiêu chí 2: Chuẩn thanh điệu (Tone Sandhi) */}
                <div
                  data-testid="hskk-metric-tone-sandhi"
                  className="rounded-2xl bg-surface border border-border p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                    <span>2. Chuẩn thanh điệu (Tone Sandhi)</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {hskkEvalResult.toneSandhiScore}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${hskkEvalResult.toneSandhiScore}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-ink-muted line-clamp-2">
                    {hskkEvalResult.toneSandhiNotes[0]}
                  </p>
                </div>

                {/* Tiêu chí 3: Số lượng từ vựng HSK 3.0 đã vận dụng */}
                <div
                  data-testid="hskk-metric-hsk3-vocab"
                  className="rounded-2xl bg-surface border border-border p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                    <span>3. Từ vựng HSK 3.0 vận dụng</span>
                    <span className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {hskkEvalResult.hsk3VocabCount} từ ({hskkEvalResult.hsk3VocabScore}%)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {hskkEvalResult.hsk3VocabMatched.length > 0 ? (
                      hskkEvalResult.hsk3VocabMatched.map((w) => (
                        <span
                          key={w}
                          lang="zh-CN"
                          className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-hanzi font-bold"
                        >
                          {w} ✓
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-ink-muted">
                        Hãy thêm các từ khóa HSK 3.0 vào câu nói
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-xs text-ink leading-relaxed bg-surface/80 rounded-xl p-3 border border-border">
                {hskkEvalResult.feedbackVi}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

