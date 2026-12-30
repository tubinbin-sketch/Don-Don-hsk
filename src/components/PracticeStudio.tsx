import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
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
  LayoutGrid,
} from 'lucide-react';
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
  cancelChineseSpeech,
  describeSpeechFailure,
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
import { gradeDictation } from '../utils/dictationGrading';
import { getPinyinSyllableArrayForHanzi } from '../utils/polyphonicTts';
import { recordDailyQuestProgress } from '../utils/storageService';
import { SlideIllustration } from './SlideIllustration';
import { ArenaSentenceBuilderSection } from './arena/ArenaSentenceBuilderSection';
import { ArenaSpeedTestSection } from './arena/ArenaSpeedTestSection';
import { SPEED_TEST_10_QUESTIONS } from './arena/arenaDataAndHelpers';
import { MiZiGeBackdrop } from './ui/MiZiGe';

const TonePractice = React.lazy(() => import('./arena/TonePractice'));

type PracticeTab =
  | 'ghep-cau'
  | 'trac-nghiem'
  | 'dien-tu'
  | 'phan-xa-thanh'
  | 'viet-chu-mu'
  | 'cham-viet-ai'
  | 'luyen-thi-hskk';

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
  hanziCount: number;
  targetHits: string[];
  targetCount: number;
  /** @deprecated Legacy length coverage. Text cannot measure fluency. */
  fluencyScore: number;
  /** @deprecated Legacy alias of totalScore. No pitch measurement is made. */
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
  const hanzi = clean.match(/\p{Script=Han}/gu) ?? [];
  const expected = params.expectedSentence?.match(/\p{Script=Han}/gu) ?? [];
  const targets = [...new Set(params.targetWords.map((word) => word.trim()).filter(Boolean))];
  const targetHits = hanzi.length ? targets.filter((word) => clean.includes(word)) : [];
  const pool = new Set([...targets, ...params.lessonWords.map((word) => word.trim())]);
  const matchedWords = hanzi.length ? [...pool].filter((word) => word && clean.includes(word)) : [];
  const repeat = params.partId === 'part1-repeat' && expected.length > 0;
  const coverage = targets.length ? Math.round(100 * targetHits.length / targets.length) : 0;
  // Compare the actual text in order. Free answers can differ from a sample in every respect.
  const comparison = repeat ? gradeDictation(expected.join(''), hanzi.join('')) : null;
  const totalScore = comparison?.score ?? coverage;

  const toneSandhiNotes: string[] = [];
  if (hanzi.length) {
    const readings = getPinyinSyllableArrayForHanzi(clean);
    const hint = analyzeToneSandhi(clean, readings.join(' '));
    toneSandhiNotes.push(hint.hasSandhi ? hint.explanationVi : 'Đọc lại từng cụm rồi nối các cụm thành câu.');
  }

  const missing = targets.filter((word) => !targetHits.includes(word));
  let feedbackVi: string;
  if (!hanzi.length) {
    feedbackVi = 'Hãy nhập ít nhất một chữ Hán hoặc đọc câu trả lời bằng tiếng Trung.';
  } else if (comparison) {
    const skipped = comparison.expected.filter(({ ok }) => !ok).map(({ char }) => char);
    feedbackVi = totalScore === 100
      ? 'Các chữ và thứ tự đều khớp với câu mẫu. Thử nhắc lại mà không nhìn chữ.'
      : skipped.length
      ? 'Nghe lại câu mẫu và chú ý những chữ còn thiếu hoặc sai vị trí như ' + skipped.slice(0, 5).join(', ') + '.'
      : 'Bạn đã nhắc lại đủ các chữ nhưng còn thêm chữ khác. Thử đọc sát câu mẫu hơn.';
  } else {
    feedbackVi = missing.length
      ? 'Thử đặt thêm một câu với ' + missing.slice(0, 2).join(' hoặc ') + '.'
      : 'Thử diễn đạt cùng ý bằng một cách khác rồi đọc lại cả câu.';
  }

  return {
    totalScore,
    hanziCount: hanzi.length,
    targetHits,
    targetCount: targets.length,
    fluencyScore: Math.min(100, Math.round(100 * hanzi.length / (expected.length || 12))),
    toneSandhiScore: totalScore,
    hsk3VocabCount: matchedWords.length,
    hsk3VocabMatched: matchedWords,
    hsk3VocabScore: coverage,
    toneSandhiNotes,
    transcript: clean,
    feedbackVi,
  };
}

