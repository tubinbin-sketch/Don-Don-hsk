import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  EyeOff,
  FileCheck2,
  HelpCircle,
  ListChecks,
  Music2,
  PenTool,
  Puzzle,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { VocabSlide } from '../data/chineseData';
import { appStore } from '../context/AppStoreContext';
import {
  applySrsRatingToRecords,
  evaluateSentenceBuilderOrder,
  HSK3_SENTENCE_BUILDER_CHALLENGES,
  loadStoredSrsRecords,
  recordDailyWordReview,
  saveStoredSrsRecords,
  type SentenceBuilderEvaluation,
  type SrsRating,
} from '../utils/hskStudyHelpers';
import { playGentleChime, speakChinese } from '../utils/speech';
import { getAuthBearerHeaders } from '../utils/chineseEngine';
import { ArenaSentenceBuilderSection } from './arena/ArenaSentenceBuilderSection';
import { ArenaSpeedTestSection } from './arena/ArenaSpeedTestSection';
import { SPEED_TEST_10_QUESTIONS } from './arena/arenaDataAndHelpers';
import { MiZiGeBackdrop } from './ui/MiZiGe';

type PracticeTab =
  | 'ghep-cau'
  | 'trac-nghiem'
  | 'dien-tu'
  | 'phan-xa-thanh'
  | 'viet-chu-mu'
  | 'cham-viet-ai';

const TABS: { id: PracticeTab; label: string; icon: typeof Puzzle }[] = [
  { id: 'ghep-cau', label: 'Ghép câu', icon: Puzzle },
  { id: 'trac-nghiem', label: 'Trắc nghiệm nhanh', icon: ListChecks },
  { id: 'dien-tu', label: 'Điền từ (Cloze)', icon: HelpCircle },
  { id: 'phan-xa-thanh', label: 'Phản xạ Thanh điệu', icon: Music2 },
  { id: 'viet-chu-mu', label: 'Viết chữ mù & 2 chiều', icon: EyeOff },
  { id: 'cham-viet-ai', label: 'Chấm viết HSK AI', icon: FileCheck2 },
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

/** Self-practice: nothing here is graded for the class or sent to the teacher. */
export const PracticeStudio: React.FC<{ slides: VocabSlide[]; studentName: string }> = ({
  slides,
  studentName,
}) => {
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
      recordDailyWordReview(activeBlindSlide.id, slides);
      playGentleChime(rating === 'mastered' ? 880 : rating === 'good' ? 659.25 : 440, 0.2);
    }
  };

  const handleGradeWriting = async () => {
    if (!writingDraft.trim()) return;
    setIsGradingWriting(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await fetch('/api/ai/grade-writing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          sentence: writingDraft.trim(),
          targetKeywords,
          hskLevel: 'HSK 3',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.score === 'number') {
          setWritingEval(data);
          setIsGradingWriting(false);
          return;
        }
      }
    } catch {
      // Fallback to deterministic local HSK writing evaluator
    }
    setWritingEval(evaluateWritingLocally(writingDraft, targetKeywords));
    setIsGradingWriting(false);
  };

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Kiểu luyện tập"
        className="flex items-end gap-1 border-b border-border overflow-x-auto no-scrollbar"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`practice-tab-${t.id}`}
              onClick={() => navigate(t.id === 'ghep-cau' ? '/luyen-tap' : `/luyen-tap/${t.id}`)}
              className={`inline-flex items-center gap-2 h-11 px-3 sm:px-4 -mb-px border-b-2 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'border-primary text-primary font-semibold'
                  : 'border-transparent text-ink-muted hover:text-ink font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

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
                  className="rounded-2xl bg-surface-2/60 border border-border p-4 space-y-2.5"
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
                      className="h-9 px-2.5 rounded-xl bg-surface border border-border text-xs font-semibold text-ink hover:text-primary inline-flex items-center gap-1 cursor-pointer shrink-0"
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
    </div>
  );
};