const PRACTICE_GROUPS: {
  title: string;
  exercises: { id: PracticeTab; label: string; detail: string; icon: typeof Puzzle; tint: string }[];
}[] = [
  {
    title: 'Từ vựng và câu',
    exercises: [
      {
        id: 'ghep-cau', label: 'Ghép câu', detail: `Sắp xếp từ · ${HSK3_SENTENCE_BUILDER_CHALLENGES.length} câu`,
        icon: Puzzle, tint: 'bg-tint-violet text-tint-violet-fg',
      },
      {
        id: 'dien-tu', label: 'Điền từ', detail: `Chọn từ còn thiếu · ${CLOZE_QUESTIONS.length} câu`,
        icon: HelpCircle, tint: 'bg-tint-green text-tint-green-fg',
      },
      {
        id: 'trac-nghiem', label: 'Trắc nghiệm nhanh', detail: `${SPEED_TEST_10_QUESTIONS.length} câu · ${QUIZ_SECONDS / 60} phút`,
        icon: ListChecks, tint: 'bg-tint-blue text-tint-blue-fg',
      },
    ],
  },
  {
    title: 'Nghe và nói',
    exercises: [
      {
        id: 'phan-xa-thanh', label: 'Nghe thanh điệu', detail: 'Nhận biết một hoặc hai âm',
        icon: Music2, tint: 'bg-tint-amber text-tint-amber-fg',
      },
      {
        id: 'luyen-thi-hskk', label: 'Luyện nói HSKK', detail: 'Nhắc lại, tả tranh và trả lời',
        icon: Mic, tint: 'bg-tint-violet text-tint-violet-fg',
      },
    ],
  },
  {
    title: 'Viết',
    exercises: [
      {
        id: 'viet-chu-mu', label: 'Viết theo trí nhớ', detail: 'Nhớ nét chữ và dịch hai chiều',
        icon: EyeOff, tint: 'bg-tint-rose text-tint-rose-fg',
      },
      {
        id: 'cham-viet-ai', label: 'Chấm bài viết HSK', detail: 'Đặt câu và nhận góp ý',
        icon: FileCheck2, tint: 'bg-tint-teal text-tint-teal-fg',
      },
    ],
  },
];
const EXERCISES = PRACTICE_GROUPS.flatMap(group => group.exercises);

/** Self-practice: nothing here is graded for the class or sent to the teacher. */
export const PracticeStudio: React.FC<{ slides: VocabSlide[]; studentName: string }> = ({
  slides,
  studentName,
}) => {
  const navigate = useNavigate();
  const { tab } = useParams<{ tab?: string }>();
  const [showModes, setShowModes] = useState(false);
  const exercise = EXERCISES.find(item => item.id === tab && (item.id !== 'viet-chu-mu' || slides.length));
  // /luyen-tap/chon-bai has no active exercise, quiz timer or recording.
  const activeTab = exercise?.id;
  const showPicker = !exercise || showModes;
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const hubRef = React.useRef<HTMLElement>(null);
  const previousTab = React.useRef(activeTab);

  const closePicker = () => {
    setShowModes(false);
    toggleRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Enter each exercise at its heading, even from a link below the fold on mobile.
  React.useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setShowModes(false);
    if (previousTab.current !== activeTab) {
      hubRef.current?.focus({ preventScroll: true });
      previousTab.current = activeTab;
    }
  }, [activeTab]);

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

  // 5. HSKK speaking practice
  const [hskkPart, setHskkPart] = useState<HskkPartId>('part1-repeat');
  const [hskkQuestionIdx, setHskkQuestionIdx] = useState(0);
  const [hskkResponseText, setHskkResponseText] = useState('');
  const [hskkMessage, setHskkMessage] = useState('');
  const [hskkIsRecording, setHskkIsRecording] = useState(false);
  const [hskkCountdownSec, setHskkCountdownSec] = useState(45);
  const [hskkTimerRunning, setHskkTimerRunning] = useState(false);
  const [hskkEvalResult, setHskkEvalResult] = useState<HskkEvaluationResult | null>(null);
  const hskkStopRecRef = React.useRef<(() => void) | null>(null);
  const hskkRun = React.useRef(0);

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
          'Qǐng shuō yi shuō nǐ píngshí zěnme xuéxí Hànyǔ? Yùdào bú rènshi de shēngcí nǐ huì zěnme zuò?',
        questionVi:
          'Hãy chia sẻ cách bạn học tiếng Trung hàng ngày? Khi gặp từ mới chưa biết bạn sẽ làm thế nào?',
        targetWords: ['词典', '学习', '生词', '习惯'],
        sampleAnswerZh: '我每天都学习汉语。遇到生词时，我习惯先查词典，再用它造句。',
      },
      {
        id: 'open-2',
        questionZh: '周末你喜欢和家人或者朋友去哪里放松？为什么？',
        questionPinyin: 'Zhōumò nǐ xǐhuan hé jiārén huòzhě péngyou qù nǎlǐ fàngsōng? Wèishénme?',
        questionVi: 'Cuối tuần bạn thích cùng gia đình hoặc bạn bè đi đâu thư giãn? Vì sao?',
        targetWords: ['周末', '朋友', '环境', '散步'],
        sampleAnswerZh: '周末我喜欢和朋友去公园散步，因为那里的环境很好，阳光也很温暖。',
      },
    ],
    []
  );

  const activeRepeatPrompt = hskkRepeatPrompts[hskkQuestionIdx % hskkRepeatPrompts.length];
  const activePictureSlide = slides[hskkQuestionIdx % Math.max(1, slides.length)] || slides[0];
  const activeOpenQuestion = hskkOpenQuestions[hskkQuestionIdx % hskkOpenQuestions.length];

  const hasResponse = /\p{Script=Han}/u.test(hskkResponseText);

  // Stop capture before a new prompt can receive a result from the previous one.
  useEffect(() => {
    if (activeTab !== 'luyen-thi-hskk') return;
    return () => {
      hskkRun.current++;
      hskkStopRecRef.current?.();
      hskkStopRecRef.current = null;
      setHskkIsRecording(false);
      setHskkTimerRunning(false);
      cancelChineseSpeech();
    };
  }, [activeTab, hskkPart, hskkQuestionIdx]);

  const chooseHskkPrompt = (part: HskkPartId, next = 0) => {
    if (part === hskkPart && !next) return;
    setHskkPart(part);
    setHskkQuestionIdx(next);
    setHskkResponseText('');
    setHskkMessage('');
    setHskkEvalResult(null);
    setHskkCountdownSec(45);
  };

  useEffect(() => {
    if (!hskkTimerRunning || activeTab !== 'luyen-thi-hskk') return;
    const timer = window.setInterval(() => {
      setHskkCountdownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hskkTimerRunning, activeTab]);

  useEffect(() => {
    if (!hskkCountdownSec) setHskkTimerRunning(false);
  }, [hskkCountdownSec]);

  useEffect(() => {
    if (!hskkIsRecording) return;
    const timeout = window.setTimeout(() => hskkStopRecRef.current?.(), 45_000);
    return () => window.clearTimeout(timeout);
  }, [hskkIsRecording]);

  const handleEvaluateHskk = (text = hskkResponseText) => {
    if (!/\p{Script=Han}/u.test(text)) return;
    const result = evaluateHskkSpeakingResponse({
      partId: hskkPart,
      transcript: text,
      expectedSentence: hskkPart === 'part1-repeat' ? activeRepeatPrompt.hanzi : undefined,
      targetWords: hskkPart === 'part1-repeat'
        ? activeRepeatPrompt.targetWords
        : hskkPart === 'part2-picture'
        ? [activePictureSlide?.hanzi ?? '']
        : activeOpenQuestion.targetWords,
      lessonWords: slides.map((s) => s.hanzi),
    });

    setHskkMessage('');
    setHskkEvalResult(result);
    setHskkTimerRunning(false);
    playGentleChime(result.totalScore >= 80 ? 880 : 659.25, 0.2);
  };

  const handleToggleHskkRecording = () => {
    if (hskkIsRecording) {
      hskkStopRecRef.current?.();
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setHskkMessage('Trình duyệt chưa hỗ trợ nhận diện giọng nói. Bạn có thể nhập câu trả lời bằng chữ Hán.');
      return;
    }

    cancelChineseSpeech();
    setHskkMessage('');
    setHskkEvalResult(null);
    setHskkIsRecording(true);
    if (hskkPart === 'part3-open-45s') {
      setHskkCountdownSec(45);
      setHskkTimerRunning(true);
    }

    const run = ++hskkRun.current;
    const finish = () => {
      setHskkIsRecording(false);
      setHskkTimerRunning(false);
      hskkStopRecRef.current = null;
    };
    hskkStopRecRef.current = startChineseSpeechRecognition(
      ({ transcript }) => {
        if (run !== hskkRun.current) return;
        finish();
        if (!/\p{Script=Han}/u.test(transcript)) {
          setHskkMessage('Chưa nhận được chữ Hán. Bạn hãy thử nói lại hoặc nhập câu trả lời.');
          return;
        }
        setHskkResponseText(transcript);
        handleEvaluateHskk(transcript);
        recordDailyQuestProgress('shadowing', 1);
      },
      (reason) => {
        if (run !== hskkRun.current) return;
        finish();
        setHskkMessage(describeSpeechFailure(reason ?? 'no-result') + ' Bạn cũng có thể nhập chữ Hán.');
      },
      {
        continuousUntilStop: true,
        maxDurationSeconds: 45,
        onInterim: (interim) => {
          if (interim && run === hskkRun.current) setHskkResponseText(interim);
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

  return (
    <div className="space-y-3 pb-24">
      <section ref={hubRef} tabIndex={-1} data-testid="practice-center-hub"
        aria-label={exercise?.label ?? 'Bài luyện nhanh'}
        className="@container mx-auto max-w-[68rem] outline-none"
        onKeyDown={event => {
          // Do not let the quiz's window shortcuts change answers while choosing.
          if (showModes && activeTab === 'trac-nghiem' && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.stopPropagation();
          }
          if (event.key === 'Escape' && showModes) closePicker();
        }}
      >
        {exercise && <h1 className="sr-only">{exercise.label}</h1>}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {!exercise && (
            <div className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
              <h1 className="lg:sr-only">Bài luyện nhanh</h1>
              <p className="hidden lg:block">Chọn bài theo kỹ năng</p>
            </div>
          )}
          <button type="button" onClick={() => navigate('/luyen-tap')}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-focus">
            {exercise && <ArrowLeft size={17} aria-hidden="true" />} Luyện thi HSK
            {!exercise && <ChevronRight size={17} aria-hidden="true" />}
          </button>
          {exercise && (
            <button type="button" ref={toggleRef} aria-expanded={showModes} aria-controls="practice-options"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-focus"
              onClick={() => setShowModes(prev => !prev)}>
              <LayoutGrid size={16} aria-hidden="true"/> {showModes ? 'Thu gọn' : 'Đổi bài luyện'}
            </button>
          )}
        </div>
        <div
          id="practice-options"
          role="group"
          aria-label="Kiểu luyện tập"
          data-testid="practice-exercise-cards-grid"
          className={showPicker ? 'grid items-start gap-3 mt-3 @min-[52rem]:grid-cols-3 @min-[52rem]:gap-5' : 'hidden'}
        >
          {PRACTICE_GROUPS.map(group => (
            <div key={group.title} className="min-w-0">
              <h2 className="text-base font-bold text-ink mb-1.5">{group.title}</h2>
              <ul className="rounded-2xl border border-border bg-surface overflow-hidden divide-y divide-border">
                {group.exercises.map(({ icon: Icon, id, label, detail, tint }) => {
                  const current = activeTab === id;
                  const missingWords = id === 'viet-chu-mu' && !slides.length;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        data-testid={`practice-tab-${id}`}
                        aria-current={current ? 'page' : undefined}
                        disabled={missingWords}
                        onClick={() => current ? closePicker() : navigate(`/luyen-tap/${id}`)}
                        className={`flex w-full scroll-mt-20 scroll-mb-24 items-center gap-2.5 px-3 py-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:cursor-default ${
                          current ? 'bg-primary-soft text-primary-text' : 'text-ink enabled:hover:bg-surface-2'
                        }`}
                      >
                        <span className={`grid size-9 place-items-center shrink-0 rounded-xl ${tint}`}>
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="flex-1">
                          <span className="block text-sm font-semibold">{label}</span>
                          <span className="block text-xs text-ink-muted mt-0.5">{missingWords ? 'Thêm từ vào bài học để luyện viết' : detail}</span>
                        </span>
                        {current ? <CheckCircle2 size={18} aria-hidden="true" />
                          : !missingWords && <ChevronRight size={17} aria-hidden="true" className="shrink-0 text-ink-subtle"/>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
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
              <h2 className="text-lg font-semibold text-ink">
                Điền từ vào chỗ trống (Cloze Deletion · HSK 3.0)
              </h2>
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

      {activeTab === 'phan-xa-thanh' && (
        <React.Suspense fallback={<p role="status">Đang tải bài nghe…</p>}>
          <TonePractice/>
        </React.Suspense>
      )}

      {/* Mode 3: Blind Stroke Recall Quiz (Kiểm tra viết chữ mù) & Bi-directional Recall */}
      {activeTab === 'viet-chu-mu' && activeBlindSlide && (
        <section
          data-testid="practice-blind-stroke-section"
          className="rounded-3xl bg-surface border border-border p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                Kiểm tra Viết Chữ Mù (Blind Stroke Recall Quiz) & Phản xạ 2 chiều
              </h2>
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
            <h2 className="text-lg font-semibold text-ink">
              Chấm bài viết HSK theo tiêu chí chấm thi
            </h2>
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
              <FileCheck2 className="w-4 h-4" />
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

      {/* HSKK speaking practice */}
      {activeTab === 'luyen-thi-hskk' && (
        <section
          data-testid="practice-hskk-section"
          className="rounded-3xl liquid-glass-card border border-border p-3 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="text-lg font-bold text-ink">Luyện nói HSKK</h2>
              <p className="text-sm text-ink-muted mt-1">Chọn một phần để luyện nói hoặc nhập câu trả lời.</p>
            </div>

            {/* 3 HSKK Exam Part Switcher */}
            <div
              role="tablist"
              aria-label="Phần luyện nói HSKK"
              data-testid="hskk-part-tabs"
              className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-surface-2 border border-border p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={hskkPart === 'part1-repeat'}
                data-testid="hskk-part-1-btn"
                onClick={() => chooseHskkPrompt('part1-repeat')}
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
                onClick={() => chooseHskkPrompt('part2-picture')}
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
                onClick={() => chooseHskkPrompt('part3-open-45s')}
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
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="hskk-play-model-btn"
                    disabled={hskkIsRecording}
                    onClick={() => speakChinese(activeRepeatPrompt.hanzi)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Nghe câu mẫu</span>
                  </button>
                  <button
                    type="button"
                    data-testid="hskk-next-prompt-btn"
                    onClick={() => chooseHskkPrompt(hskkPart, hskkQuestionIdx + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface border border-border text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Đổi câu</span>
                  </button>
                </div>
              </div>

              <details key={hskkQuestionIdx} className="rounded-xl bg-surface border border-border p-3.5 space-y-1">
                <summary className="text-sm font-medium text-primary cursor-pointer">Xem câu mẫu và pinyin</summary>
                <p lang="zh-CN" className="font-hanzi text-xl font-bold text-ink">
                  {activeRepeatPrompt.hanzi}
                </p>
                <p className="text-sm text-primary font-medium">{activeRepeatPrompt.pinyin}</p>
                <p className="text-xs text-ink-muted">{activeRepeatPrompt.meaning}</p>
              </details>
            </div>
          )}

          {/* Part 2: Nhìn tranh mô tả bằng từ vựng HSK đang học (看图说话) */}
          {hskkPart === 'part2-picture' && activePictureSlide && (
            <div
              data-testid="hskk-part2-panel"
              className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch rounded-2xl bg-surface-2/75 border border-border p-4"
            >
              <div className="md:col-span-5 self-start rounded-2xl overflow-hidden border border-border">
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
                      onClick={() => chooseHskkPrompt(hskkPart, hskkQuestionIdx + 1)}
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
                    ({activePictureSlide.pinyin} — {activePictureSlide.meaning}). Chạm để nghe các từ đã học.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {slides.slice(0, 6).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={hskkIsRecording}
                        onClick={() => speakChinese(s.hanzi)}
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
                {activePictureSlide.exampleHanzi && (
                  <details key={hskkQuestionIdx} className="text-sm text-ink-muted bg-surface/80 rounded-xl p-2.5 border border-border">
                    <summary className="font-medium text-primary cursor-pointer">Xem câu mẫu</summary>
                    <p lang="zh-CN" className="font-hanzi text-ink text-lg">{activePictureSlide.exampleHanzi}</p>
                    {activePictureSlide.exampleMeaning}
                  </details>
                )}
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
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    data-testid="hskk-countdown-timer"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold tabular-nums ${
                      hskkCountdownSec <= 10
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-500 animate-pulse'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{hskkCountdownSec ? hskkCountdownSec + ' / 45 giây' : 'Hết giờ'}</span>
                  </div>
                  <button
                    type="button"
                    data-testid="hskk-timer-toggle-btn"
                    disabled={hskkIsRecording}
                    onClick={() => {
                      if (hskkCountdownSec === 0) setHskkCountdownSec(45);
                      setHskkTimerRunning((r) => !r);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    {hskkTimerRunning ? 'Tạm dừng' : hskkCountdownSec > 0 && hskkCountdownSec < 45 ? 'Tiếp tục' : 'Bắt đầu'}
                  </button>
                  <button
                    type="button"
                    disabled={hskkIsRecording}
                    onClick={() => {
                      setHskkCountdownSec(45);
                      setHskkTimerRunning(false);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-surface border border-border text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Đặt lại
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-surface border border-border p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p lang="zh-CN" className="font-hanzi text-lg font-bold text-ink">
                    {activeOpenQuestion.questionZh}
                  </p>
                  <button
                    type="button"
                    disabled={hskkIsRecording}
                    onClick={() => speakChinese(activeOpenQuestion.questionZh)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-soft text-primary text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Nghe câu hỏi</span>
                  </button>
                  <button type="button" onClick={() => chooseHskkPrompt(hskkPart, hskkQuestionIdx + 1)}
                    className="px-2.5 py-1 rounded-lg text-primary text-xs font-semibold cursor-pointer">
                    Đổi câu hỏi
                  </button>
                </div>
                <p className="text-xs text-primary">{activeOpenQuestion.questionPinyin}</p>
                <p className="text-xs text-ink-muted">{activeOpenQuestion.questionVi}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-ink-muted">Từ gợi ý</span>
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
                <details key={hskkQuestionIdx} data-testid="hskk-open-sample">
                  <summary className="text-sm font-medium text-primary cursor-pointer py-1">Xem câu trả lời mẫu</summary>
                  <p lang="zh-CN" className="font-hanzi text-lg text-ink">{activeOpenQuestion.sampleAnswerZh}</p>
                </details>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="hskk-response" className="block text-sm font-semibold text-ink">Câu trả lời của bạn</label>
            <textarea
              id="hskk-response"
              lang="zh-CN"
              rows={3}
              maxLength={600}
              data-testid="hskk-response-input"
              aria-describedby="hskk-help hskk-status"
              readOnly={hskkIsRecording}
              value={hskkResponseText}
              onChange={(event) => {
                setHskkResponseText(event.target.value);
                setHskkEvalResult(null);
                setHskkMessage('');
              }}
              placeholder="Nhập chữ Hán hoặc dùng micro"
              className="block w-full resize-y rounded-2xl bg-surface-2 border border-border px-3.5 py-2 text-lg font-hanzi text-ink focus:border-primary"
            />
            <p id="hskk-help" className="text-xs leading-relaxed text-ink-muted">
              Góp ý dựa trên văn bản bạn nhập hoặc lời nói được chuyển thành chữ. Phần này chưa đo cao độ hay độ trôi chảy của giọng nói.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="hskk-record-btn"
                onClick={handleToggleHskkRecording}
                className={`inline-flex items-center justify-center gap-2 h-11 px-4 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                  hskkIsRecording
                    ? 'bg-rose-600 text-white'
                    : 'bg-primary text-on-primary hover:bg-primary-hover'
                }`}
              >
                {hskkIsRecording ? <><MicOff size={17} /> Dừng nói</> : <><Mic size={17} /> Trả lời bằng giọng nói</>}
              </button>
              <button
                type="button"
                data-testid="hskk-submit-eval-btn"
                disabled={hskkIsRecording || !hasResponse}
                onClick={() => handleEvaluateHskk()}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-2xl bg-surface-2 enabled:hover:bg-primary-soft border border-primary/35 text-primary text-sm font-semibold enabled:cursor-pointer disabled:opacity-60"
              >
                <Sparkles size={17} /> Xem góp ý
              </button>
            </div>
            <p id="hskk-status" role="status" className="text-sm text-ink-muted">
              {hskkIsRecording ? 'Đang nghe… Bấm Dừng nói khi bạn trả lời xong.'
                : hskkMessage || (hskkResponseText.trim() && !hasResponse ? 'Hãy nhập câu trả lời bằng chữ Hán.' : '')}
            </p>
          </div>

          {hskkEvalResult && (
            <div data-testid="hskk-scorecard" aria-live="polite"
              className="rounded-2xl bg-surface-2 border border-border p-4 space-y-3 text-sm text-ink">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold">
                  {hskkPart === 'part1-repeat' ? 'Độ khớp với câu mẫu · ' + hskkEvalResult.totalScore + '%'
                    : 'Đã dùng ' + hskkEvalResult.targetHits.length + '/' + hskkEvalResult.targetCount + ' từ gợi ý'}
                </h3>
                <span data-testid="hskk-metric-fluency" className="text-ink-muted">{hskkEvalResult.hanziCount} chữ Hán</span>
              </div>
              <p>{hskkEvalResult.feedbackVi}</p>
              <div data-testid="hskk-metric-hsk3-vocab" className="flex flex-wrap gap-2 items-center">
                <span className="text-ink-muted">Từ trong bài bạn đã dùng</span>
                {hskkEvalResult.hsk3VocabCount ? hskkEvalResult.hsk3VocabMatched.map((word) => (
                  <span key={word} lang="zh-CN" className="font-hanzi text-base px-2 py-0.5 rounded-lg bg-surface text-primary">
                    {word}
                  </span>
                )) : '0'}
              </div>
              <div data-testid="hskk-metric-tone-sandhi" className="rounded-xl bg-surface px-3 py-2 leading-relaxed">
                <h5 className="font-semibold text-primary">Gợi ý luyện đọc</h5>
                <p>{hskkEvalResult.toneSandhiNotes[0]}</p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

