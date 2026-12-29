import { getRouteSeoMeta } from '../utils/seoManager';
import { useSearchParams } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ear,
  Eye,
  EyeOff,
  Headphones,
  Lightbulb,
  Mic,
  Newspaper,
  Play,
  Plus,
  Repeat,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { LessonVoicePicker } from './lesson/LessonVoicePicker';
import { useReveal } from '../hooks/useReveal';
import type { VocabSlide } from '../data/chineseData';
import {
  GENRE_LABELS,
  READING_PASSAGES,
  passagesForTier,
  TIER_LABELS,
  tierForLevel,
  type ReadingTier,
} from '../data/readingLibrary';
import { useAppStoreSelector } from '../context/AppStoreContext';
import { getStoredAssignment, hasAssignmentQuestions } from '../utils/assignmentParser';
import { SMART_HANZI_DICTIONARY } from '../utils/chineseEngine';
import { tonePlaybackText } from '../utils/tonePlayback';
import { recordStudyActivity } from '../utils/hskStudyHelpers';
import { toneTargets } from './shadowing/toneTargets';
import {
  classifyMicError,
  MIC_ISSUE_TEXT,
  MicIssue,
  micPermissionSteps,
  MicSession,
  releaseAllMicSessions,
} from '../utils/micCapture';
import {
  getPronunciationTips,
  REASON_LABELS,
  rememberReadings,
  SentenceScore,
} from '../utils/pronunciationScoring';
import {
  cancelChineseSpeech,
  describeSpeechFailure,
  estimateChineseSpeechMs,
  getPreferredSpeechRate,
  getSlowSpeechRate,
  isSpeechRecognitionSupported,
  MAX_RECORDING_SECONDS,
  playGentleChime,
  speakChineseAsync,
  startChineseSpeechRecognition,
  type SpeechFailureReason,
} from '../utils/speech';
import {
  buildShadowingLibrary,
  type CustomShadowPassage,
  HSK_LEVELS,
  type HskLevel,
  LEVEL_PRESETS,
  loadCustomPassages,
  loadShadowLevel,
  loadShadowProgress,
  recordShadowAttempt,
  saveCustomPassages,
  saveShadowLevel,
  type ShadowSentence,
  SOURCE_LABELS,
  splitIntoShadowSentences,
} from '../utils/shadowing';
import {
  type ChineseScriptMode,
  computePassageHskCoverage,
  evaluateShadowingTake3Metrics,
  getHskBadgeClass,
  getHskUnderlineClass,
  type GradedShadowArticle,
  type HskUnderlineMode,
  type PinyinDisplayFilter,
  SHADOWING_SPEED_OPTIONS,
  SHADOWING_TOPIC_LABELS,
  type ShadowingTopicCategory,
  shouldDisplayTokenPinyin,
  type ThreeMetricShadowScore,
  TODAII_GRADED_SHADOWING_ARTICLES,
  tokenizeShadowSentenceWithHsk,
  type TokenizedShadowWord,
  toTraditionalHanzi,
} from '../utils/shadowingAdvancedEngine';
import {
  AdaptiveShadowingToolbar,
  BinBinAiShadowingGenerator,
  InlineWordLookupPopover,
  ThreeMetricScorePanel,
  WaveformPitchCanvas,
} from './shadowing/ShadowingSubcomponents';
import { LazyErrorBoundary } from './LazyErrorBoundary';
import { GlassIcon } from './ui/GlassIcon';

type StudioTabMode = 'level' | 'todaii' | 'video' | 'passage';

/** Nhãn ngắn hiện trên thanh gấp gọn "Thiết lập bài luyện" ở điện thoại. */
const MODE_SHORT_LABELS: Record<StudioTabMode, string> = {
  level: 'Câu theo cấp',
  todaii: 'Bản tin & hội thoại',
  video: 'Video & Shorts',
  passage: 'Bài đọc & văn thơ',
};

function modeShortLabel(mode: StudioTabMode): string {
  return MODE_SHORT_LABELS[mode];
}
type Phase = 'idle' | 'playing' | 'listening' | 'pause' | 'self';

const CLOSING_PUNCTUATION = /[，。！？、；：,.!?]/;
const HANZI_RE = /[㐀-鿿]/;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function scoreTone(score: number): string {
  if (score >= 85) return 'text-success';
  if (score >= 60) return 'text-warning';
  return 'text-danger';
}

// The optional video bundle is not in the offline cache. Normal shadowing
// and city missions must work even if the video tab has never been opened.
const YouTubeOpenQuizHub = React.lazy(() => import('./video/YouTubeOpenQuizHub')
  .then(m => ({ default: m.YouTubeOpenQuizHub })));
const MissionLauncher = React.lazy(() => import('./toys/CityMission').then(m => ({ default: m.MissionLauncher })));
// A transcript can suggest what to practise, but cannot measure a tone.
const recognitionLabels = {
  ...REASON_LABELS,
  exact: 'Khớp chữ',
  tone: 'Chữ nhận dạng có thanh khác',
  initial: 'Cần đối chiếu phụ âm đầu',
  final: 'Cần đối chiếu vần',
};

const ToneCoach = React.lazy(() => import('./lesson/ToneCoach'));

function ensurePreservesPitch(audio: HTMLAudioElement, playbackRate: number) {
  audio.playbackRate = playbackRate;
  (audio as any).preservesPitch = true;
  (audio as any).mozPreservesPitch = true;
  (audio as any).webkitPreservesPitch = true;
}

/* -------------------------------------------------------------------------- */
/* Live level store: the visualiser re-renders on its own, not the studio      */
/* -------------------------------------------------------------------------- */

type LevelListener = (level: number, bars: number[]) => void;
function createLevelStore() {
  const listeners = new Set<LevelListener>();
  return {
    emit: (level: number, bars: number[]) => listeners.forEach((l) => l(level, bars)),
    subscribe: (l: LevelListener) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Studio                                                                      */
/* -------------------------------------------------------------------------- */

export interface ShadowingReturnMeta {
  mode: StudioTabMode;
  itemId?: string;
  sentenceIndex?: number;
  timestamp?: number;
}

export const ShadowingStudio: React.FC<{
  slides: VocabSlide[];
  /** Bấm vào một chữ để mở sang trang Từ điển chi tiết nếu cần. */
  onLookupWord?: (word: string, context?: ShadowingReturnMeta) => void;
  /** Bấm Luyện viết trực tiếp từ popover tra từ nhanh. */
  onPracticeWriting?: (hanzi: string, context?: ShadowingReturnMeta) => void;
  /** Đồng bộ slide mới khi lưu Flashcard nhanh từ popover. */
  onAddSlides?: (newSlides: VocabSlide[]) => void;
  /** Tab mở sẵn (từ ô tìm kiếm hoặc quay lại bài học): level, todaii, video, passage. */
  initialMode?: string;
  /** Bài đọc mở sẵn (từ ô tìm kiếm hoặc quay lại bài học). */
  initialPassageId?: string;
  /** Chỉ số câu mở sẵn (0-based) khi quay lại từ Từ điển / Luyện viết. */
  initialSentenceIndex?: number;
  /** Mã video YouTube mở sẵn khi quay lại chế độ Video. */
  initialVideoId?: string;
  /** Mốc thời gian video (giây) khi quay lại chế độ Video. */
  initialVideoTimestamp?: number;
}> = ({
  slides,
  onLookupWord,
  onPracticeWriting,
  onAddSlides,
  initialMode,
  initialPassageId,
  initialSentenceIndex,
  initialVideoId,
  initialVideoTimestamp,
}) => {
  useReveal();
  const initialPassage = initialPassageId
    ? READING_PASSAGES.find((item) => item.id === initialPassageId) || null
    : null;
  const initialTodaiiArticle = initialPassageId
    ? TODAII_GRADED_SHADOWING_ARTICLES.find((item) => item.id === initialPassageId) || null
    : null;
  const latestAssignment = useAppStoreSelector((s) => s.latestAssignment);
  const assignment = useMemo(() => {
    if (latestAssignment) return hasAssignmentQuestions(latestAssignment) ? latestAssignment : null;
    const stored = getStoredAssignment();
    return hasAssignmentQuestions(stored) ? stored : null;
  }, [latestAssignment]);

  const [customPassages, setCustomPassages] = useState<CustomShadowPassage[]>(() => loadCustomPassages());
  const library = useMemo(
    () => buildShadowingLibrary({ slides, dictionary: SMART_HANZI_DICTIONARY, assignment, customPassages }),
    [slides, assignment, customPassages]
  );
  const countByLevel = useMemo(() => {
    const counts: Record<number, number> = {};
    library.forEach((s) => {
      counts[s.level] = (counts[s.level] || 0) + 1;
    });
    return counts;
  }, [library]);

  const [level, setLevel] = useState<HskLevel>(() => loadShadowLevel() || 1);
  // Keep the learner's preferred pace across levels and sources. Recorded
  // dialogues sound most natural at their original speed by default.
  const [rate, setRate] = useState(getPreferredSpeechRate);
  const [showMeaning, setShowMeaning] = useState(true);

  // Feature 1: Adaptive Pinyin & HSK Highlighter state
  const [pinyinFilter, setPinyinFilter] = useState<PinyinDisplayFilter>('all');
  const [underlineMode, setUnderlineMode] = useState<HskUnderlineMode>('all');
  const [scriptMode, setScriptMode] = useState<ChineseScriptMode>('simplified');
  const [fontSizePx, setFontSizePx] = useState<number>(18);
  const [showSandhiNotes, setShowSandhiNotes] = useState<boolean>(true);

  // Nghe chay và tự qua câu
  /** Nghe chay: che chữ Hán cho tới khi có điểm của lượt đọc. */
  const [hideText, setHideText] = useState<boolean>(false);
  const [autoAdvanceOn80, setAutoAdvanceOn80] = useState<boolean>(true);

  // Feature 3: 58s Continuous Recording timer + A-B Repeat & Loop Sentence
  const [elapsedRecSec, setElapsedRecSec] = useState<number>(0);
  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [loopCurrentSentence, setLoopCurrentSentence] = useState<boolean>(false);
  const [abLoopEnabled, setAbLoopEnabled] = useState<boolean>(false);
  const [abStartIdx, setAbStartIdx] = useState<number>(0);
  const [abEndIdx, setAbEndIdx] = useState<number>(2);

  // Feature 5: Content Hub (Level / Todaii Graded Articles / Video Shadowing / Classical Passages)
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<StudioTabMode>(searchParams.has('city') ? 'todaii' : 'level');
  // Mode switches keep the current lesson mounted and do not change the URL.
  const cityView = mode === 'todaii' && searchParams.has('city');
  useEffect(() => {
    document.title = getRouteSeoMeta('/shadowing', cityView ? '?city' : '?che-do=' + mode).title;
  }, [mode, cityView]);
  // Trên điện thoại, khu thiết lập gấp gọn để thẻ luyện câu là tiêu điểm duy nhất.
  const [isSetupOpen, setIsSetupOpen] = useState(true);
  const [searchText, setSearchText] = useState('');
  const practiceRef = useRef<HTMLElement>(null);
  const [tier, setTier] = useState<ReadingTier>(
    () => initialPassage?.tier || tierForLevel(loadShadowLevel() || 1)
  );
  const [passageId, setPassageId] = useState<string | null>(initialPassage?.id || null);
  const [todaiiArticles, setTodaiiArticles] = useState<GradedShadowArticle[]>(
    () => TODAII_GRADED_SHADOWING_ARTICLES
  );
  const [selectedTopic, setSelectedTopic] = useState<ShadowingTopicCategory>('all');
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    () => initialTodaiiArticle?.id || TODAII_GRADED_SHADOWING_ARTICLES[0].id
  );
  const [rolePlayTargetRole, setRolePlayTargetRole] = useState<'ALL' | 'B'>('ALL');
  const [showAiGenerator, setShowAiGenerator] = useState<boolean>(false);
  // Các tùy chỉnh hiển thị (pinyin, giản/phồn thể, cỡ chữ…) mặc định thu gọn để
  // phần luyện đọc nằm ngay trong màn hình đầu tiên.
  const [showDisplaySettings, setShowDisplaySettings] = useState<boolean>(false);

  // Feature 6: 1-Tap Inline Lookup Popover state
  const [inlineLookupWord, setInlineLookupWord] = useState<TokenizedShadowWord | null>(null);

  const passage = useMemo(
    () => (mode === 'passage' ? READING_PASSAGES.find((item) => item.id === passageId) || null : null),
    [mode, passageId]
  );
  const tierPassages = useMemo(() => passagesForTier(tier), [tier]);

  const filteredTodaiiArticles = useMemo(() => {
    return todaiiArticles.filter((art) => {
      if (mode === 'video' && art.format !== 'video') return false;
      if (selectedTopic !== 'all' && art.topic !== selectedTopic) return false;
      return true;
    });
  }, [todaiiArticles, mode, selectedTopic]);

  const activeTodaiiArticle = useMemo(() => {
    if (mode !== 'todaii' && mode !== 'video') return null;
    return (
      filteredTodaiiArticles.find((a) => a.id === selectedArticleId) ||
      filteredTodaiiArticles[0] ||
      todaiiArticles[0] ||
      null
    );
  }, [mode, filteredTodaiiArticles, selectedArticleId, todaiiArticles]);

  const activeArticleCoverage = useMemo(() => {
    if (!activeTodaiiArticle) return null;
    return computePassageHskCoverage(activeTodaiiArticle.lines, level, slides);
  }, [activeTodaiiArticle, level, slides]);

  const sentences = useMemo(() => {
    if ((mode === 'todaii' || mode === 'video') && activeTodaiiArticle) {
      return activeTodaiiArticle.lines.map((line, i) => ({
        id: `todaii-${activeTodaiiArticle.id}-${i}`,
        hanzi: line.hanzi,
        pinyin: line.pinyin,
        meaning: line.meaning,
        level: Math.min(6, Math.max(1, activeTodaiiArticle.hskLevel)) as HskLevel,
        source: 'library' as const,
        sourceLabel: line.speakerName
          ? `${line.speakerName} · ${activeTodaiiArticle.title}`
          : activeTodaiiArticle.title,
        speaker: line.speaker,
        speakerName: line.speakerName,
        startTimeSec: line.startTimeSec,
        endTimeSec: line.endTimeSec,
      }));
    }
    if (passage) {
      return passage.lines.map((line, i) => ({
        id: `read-${passage.id}-${i}`,
        hanzi: line.hanzi,
        pinyin: line.pinyin,
        meaning: line.meaning,
        level: (passage.levels[0] || 5) as HskLevel,
        source: 'library' as const,
        sourceLabel: passage.title,
      }));
    }
    return library.filter((s) => s.level === level);
  }, [mode, activeTodaiiArticle, passage, library, level]);

  const [index, setIndex] = useState(() =>
    typeof initialSentenceIndex === 'number' && initialSentenceIndex >= 0
      ? initialSentenceIndex
      : 0
  );
  const safeIndex = sentences.length ? Math.min(index, sentences.length - 1) : 0;
  const current: (ShadowSentence & { speaker?: string; speakerName?: string; startTimeSec?: number; endTimeSec?: number }) | undefined =
    sentences[safeIndex];
  // Jump to a group without filtering the practice queue. The dictionary's
  // return link and progress both refer to positions in the complete list.
  const sources = useMemo(() => Array.from(new Set(sentences.map(s => s.source))), [sentences]);

  const [phase, setPhase] = useState<Phase>('idle');
  const [autoMode, setAutoMode] = useState(false);
  const [result, setResult] = useState<SentenceScore | null>(null);
  const [threeMetrics, setThreeMetrics] = useState<ThreeMetricShadowScore | null>(null);
  const [selectedSyl, setSelectedSyl] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [offerSamples, setOfferSamples] = useState(false);
  const [micIssue, setMicIssue] = useState<MicIssue | null>(null);
  const [selfMode, setSelfMode] = useState(false);
  const [selfRated, setSelfRated] = useState<string | null>(null);
  const [karaokeIdx, setKaraokeIdx] = useState(-1);
  const tonePanel = useRef<HTMLDetailsElement>(null);
  const [toneOpen, setToneOpen] = useState(false);
  const [slowTake, setSlowTake] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [playingMine, setPlayingMine] = useState(false);
  const [progress, setProgress] = useState(loadShadowProgress);
  const progressRef = useRef(progress);
  const recognitionSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  const runIdRef = useRef(0);
  const stopRecognitionRef = useRef<(() => void) | null>(null);
  const micRef = useRef<MicSession | null>(null);
  const karaokeTimerRef = useRef<number | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const mineAudioRef = useRef<HTMLAudioElement | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const levelStore = useMemo(() => createLevelStore(), []);

  // Tokenize current sentence with HSK levels, Traditional script, Tone Sandhi & Prosody
  const tokenizedSentence = useMemo(() => {
    if (!current) return { words: [] as TokenizedShadowWord[], prosody: null };
    return tokenizeShadowSentenceWithHsk(current.hanzi, current.pinyin, slides);
  }, [current, slides]);

  // Characters of the current sentence with their pinyin (karaoke tokens).
  const tokens = useMemo(() => {
    if (!current) return [] as { char: string; traditionalChar: string; pinyin: string; spokenPinyin: string; hanziIndex: number; hskLevel: number; wordObj?: TokenizedShadowWord }[];
    const charList: {
      char: string;
      traditionalChar: string;
      pinyin: string;
      spokenPinyin: string;
      hanziIndex: number;
      hskLevel: number;
      wordObj?: TokenizedShadowWord;
    }[] = [];

    for (const w of tokenizedSentence.words) {
      if (w.isPunctuation) {
        charList.push({
          char: w.hanzi,
          traditionalChar: w.traditional,
          pinyin: '',
          spokenPinyin: '',
          hanziIndex: -1,
          hskLevel: 1,
        });
      } else {
        for (const c of w.chars) {
          charList.push({
            char: c.char,
            traditionalChar: c.traditionalChar,
            pinyin: c.pinyin,
            spokenPinyin: c.spokenPinyin,
            hanziIndex: c.hanziIndex,
            hskLevel: w.hskLevel,
            wordObj: w,
          });
        }
      }
    }
    return charList;
  }, [current, tokenizedSentence]);

  const hasAlignedPinyin = tokens.some((t) => t.pinyin);

  useEffect(() => {
    if (current) rememberReadings(current.hanzi, current.pinyin);
  }, [current]);


  const clearKaraoke = () => {
    if (karaokeTimerRef.current) window.clearInterval(karaokeTimerRef.current);
    karaokeTimerRef.current = null;
  };

  const clearRecTimer = () => {
    if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    recTimerRef.current = null;
  };

  const releaseMic = useCallback(() => {
    stopRecognitionRef.current?.();
    stopRecognitionRef.current = null;
    micRef.current?.release();
    micRef.current = null;
    clearRecTimer();
    releaseAllMicSessions();
  }, []);

  const stopAll = useCallback(() => {
    runIdRef.current += 1;
    cancelChineseSpeech();
    clearKaraoke();
    clearRecTimer();
    setKaraokeIdx(-1);
    releaseMic();
    mineAudioRef.current?.pause();
    setPlayingMine(false);
    setPhase('idle');
    setAutoMode(false);
  }, [releaseMic]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') stopAll();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', stopAll);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', stopAll);
      stopAll();
    };
  }, [stopAll]);

  useEffect(
    () => () => {
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    },
    [recordingUrl]
  );

  // Keep the active row visible in the sentence list
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-row="${safeIndex}"]`);
    if (!list || !row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = Math.max(0, top - 8);
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      // Jump by full rows rather than clipping the first translation below search.
      let anchor = row;
      while (anchor.previousElementSibling instanceof HTMLElement &&
          row.offsetTop + row.offsetHeight - anchor.previousElementSibling.offsetTop <= list.clientHeight - 16) {
        anchor = anchor.previousElementSibling;
      }
      list.scrollTop = anchor.offsetTop - list.offsetTop - 8;
    }
  }, [safeIndex, level]);

  const resetTake = () => {
    setResult(null);
    setThreeMetrics(null);
    setSelectedSyl(null);
    setNotice(null);
    setOfferSamples(false);
    setSelfRated(null);
    setRecordingUrl(null);
    setElapsedRecSec(0);
    setLiveInterimText('');
    setInlineLookupWord(null);
  };

  const resetPlaylist = () => {
    stopAll();
    setAbLoopEnabled(false);
    setSelfMode(false);
    setMicIssue(null);
    setIndex(0);
    resetTake();
  };

  const changeLevel = (next: HskLevel) => {
    resetPlaylist();
    setLevel(next);
    saveShadowLevel(next);
  };

  const revealPractice = () => {
    requestAnimationFrame(() => {
      const panel = practiceRef.current;
      const deck = panel?.querySelector('.shadow-deck');
      if (!panel || !deck) return;
      const bottomBar = window.innerWidth < 1024 ? 80 : 0;
      if (deck.getBoundingClientRect().bottom > window.innerHeight - bottomBar ||
          panel.getBoundingClientRect().top < 0) {
        panel.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
  };

  const goTo = (nextIndex: number) => {
    stopAll();
    if (!sentences.length) return;
    setIndex((nextIndex + sentences.length) % sentences.length);
    resetTake();
    revealPractice();
  };

  const jumpToSource = (source: string) => {
    const first = sentences.findIndex(s => s.source === source);
    if (first < 0) return;
    setSearchText('');
    setAbLoopEnabled(false);
    goTo(first);
  };

  /* ------------------------------- model voice ------------------------------ */

  const speakWithKaraoke = async (sentence: ShadowSentence, run: number) => {
    const total = Array.from(sentence.hanzi).filter((c) => HANZI_RE.test(c)).length;
    let boundaryIdx = -1;
    setKaraokeIdx(-1);
    const startTimer = (durationMs?: number) => {
      if (run !== runIdRef.current) return;
      const duration = durationMs || (estimateChineseSpeechMs(sentence.hanzi, rate) - 320);
      const perChar = Math.max(70, duration / Math.max(1, total));
      const startedAt = performance.now();
      clearKaraoke();
      setKaraokeIdx(0);
      karaokeTimerRef.current = window.setInterval(() => {
        if (run !== runIdRef.current) return;
        const byTime = Math.min(total - 1, Math.floor((performance.now() - startedAt) / perChar));
        setKaraokeIdx(Math.max(byTime, boundaryIdx));
      }, 55);
    };
    await speakChineseAsync(sentence.hanzi, rate, {
      onStart: startTimer,
      onUnavailable: () => {
        if (run !== runIdRef.current) return;
        stopAll();
        const canSwitch = sentence.source !== 'everyday' && sources.includes('everyday');
        setNotice(canSwitch
          ? 'Chọn Giao tiếp để nghe mẫu có sẵn hoặc cài giọng Phổ thông (zh-CN) trên máy.'
          : 'Chưa phát được câu này. Hãy kiểm tra âm thanh hoặc cài giọng Phổ thông (zh-CN) trên máy.');
        setOfferSamples(canSwitch);
      },
      onBoundary: (charIndex) => {
        boundaryIdx = Array.from(sentence.hanzi.slice(0, charIndex)).filter((c) =>
          HANZI_RE.test(c)
        ).length;
      },
    });
    if (run !== runIdRef.current) return;
    clearKaraoke();
    setKaraokeIdx(total);
  };

  const playModel = async (preview = false) => {
    if (!current) return;
    stopAll();
    const run = runIdRef.current;
    setNotice(null);
    setOfferSamples(false);
    setInlineLookupWord(null);

    // Each change to the repeat settings cancels this run. Previewing a new
    // voice always plays the displayed sentence exactly once.
    const range = !preview && abLoopEnabled && sentences.length > 1;
    const start = range ? Math.min(abStartIdx, sentences.length - 1) : safeIndex;
    const end = range ? Math.max(start, Math.min(abEndIdx, sentences.length - 1)) : start;
    const repeat = !preview && (loopCurrentSentence || range);
    setPhase('playing');
    if (range) resetTake();
    do {
      for (let i = start; i <= end; i++) {
        if (run !== runIdRef.current) return;
        setIndex(i);
        await speakWithKaraoke(sentences[i], run);
        if (run !== runIdRef.current) return;
        if (repeat) await wait(i === end ? 650 : 350);
      }
    } while (repeat && run === runIdRef.current);

    if (run === runIdRef.current) {
      setPhase('idle');
      window.setTimeout(() => run === runIdRef.current && setKaraokeIdx(-1), 900);
    }
  };

  const playMine = () => {
    if (!recordingUrl) return;
    stopAll();
    const audio = mineAudioRef.current || new Audio();
    mineAudioRef.current = audio;
    audio.src = recordingUrl;
    ensurePreservesPitch(audio, slowTake ? .75 : 1);
    audio.onended = () => setPlayingMine(false);
    audio.onerror = () => setPlayingMine(false);
    setPlayingMine(true);
    void audio.play().catch(() => setPlayingMine(false));
  };

  /** Nút nghe lại duy nhất: phát câu mẫu, rồi phát ngay bản thu của người học để so sánh. */
  const handleComparePlayback = async () => {
    if (!current || !recordingUrl) return;
    stopAll();
    const run = runIdRef.current;
    setPhase('playing');
    await speakWithKaraoke(current, run);
    if (run !== runIdRef.current) return;
    setKaraokeIdx(-1);
    await wait(250);
    if (run === runIdRef.current) {
      playMine();
    }
  };

  /* --------------------------------- listen --------------------------------- */

  const saveAttempt = (sentence: ShadowSentence, score: number | null) => {
    // A recording loop can finish several attempts before its callback is recreated.
    // Persist and award the quest once here, never inside a React state updater.
    const next = recordShadowAttempt(progressRef.current, sentence.id, score);
    progressRef.current = next;
    setProgress(next);
    // recordShadowAttempt đã cộng nhiệm vụ Shadowing; ghi riêng vào completedActivities (không phải từ vựng).
    recordStudyActivity(slides, new Date(), {
      id: `shadowing:${sentence.id}`,
      type: 'shadowing',
    });
  };

  const listenOnce = async (
    sentence: ShadowSentence,
    run: number,
    automatic = false
  ): Promise<ThreeMetricShadowScore | null> => {
    setMicIssue(null);
    setElapsedRecSec(0);
    setLiveInterimText('');
    let mic: MicSession | null = null;
    try {
      mic = await MicSession.open(levelStore.emit, () => {
        if (run !== runIdRef.current) return;
        setMicIssue('ended');
        stopRecognitionRef.current?.();
      });
    } catch (err) {
      if (run !== runIdRef.current) return null;
      const issue = classifyMicError(err);
      if (issue !== 'unsupported' || !recognitionSupported) {
        setMicIssue(issue);
        return null;
      }
    }
    if (run !== runIdRef.current) {
      mic?.release();
      return null;
    }
    micRef.current = mic;

    const recStartMs = performance.now();
    clearRecTimer();
    recTimerRef.current = window.setInterval(() => {
      const sec = Math.min(
        MAX_RECORDING_SECONDS,
        Math.floor((performance.now() - recStartMs) / 1000)
      );
      setElapsedRecSec(sec);
    }, 250);

    const finishRecording = async () => {
      clearRecTimer();
      const blob = mic ? await mic.stop() : null;
      if (micRef.current === mic) micRef.current = null;
      if (run === runIdRef.current && blob && blob.size > 0) setRecordingUrl(URL.createObjectURL(blob));
    };

    if (!recognitionSupported) {
      // Recording without recognition still needs an effective Stop button.
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, MAX_RECORDING_SECONDS * 1000);
        stopRecognitionRef.current = () => {
          window.clearTimeout(timer);
          resolve();
        };
      });
      if (run !== runIdRef.current) return null;
      stopRecognitionRef.current = null;
      await finishRecording();
      if (run === runIdRef.current) setSelfMode(true);
      return null;
    }

    const timeoutMs = MAX_RECORDING_SECONDS * 1000;
    const outcome = await new Promise<{ alternatives: string[] } | { reason: SpeechFailureReason }>(
      (resolve) => {
        let settled = false;
        let timer: number | undefined;
        const done = (v: { alternatives: string[] } | { reason: SpeechFailureReason }) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(v);
        };
        const stop = startChineseSpeechRecognition(
          ({ transcript, alternatives = [] }) =>
            done({ alternatives: [transcript, ...alternatives].filter(Boolean) }),
          (reason) => done({ reason: reason || 'no-result' }),
          {
            continuousUntilStop: !automatic,
            maxDurationSeconds: MAX_RECORDING_SECONDS,
            onInterim: (live) => {
              if (!settled && run === runIdRef.current) setLiveInterimText(live);
            },
          }
        );
        if (settled) return;
        stopRecognitionRef.current = () => {
          stop();
          window.setTimeout(() => done({ reason: 'aborted' }), 450);
        };
        timer = window.setTimeout(() => {
          stop();
          window.setTimeout(() => done({ reason: 'timeout' }), 450);
        }, timeoutMs);
      }
    );
    if (run !== runIdRef.current) return null;
    stopRecognitionRef.current = null;
    const spokenDurationMs = Math.max(500, performance.now() - recStartMs);
    await finishRecording();
    if (run !== runIdRef.current) return null;

    if ('reason' in outcome) {
      if (outcome.reason === 'not-allowed' || outcome.reason === 'audio-capture') {
        setMicIssue(outcome.reason === 'not-allowed' ? 'not-allowed' : 'not-found');
      } else if (outcome.reason !== 'aborted') {
        setNotice(describeSpeechFailure(outcome.reason));
      }
      return null;
    }

    const expectedDurationMs = estimateChineseSpeechMs(sentence.hanzi, rate);
    const metrics = evaluateShadowingTake3Metrics({
      targetHanzi: sentence.hanzi,
      targetPinyin: sentence.pinyin,
      alternatives: outcome.alternatives,
      spokenDurationMs,
      expectedDurationMs,
    });
    playGentleChime(
      metrics.totalScore >= 85 ? 783.99 : metrics.totalScore >= 60 ? 659.25 : 440,
      0.2
    );
    return metrics;
  };

  const shadowOnce = async () => {
    if (!current) return;
    if (phase === 'listening') {
      if (stopRecognitionRef.current) stopRecognitionRef.current();
      else stopAll();
      return;
    }
    stopAll();
    const run = runIdRef.current;
    resetTake();
    setSelfMode(false);
    setInlineLookupWord(null);

    setPhase('listening');
    const metrics = await listenOnce(current, run);
    if (run !== runIdRef.current) return;
    setPhase('idle');

    if (metrics) {
      setThreeMetrics(metrics);
      setResult(metrics.baseSentenceScore);
      saveAttempt(current, metrics.totalScore);
      const firstWeak = metrics.baseSentenceScore.syllables.findIndex((s) => s.status !== 'good');
      setSelectedSyl(firstWeak >= 0 ? firstWeak : null);

      // Tự qua câu sau khi đạt ≥ 80% và người học bật tùy chọn này.
      const isMockTest = Boolean((window as any).__HANU_MOCK_SPEECH_TRANSCRIPT);
      if (
        autoAdvanceOn80 &&
        !isMockTest &&
        metrics.totalScore >= 80 &&
        safeIndex < sentences.length - 1
      ) {
        setNotice(`Đạt ${metrics.totalScore}% (≥ 80%)! Tự động chuyển sang câu tiếp theo sau 1.8 giây…`);
        window.setTimeout(() => {
          if (run === runIdRef.current) {
            goTo(safeIndex + 1);
          }
        }, 1800);
      }
    }
  };

  /** Hands-free shadowing: model → repeat → next, supporting Role-play A/B and A-B Repeat */
  const startAuto = async () => {
    if (!sentences.length) return;
    stopAll();
    const run = runIdRef.current;
    setAutoMode(true);
    resetTake();
    revealPractice();

    const startIdx = abLoopEnabled ? Math.max(0, Math.min(abStartIdx, sentences.length - 1)) : safeIndex;
    const endIdx = abLoopEnabled
      ? Math.max(startIdx, Math.min(abEndIdx, sentences.length - 1))
      : sentences.length - 1;

    for (let i = startIdx; i <= endIdx; i++) {
      if (run !== runIdRef.current) return;
      const sentence = sentences[i];
      setIndex(i);
      resetTake();

      // Role-Play A/B Mode: If learner only shadows Role B and current line is Role A, machine reads Role A
      const shouldMachineOnly =
        rolePlayTargetRole === 'B' && (sentence as any).speaker === 'A';

      setPhase('playing');
      await speakWithKaraoke(sentence, run);
      if (run !== runIdRef.current) return;

      if (shouldMachineOnly) {
        setPhase('pause');
        await wait(500);
        continue;
      }

      if (recognitionSupported && !selfMode) {
        setPhase('listening');
        const metrics = await listenOnce(sentence, run, true);
        if (run !== runIdRef.current) return;
        if (!metrics) {
          setPhase('idle');
          setAutoMode(false);
          return;
        }
        setThreeMetrics(metrics);
        setResult(metrics.baseSentenceScore);
        saveAttempt(sentence, metrics.totalScore);
        setPhase('pause');
        await wait(1500);
      } else {
        setPhase('pause');
        await wait(
          estimateChineseSpeechMs(sentence.hanzi, rate) * LEVEL_PRESETS[level].pauseFactor
        );
        if (run !== runIdRef.current) return;
        saveAttempt(sentence, null);
      }
      if (run !== runIdRef.current) return;
      setKaraokeIdx(-1);
    }
    if (run !== runIdRef.current) return;
    setPhase('idle');
    setAutoMode(false);
    setNotice(`Đã hoàn thành lượt luyện liên tục. Bạn có thể bấm nghe so sánh hoặc chọn câu tiếp theo.`);
  };

  /** Self-assessed listen & repeat: model ×3 with gaps to repeat, then rate yourself. */
  const startSelfPractice = async () => {
    if (!current) return;
    stopAll();
    const run = runIdRef.current;
    setSelfMode(true);
    setMicIssue(null);
    resetTake();
    revealPractice();
    for (let k = 0; k < 3; k++) {
      setPhase('playing');
      await speakWithKaraoke(current, run);
      if (run !== runIdRef.current) return;
      setPhase('self');
      await wait(estimateChineseSpeechMs(current.hanzi, rate) * 1.2 + 600);
      if (run !== runIdRef.current) return;
      setKaraokeIdx(-1);
    }
    setPhase('idle');
  };

  const rateSelf = (label: string) => {
    if (!current) return;
    setSelfRated(label);
    saveAttempt(current, null);
  };

  /** 1-Tap Inline Lookup Handler */
  const handleCharacterOrWordClick = (
    charIdx: number,
    charText: string,
    wordObj?: TokenizedShadowWord
  ) => {
    stopAll();

    if (wordObj) {
      setInlineLookupWord(wordObj);
    } else {
      const fallbackWord = tokenizedSentence.words.find(
        (w) => !w.isPunctuation && w.hanzi.includes(charText)
      );
      if (fallbackWord) setInlineLookupWord(fallbackWord);
    }
  };

  /* ------------------------------ derived values ----------------------------- */

  const practicedCount = sentences.filter((s) => progress[s.id]?.attempts).length;
  const scoredBest = sentences.map((s) => progress[s.id]?.best || 0).filter((b) => b > 0);
  const averageBest = scoredBest.length
    ? Math.round(scoredBest.reduce((a, b) => a + b, 0) / scoredBest.length)
    : null;

  const busy = phase !== 'idle';
  const canStopModel = autoMode || phase === 'playing' || phase === 'self' || phase === 'pause';
  const statusText =
    phase === 'playing' ? 'Đang phát giọng mẫu…' :
    phase === 'listening' && autoMode ? 'Đến lượt bạn. Máy sẽ chấm khi bạn đọc xong.' :
    phase === 'listening' ? `Đọc xong, bấm Dừng thu (tối đa ${MAX_RECORDING_SECONDS} giây).` :
    phase === 'self' ? 'Đến lượt bạn đọc lại câu vừa nghe.' :
    phase === 'pause' ? 'Chuẩn bị câu tiếp theo…' :
    recordingUrl ? 'Nghe lại để so sánh với giọng mẫu.' :
    recognitionSupported ? 'Nghe mẫu, rồi đọc theo để xem điểm.' :
    'Bạn có thể thu và nghe lại. Trình duyệt này chưa hỗ trợ chấm điểm.';

  const syllableByHanziIndex = (k: number) => (result && k >= 0 ? result.syllables[k] : undefined);
  const selected = selectedSyl !== null && result ? result.syllables[selectedSyl] : null;
  const selectedToken = tokens.find(t => t.hanziIndex === selectedSyl);
  const targets = useMemo(() => current && result ? toneTargets(current.hanzi, current.pinyin) : [], [current, result]);
  const target = selectedSyl !== null ? targets[selectedSyl] : undefined;
  const weakIndices = useMemo(() => result?.syllables.flatMap((s, i) => s.status === 'good' ? [] : [i]) ?? [], [result]);
  const weakPosition = selectedSyl === null ? -1 : weakIndices.indexOf(selectedSyl);
  const nextWeak = weakIndices[weakPosition + 1] ?? weakIndices[0];
  const selectedAudio = selected && current && selectedToken
    ? tonePlaybackText(current.hanzi, selectedToken.char, selectedToken.spokenPinyin)
    : selected?.char;
  // The contextual target replaces the generic citation-tone tip.
  const selectedTips = selected?.pinyin && selected.reason !== 'tone'
    ? getPronunciationTips(selected).filter(tip => !tip.title.startsWith('Thanh '))
    : [];
  const permission = micIssue ? micPermissionSteps() : null;

  // ---- Add your own passage --------------------------------------------------
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [passageTitle, setPassageTitle] = useState('');
  const [passageText, setPassageText] = useState('');
  const passageSentences = useMemo(() => splitIntoShadowSentences(passageText), [passageText]);
  const levelCustom = customPassages.filter((p) => p.level === level);

  const addPassage = () => {
    if (passageSentences.length === 0) return;
    const newPassage: CustomShadowPassage = {
      id: Date.now().toString(36),
      title: passageTitle.trim() || `Đoạn văn ${customPassages.length + 1}`,
      level,
      sentences: passageSentences,
      createdAt: new Date().toISOString(),
    };
    const next = [newPassage, ...customPassages];
    setCustomPassages(next);
    saveCustomPassages(next);
    setPassageTitle('');
    setPassageText('');
    setIsAddOpen(false);
    resetPlaylist();
  };

  const removePassage = (id: string) => {
    resetPlaylist();
    const next = customPassages.filter((p) => p.id !== id);
    setCustomPassages(next);
    saveCustomPassages(next);
  };

  const toggleChip = (pressed: boolean) =>
    `inline-flex items-center min-h-9 px-3 rounded-lg text-sm font-medium cursor-pointer ${
      pressed ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:text-ink hover:bg-surface-2'
    }`;

  const selectMode = (value: StudioTabMode) => {
    resetPlaylist();
    setMode(value);
    setIsSetupOpen(true);
    if (value === 'passage' && !passageId) {
      setPassageId(passagesForTier(tier)[0]?.id || null);
    }
    if (value === 'video') {
      const firstVideo = todaiiArticles.find((a) => a.format === 'video');
      if (firstVideo) setSelectedArticleId(firstVideo.id);
    }
  };

  const buildCurrentShadowContext = (): ShadowingReturnMeta => ({
    mode,
    itemId:
      mode === 'passage'
        ? passageId || undefined
        : mode === 'todaii'
        ? activeTodaiiArticle?.id
        : undefined,
    sentenceIndex: safeIndex,
  });

  // Mở từ ô tìm kiếm hoặc nút Quay lại bài học: chọn đúng tab & khôi phục đúng vị trí câu.
  useEffect(() => {
    const restoreIndex =
      typeof initialSentenceIndex === 'number' && initialSentenceIndex >= 0
        ? initialSentenceIndex
        : null;
    if (searchParams.has('city')) return;
    if (initialPassage) {
      selectMode('passage');
    } else if (initialMode && initialMode in MODE_SHORT_LABELS) {
      selectMode(initialMode as StudioTabMode);
    } else if (initialTodaiiArticle) {
      selectMode('todaii');
    }
    if (restoreIndex !== null) {
      setIndex(restoreIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isBlindMasked = hideText && !result;


  useEffect(() => setSearchText(''), [level, mode, passageId, selectedArticleId]);
  const matched = useMemo(() => {
    const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
    const query = normalize(searchText.trim());
    return sentences.map((s, i) => ({ s, i })).filter(({ s }) =>
      !query || normalize([s.hanzi, s.pinyin, s.meaning].join(' ')).includes(query)
    );
  }, [sentences, searchText]);

  return (
    <div className="study-shell shadow-studio" data-testid="shadowing-studio">
      <header className="shadow-header" data-testid="shadowing-studio-header">
        <h1><Mic size={23}/> <span className="lg:hidden">Shadowing</span><span className="hidden lg:inline">Luyện đọc theo</span></h1>
        <div role="tablist" aria-label="Kiểu bài luyện" className="study-segments">
          {(
            [
              ['level', 'Câu HSK', Mic],
              ['todaii', 'Hội thoại', Newspaper],
              ['video', 'Video', Video],
              ['passage', 'Văn thơ', BookOpenCheck],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              data-testid={`shadowing-mode-${value}`}
              onClick={() => selectMode(value)}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="shadowing-toggle-ai-studio-btn"
          aria-expanded={showAiGenerator}
          onClick={() => setShowAiGenerator((v) => !v)}
          className="study-btn"
        >
          <Sparkles size={16} aria-hidden="true" /> Soạn bài
        </button>
      </header>

      {mode === 'todaii' && <React.Suspense fallback={null}><MissionLauncher stop={stopAll} /></React.Suspense>}

      {/* BinBin AI Shadowing Generator Panel */}
      {showAiGenerator && (
        <BinBinAiShadowingGenerator
          defaultHskLevel={level}
          slides={slides}
          onGeneratedArticle={(newArticle) => {
            setTodaiiArticles((prev) => [newArticle, ...prev]);
            setSelectedArticleId(newArticle.id);
            setSelectedTopic('all');
            setMode('todaii');
            resetPlaylist();
            setShowAiGenerator(false);
          }}
        />
      )}

      {/* Full YouTube & Shorts Hub (OpenQuiz + Todaii + YTXTube) when mode === 'video' */}
      {mode === 'video' && (
        <LazyErrorBoundary compact fallbackLabel="Cần kết nối mạng để tải video lần đầu.">
          <React.Suspense fallback={<p role="status">Đang mở thư viện video…</p>}>
            <YouTubeOpenQuizHub
              slides={slides}
              defaultHskLevel={level}
              pinyinFilter={pinyinFilter}
              onChangePinyinFilter={setPinyinFilter}
              underlineMode={underlineMode}
              scriptMode={scriptMode}
              fontSizePx={fontSizePx}
              showSandhiNotes={showSandhiNotes}
              showMeaning={showMeaning}
              onToggleMeaning={() => setShowMeaning((v) => !v)}
              onAddSlides={onAddSlides}
              onPracticeWriting={
                onPracticeWriting
                  ? (hanzi, ctx) =>
                      onPracticeWriting(hanzi, {
                        mode: 'video',
                        itemId: ctx?.itemId,
                        timestamp: ctx?.timestamp,
                        sentenceIndex: ctx?.sentenceIndex,
                      })
                  : undefined
              }
              onLookupWordInDictionary={
                onLookupWord
                  ? (word, ctx) =>
                      onLookupWord(word, {
                        mode: 'video',
                        itemId: ctx?.itemId,
                        timestamp: ctx?.timestamp,
                        sentenceIndex: ctx?.sentenceIndex,
                      })
                  : undefined
              }
              initialVideoUrlOrId={initialVideoId || null}
              initialTimestampSec={initialVideoTimestamp ?? null}
              initialCueIndex={initialSentenceIndex ?? null}
              initialHubTab="explore"
            />
          </React.Suspense>
        </LazyErrorBoundary>
      )}

      {mode !== 'video' && (
        <>
          {mode !== 'level' && (
          <button
            type="button"
            data-testid="shadowing-setup-toggle"
            aria-expanded={isSetupOpen}
            aria-controls="shadowing-setup-panel"
            onClick={() => setIsSetupOpen((v) => !v)}
            className="lg:hidden flex w-full min-h-11 items-center justify-between gap-2 rounded-2xl liquid-glass-bar px-4 text-sm font-medium text-ink cursor-pointer"
          >
            <span className="min-w-0 truncate">
              Thiết lập bài luyện · {modeShortLabel(mode)}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${isSetupOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          )}
          <div
            id="shadowing-setup-panel"
            data-testid="shadowing-setup-panel"
            className={`space-y-4 lg:block ${mode === 'level' || isSetupOpen ? 'block' : 'hidden'}`}
          >
            <div className="shadow-setup">
              {mode === 'level' && (
                <div role="radiogroup" aria-label="Cấp độ HSK" className="shadow-levels">
                  <span>HSK</span>
            {HSK_LEVELS.map((lv) => {
              const active = lv === level;
              return (
                <button
                  key={lv}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`shadowing-level-${lv}`}
                  onClick={() => changeLevel(lv)}
                  aria-label={`HSK ${lv} · ${countByLevel[lv] || 0} câu`}
                >
                  <span>HSK </span>{lv}
                </button>
              );
            })}
          </div>
              )}
              <div className="flex flex-wrap items-center gap-3 sm:justify-end">
              {mode === 'level' && (
          <p className="text-sm text-ink-muted tabular-nums">
            Đã luyện <strong className="text-ink">{practicedCount}</strong>/{sentences.length} câu
            {averageBest !== null && (
              <>
                {' '}
                · trung bình <strong className="text-ink">{averageBest}</strong>
              </>
            )}
          </p>
              )}
            <button
              type="button"
              data-testid="shadowing-display-settings-btn"
              aria-expanded={showDisplaySettings}
              onClick={() => setShowDisplaySettings((v) => !v)}
              className="study-btn"
            >
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              Hiển thị
              <ChevronDown
                className={`h-4 w-4 text-ink-subtle transition-transform ${showDisplaySettings ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

              </div>
            </div>

            {showDisplaySettings && (
            <AdaptiveShadowingToolbar
              pinyinFilter={pinyinFilter}
              onChangePinyinFilter={setPinyinFilter}
              underlineMode={underlineMode}
              onChangeUnderlineMode={setUnderlineMode}
              scriptMode={scriptMode}
              onChangeScriptMode={setScriptMode}
              fontSizePx={fontSizePx}
              onChangeFontSizePx={setFontSizePx}
              showSandhiNotes={showSandhiNotes}
              onToggleSandhiNotes={() => setShowSandhiNotes((v) => !v)}
              showMeaning={showMeaning}
              onToggleMeaning={() => setShowMeaning((v) => !v)}
            />
            )}

            {/* Feature 5A: Todaii Graded News & Dialogues Picker */}
            {mode === 'todaii' && (
          <div className="space-y-3" data-testid="shadowing-todaii-hub">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="Bộ lọc chủ đề" className="flex flex-wrap gap-1.5">
                {(Object.keys(SHADOWING_TOPIC_LABELS) as ShadowingTopicCategory[]).map((topicKey) => {
                  const active = selectedTopic === topicKey;
                  return (
                    <button
                      key={topicKey}
                      type="button"
                      data-testid={`shadowing-topic-${topicKey}`}
                      aria-pressed={active}
                      onClick={() => {
                        resetPlaylist();
                        setSelectedTopic(topicKey);
                      }}
                      className={`min-h-8 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'liquid-glass-bar text-ink-muted hover:text-ink'
                      }`}
                    >
                      {SHADOWING_TOPIC_LABELS[topicKey]}
                    </button>
                  );
                })}
              </div>

              {activeTodaiiArticle?.format === 'dialogue' && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-surface/80 border border-border p-1 text-xs">
                  <Users className="h-3.5 w-3.5 text-primary ml-1.5" aria-hidden="true" />
                  <span className="text-ink-muted">Phân vai:</span>
                  <button
                    type="button"
                    data-testid="shadowing-roleplay-all"
                    aria-pressed={rolePlayTargetRole === 'ALL'}
                    onClick={() => setRolePlayTargetRole('ALL')}
                    className={`rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                      rolePlayTargetRole === 'ALL' ? 'bg-primary text-on-primary' : 'text-ink-muted'
                    }`}
                  >
                    Đọc cả A & B
                  </button>
                  <button
                    type="button"
                    data-testid="shadowing-roleplay-b"
                    aria-pressed={rolePlayTargetRole === 'B'}
                    onClick={() => setRolePlayTargetRole('B')}
                    className={`rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                      rolePlayTargetRole === 'B' ? 'bg-primary text-on-primary' : 'text-ink-muted'
                    }`}
                  >
                    Máy vai A · Tôi vai B
                  </button>
                </div>
              )}
            </div>

            <ul className="flex gap-2.5 overflow-x-auto pb-1.5">
              {filteredTodaiiArticles.map((art) => {
                const active = activeTodaiiArticle?.id === art.id;
                const cov = computePassageHskCoverage(art.lines, level, slides);
                return (
                  <li key={art.id} className="w-72 shrink-0">
                    <button
                      type="button"
                      data-testid={`shadowing-article-${art.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        resetPlaylist();
                        setSelectedArticleId(art.id);
                      }}
                      className={`w-full h-full rounded-2xl border p-3 text-left transition-opacity cursor-pointer ${
                        active
                          ? 'border-primary bg-primary-soft/45 shadow-sm'
                          : 'border-border bg-surface/75 hover:bg-surface-2'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${getHskBadgeClass(
                            art.hskLevel
                          )}`}
                        >
                          HSK {art.hskLevel} · {SHADOWING_TOPIC_LABELS[art.topic]}
                        </span>
                        <span className="text-[11px] font-semibold text-primary">
                          {cov.coveragePercent}% ≤ HSK {level}
                        </span>
                      </div>
                      <div lang="zh-CN" className="mt-1.5 font-hanzi text-sm font-bold text-ink truncate">
                        {scriptMode === 'traditional' ? toTraditionalHanzi(art.title) : art.title}
                      </div>
                      <div className="text-xs font-medium text-ink-muted truncate">{art.titleVi}</div>
                      <p className="mt-0.5 text-[11px] text-ink-subtle line-clamp-1">{art.summaryVi}</p>
                    </button>
                  </li>
                );
              })}
            </ul>

            {activeTodaiiArticle && (
              <div
                data-testid="shadowing-todaii-summary"
                className="rounded-2xl liquid-glass-bar p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-ink">{activeTodaiiArticle.titleVi}</strong>:{' '}
                  <span className="text-ink-muted">{activeTodaiiArticle.grammarNote}</span>
                </div>
                {activeArticleCoverage && (
                  <span className="glass-pill px-2.5 py-1 font-semibold text-primary">
                    Độ phủ từ vựng cấp HSK {level} của bạn: {activeArticleCoverage.coveragePercent}%
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Classical Reading & Tang Poetry Picker */}
        {mode === 'passage' && (
          <div className="space-y-3" data-testid="shadowing-passage-picker">
            <div role="radiogroup" aria-label="Tầng nội dung" className="flex flex-wrap gap-1.5">
              {(Object.keys(TIER_LABELS) as ReadingTier[]).map((value) => {
                const active = tier === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`shadowing-tier-${value}`}
                    onClick={() => {
                      resetPlaylist();
                      setTier(value);
                      setPassageId(passagesForTier(value)[0]?.id || null);
                    }}
                    className={`min-h-10 rounded-xl px-3 text-sm cursor-pointer ${
                      active
                        ? 'bg-primary text-on-primary font-semibold'
                        : 'liquid-glass-bar text-ink hover:text-primary font-medium'
                    }`}
                  >
                    {TIER_LABELS[value].label}
                  </button>
                );
              })}
              <span className="self-center text-xs text-ink-subtle">{TIER_LABELS[tier].hint}</span>
            </div>

            <ul className="flex gap-2 overflow-x-auto pb-1">
              {tierPassages.map((item) => {
                const active = item.id === passageId;
                return (
                  <li key={item.id} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={active}
                      data-testid={`shadowing-passage-${item.id}`}
                      onClick={() => {
                        resetPlaylist();
                        setPassageId(item.id);
                      }}
                      className={`w-44 rounded-2xl border p-3 text-left cursor-pointer ${
                        active ? 'border-primary bg-primary-soft/40' : 'border-border bg-surface hover:bg-surface-2'
                      }`}
                    >
                      <span className="block text-[11px] font-medium text-ink-subtle">
                        {GENRE_LABELS[item.genre]} · {item.lines.length} câu
                      </span>
                      <span lang="zh-CN" className="mt-0.5 block font-hanzi text-base font-semibold text-ink">
                        {scriptMode === 'traditional' ? toTraditionalHanzi(item.title) : item.title}
                      </span>
                      <span className="block text-xs text-ink-muted">{item.titleVi}</span>
                      {item.author && <span className="mt-0.5 block text-[11px] text-ink-subtle">{item.author}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>

            {passage && (
              <div className="rounded-2xl liquid-glass-bar p-4" data-testid="shadowing-passage-note">
                <h2 className="text-sm font-semibold text-ink">
                  <span lang="zh-CN" className="font-hanzi">
                    {passage.title}
                  </span>{' '}
                  — {passage.titleVi}
                  {passage.author && <span className="font-normal text-ink-muted"> · {passage.author}</span>}
                </h2>
                <p className="mt-1 text-sm text-ink-muted">{passage.note}</p>
              </div>
            )}
          </div>
        )}

          </div>



      <div className="shadow-workspace">
        <section ref={practiceRef} aria-label="Câu đang luyện" data-testid="shadowing-focus-studio"
          className="study-panel shadow-practice">
          {current ? (
            <>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Câu trước"
                    onClick={() => goTo(safeIndex - 1)}
                    className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full hover:bg-surface-2 text-ink cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <span className="tabular-nums min-w-[4.5rem] text-center text-sm font-medium text-ink">
                    Câu {safeIndex + 1}/{sentences.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Câu tiếp theo"
                    onClick={() => goTo(safeIndex + 1)}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-2 text-ink cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {current.speaker && (
                    <span className="rounded-lg bg-primary text-on-primary px-2 py-0.5 font-semibold">
                      Vai {current.speaker}
                    </span>
                  )}
                  {mode === 'level' && sources.length > 1 ? (
                    <select
                      aria-label="Chuyển đến nhóm câu"
                      data-testid="shadowing-jump-source"
                      className="min-h-10 max-w-full min-w-0 rounded-xl bg-surface-2 px-1 font-medium text-ink cursor-pointer"
                      value={current.source}
                      onChange={event => jumpToSource(event.target.value)}
                    >
                      {sources.map(source => (
                        <option key={source} value={source}>{SOURCE_LABELS[source]}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="glass-pill px-2 py-0.5 font-medium text-ink-muted">
                      {SOURCE_LABELS[current.source]}
                    </span>
                  )}
                  <span lang={current.source === 'everyday' ? 'vi' : 'zh-CN'} className="truncate max-w-[12rem] hidden sm:block">
                    {current.sourceLabel}
                  </span>
                </span>
              </div>
              <progress className="study-progress" aria-label="Vị trí trong bài" value={safeIndex+1} max={sentences.length}/>
              <div data-testid="shadowing-focus-area" className="shadow-content">
              {/* Karaoke sentence with Adaptive Pinyin, HSK Underline, Tone Sandhi & 1-Tap Lookup */}
              <div className="text-center flex flex-col justify-center gap-3">
                  <div>
                    <p
                      lang={scriptMode === 'traditional' ? 'zh-Hant' : 'zh-CN'}
                      data-testid="shadowing-hanzi"
                      className={`shadow-sentence text-center text-balance transition-opacity ${
                        isBlindMasked ? 'blur-md select-none opacity-60' : ''
                      }`}
                      aria-label={isBlindMasked ? 'Câu đang ẩn' : current.hanzi} aria-hidden={isBlindMasked} inert={isBlindMasked}
                    >
                      {tokens.map((t, i) => {
                        const displayChar =
                          scriptMode === 'traditional' ? t.traditionalChar : t.char;
                        if (t.hanziIndex < 0) {
                          // Closing punctuation stays with its character on narrow screens.
                          if (tokens[i - 1]?.hanziIndex >= 0 && CLOSING_PUNCTUATION.test(t.char)) return null;
                          return (
                            <span
                              key={i}
                              className="font-hanzi text-2xl sm:text-3xl text-ink-subtle leading-none"
                              aria-hidden="true"
                            >
                              {displayChar}
                            </span>
                          );
                        }
                        const syl = syllableByHanziIndex(t.hanziIndex);
                        const sung = karaokeIdx >= 0 && t.hanziIndex < karaokeIdx;
                        const now = karaokeIdx === t.hanziIndex;
                        const cls = syl
                          ? `karaoke-${syl.status}`
                          : now
                          ? 'karaoke-now'
                          : sung
                          ? 'karaoke-sung'
                          : '';
                        const showTokenPinyin =
                          shouldDisplayTokenPinyin(t.hskLevel, pinyinFilter) && hasAlignedPinyin;
                        const underlineCls = getHskUnderlineClass(
                          t.hskLevel,
                          underlineMode,
                          level
                        );
                        const isStressed = Boolean(
                          tokenizedSentence.prosody?.stressedHanziIndices.includes(t.hanziIndex)
                        );
                        const next = tokens[i + 1];
                        const punctuation = next?.hanziIndex === -1 && CLOSING_PUNCTUATION.test(next.char) ? next.char : '';
                        // Only show prosody slashes where there is no written pause.
                        const pauseMarker =
                          showSandhiNotes && current.source !== 'everyday' && !punctuation &&
                          tokenizedSentence.prosody?.pauseAfterHanziIndices[t.hanziIndex];

                        const content = (
                          <>
                            {showTokenPinyin && (
                              <span
                                className="karaoke-pinyin block font-medium leading-tight"
                                style={{ fontSize: `${Math.max(11, fontSizePx - 4)}px` }}
                              >
                                {showSandhiNotes && t.spokenPinyin !== t.pinyin
                                  ? t.spokenPinyin
                                  : t.pinyin}
                              </span>
                            )}
                            <span
                              className={`block font-hanzi leading-none ${underlineCls} ${
                                isStressed ? 'font-bold' : ''
                              }`}
                              style={{ fontSize: `${fontSizePx + 14}px` }}
                            >
                              {displayChar}
                            </span>
                          </>
                        );

                        return (
                          <span key={i} className="inline-flex items-end">
                            {syl ? (
                              <button
                                type="button"
                                data-testid={`shadowing-syl-${t.hanziIndex}`}
                                data-status={syl.status}
                                aria-pressed={selectedSyl === t.hanziIndex}
                                onClick={() => {
                                  setSelectedSyl(t.hanziIndex);
                                  if (syl.status === 'good') {
                                    handleCharacterOrWordClick(t.hanziIndex, t.char, t.wordObj);
                                    return;
                                  }
                                  stopAll();
                                  void speakChineseAsync(tonePlaybackText(current.hanzi, t.char, t.spokenPinyin), getSlowSpeechRate(rate));
                                }}
                                className={`karaoke-token rounded-lg px-1 py-0.5 cursor-pointer ${cls}`}
                              >
                                {content}
                                <span className="sr-only">
                                  {' · '}{syl.score} điểm, {recognitionLabels[syl.reason]}
                                  {syl.status === 'good' ? '' : ' — chạm để nghe phát âm chuẩn'}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`shadowing-char-${t.hanziIndex}`}
                                onClick={() =>
                                  handleCharacterOrWordClick(t.hanziIndex, t.char, t.wordObj)
                                }
                                title={`Bấm để tra nhanh: ${t.wordObj?.hanzi || t.char} (${t.wordObj?.meaningVi || ''})`}
                                className={`karaoke-token rounded-lg px-1 py-0.5 cursor-pointer hover:bg-primary-soft/60 ${cls}`}
                              >
                                {content}
                                <span className="sr-only"> · Tra từ {t.wordObj?.hanzi || t.char}</span>
                              </button>
                            )}
                            {punctuation && <span className="shadow-punctuation font-hanzi" aria-hidden="true">{punctuation}</span>}
                            {pauseMarker && (
                              <span
                                aria-hidden="true"
                                className="self-center px-0.5 font-mono text-xs font-bold text-primary/70 select-none"
                              >
                                {pauseMarker}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </p>

                  </div>

                  {!isBlindMasked && showMeaning && current.meaning && (
                    <p className="text-ink-muted text-balance" style={{ fontSize: `${Math.max(13, fontSizePx - 2)}px` }}>
                      {current.meaning}
                    </p>
                  )}
                  <div className="shadow-text-tools">
                      <button
                        type="button"
                        data-testid="shadowing-hide-text-btn"
                        aria-pressed={hideText}
                        onClick={() => setHideText((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-1 text-xs font-semibold text-primary cursor-pointer hover:opacity-90"
                      >
                        {hideText ? (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {hideText ? 'Hiện chữ' : 'Ẩn chữ'}
                      </button>

                      {!isBlindMasked && showSandhiNotes &&
                        tokenizedSentence.prosody &&
                        tokenizedSentence.prosody.sandhiRules.length > 0 && (
                          <details className="shadow-sandhi">
                            <summary>Biến điệu · {tokenizedSentence.prosody.sandhiRules.length}</summary>
                            <div data-testid="shadowing-sandhi-pills">
                              {tokenizedSentence.prosody.sandhiRules.map((rule, idx) => (
                                <p key={idx}>
                                  <strong lang="zh-Hans">{rule.phrase}</strong> · {rule.originalPinyin} → {rule.spokenPinyin}
                                  <span>{rule.explanationVi}</span>
                                </p>
                              ))}
                            </div>
                          </details>
                        )}
                  </div>

              </div>

              {/* Feature 6: 1-Tap Inline Word Lookup Popover */}
              {inlineLookupWord && (
                <InlineWordLookupPopover
                  word={inlineLookupWord}
                  sentenceContext={current.hanzi}
                  slides={slides}
                  onAddSlides={onAddSlides}
                  onClose={() => setInlineLookupWord(null)}
                  onPracticeWriting={
                    onPracticeWriting
                      ? (hanzi) => onPracticeWriting(hanzi, buildCurrentShadowContext())
                      : undefined
                  }
                  onOpenFullDictionary={
                    onLookupWord
                      ? (word) => onLookupWord(word, buildCurrentShadowContext())
                      : undefined
                  }
                />
              )}


              <div data-testid="shadowing-control-deck" className="shadow-deck">
                <button type="button" className="study-btn" data-testid="shadowing-play-btn"
                  onClick={canStopModel ? stopAll : () => void playModel()} disabled={!autoMode && phase === 'listening'}
                  aria-pressed={canStopModel}>
                  {canStopModel ? <Square size={20}/> : <Volume2 size={21}/>}
                  {canStopModel ? (autoMode ? 'Dừng luyện' : 'Dừng phát') : 'Nghe mẫu'}
                </button>
                <button type="button" className="study-btn primary" data-testid="shadowing-record-btn"
                  onClick={shadowOnce} disabled={autoMode}
                  aria-pressed={phase === 'listening'}>
                  {phase === 'listening' && !autoMode ? <Square size={19}/> : <Mic size={21}/>}
                  {phase === 'listening' ? (autoMode ? 'Đang thu' : 'Dừng thu') : 'Đọc theo'}
                </button>
                <button type="button" className="study-btn" data-testid="shadowing-playback-btn"
                  onClick={playingMine ? stopAll : handleComparePlayback}
                  disabled={!recordingUrl || autoMode || phase === 'listening'} aria-pressed={playingMine}>
                  <Headphones size={21}/>{playingMine ? 'Dừng' : 'So sánh'}
                </button>
              </div>
              <div className="shadow-voice" inert={busy || playingMine}>
                <LessonVoicePicker word={current.hanzi} onPreview={() => void playModel(true)} />
                <label><span>Tốc độ</span>
                  <select value={rate} onChange={e => setRate(Number(e.target.value))} aria-label="Tốc độ đọc mẫu">
                    {!SHADOWING_SPEED_OPTIONS.some(sp => sp.value === rate) && <option value={rate}>{rate}×</option>}
                    {SHADOWING_SPEED_OPTIONS.map(sp => <option value={sp.value} key={sp.value}>{sp.label}</option>)}
                  </select>
                </label>
              </div>
              {recordingUrl && <div className="guided-sound">
                <button type="button" className="study-btn" disabled={busy || autoMode} onClick={playingMine ? stopAll : playMine}>
                  {playingMine ? 'Dừng phát' : 'Chỉ nghe bản thu'}
                </button>
                <label><input type="checkbox" checked={slowTake} disabled={playingMine}
                  onChange={e => setSlowTake(e.target.checked)}/> Bản thu 0,75×</label>
              </div>}
              {phase === 'listening' && (
              <WaveformPitchCanvas
                subscribeLevel={levelStore.subscribe}
                isListening={phase === 'listening'}
                elapsedSeconds={elapsedRecSec}
                maxSeconds={MAX_RECORDING_SECONDS}
              />
              )}

              {phase === 'listening' && liveInterimText && (
                <p className="text-xs text-center text-primary font-medium ">
                  Đang nhận diện trực tiếp: <span lang="zh-CN">{liveInterimText}</span>
                </p>
              )}

              {/* Status, 3-Metric Result & Guidance */}
              <div
                className="min-h-7 flex flex-col items-center justify-center gap-2 text-center"
                aria-live="polite"
              >
                {threeMetrics ? (
                  <ThreeMetricScorePanel
                    metrics={threeMetrics}
                    sandhiRules={tokenizedSentence.prosody?.sandhiRules || []}
                  />
                ) : (
                  <p className={`text-sm ${busy ? 'text-primary font-medium' : 'text-ink-muted'}`}>
                    {statusText}
                  </p>
                )}
                {notice && (
                  <p role="alert" className="text-sm text-primary font-medium max-w-md">
                    {notice}
                  </p>
                )}
                {offerSamples && (
                  <button type="button" className="study-btn" onClick={() => jumpToSource('everyday')}>
                    <Volume2 size={18} aria-hidden="true"/> Câu giao tiếp có sẵn giọng mẫu
                  </button>
                )}
              </div>

              {/* Mouth-shape articulation feedback card when clicking a yellow/red character */}
              {selected && selected.status !== 'good' && (
                <div
                  className="rounded-2xl liquid-glass-bar p-4 text-left space-y-3 animate-rise-in"
                  data-testid="shadowing-tip-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`mizige-tile h-12 w-12 font-hanzi text-2xl karaoke-${selected.status}`}
                      >
                        {selected.char}
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-ink">
                          {target?.citation || selected.pinyin} ·{' '}
                          <span className={scoreTone(selected.score)}>{selected.score} điểm</span>
                        </div>
                        <div className="text-xs text-ink-muted">
                          {recognitionLabels[selected.reason]}
                          {selected.heard && selected.heard !== selected.char && (
                            <>
                              {' '}
                              — máy nghe ra{' '}
                              <span lang="zh-CN" className="text-ink">
                                {selected.heard}
                              </span>
                              {selected.heardPinyin && ` (${selected.heardPinyin})`}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Đóng mẹo"
                      onClick={() => setSelectedSyl(null)}
                      className="grid h-9 w-9 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div aria-live="polite" aria-atomic="true" className="text-sm text-ink space-y-1">
                    {weakIndices.length > 1 && <p className="text-xs text-ink-muted">
                      Âm cần ôn {weakPosition + 1}/{weakIndices.length} · <span lang="zh-CN">{selected.char}</span>
                    </p>}
                    {target && <div data-testid="shadowing-tone-target" className="rounded-xl bg-primary-soft p-3">
                      <p className="font-semibold text-primary-text">
                        Trong câu · <span lang="zh-Latn">{target.reading}</span> · {target.label}
                      </p>
                      <p>{target.cue}</p>
                      {target.citation !== target.reading && <p className="mt-1">
                        Khi luyện riêng, đọc <strong lang="zh-Latn">{target.citation}</strong>.
                      </p>}
                    </div>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {target && <button type="button" className="study-btn" disabled={busy || playingMine || autoMode}
                      onClick={() => {
                        stopAll();
                        setToneOpen(true);
                        requestAnimationFrame(() => {
                          tonePanel.current?.querySelector('summary')?.focus({ preventScroll: true });
                          tonePanel.current?.scrollIntoView({ block: 'center' });
                        });
                      }}>{target.listenOnly
                        ? 'Luyện nghe ' + selected.char : 'Đo riêng ' + target.citation}</button>}
                    {weakIndices.length > 1 && <button type="button" data-testid="shadowing-next-weak"
                      className="study-btn" disabled={busy || playingMine || autoMode}
                      onClick={() => {
                        stopAll();
                        setToneOpen(false);
                        setSelectedSyl(nextWeak);
                      }}>Âm tiếp theo · {result?.syllables[nextWeak].char}</button>}
                  </div>
                  {selectedTips.map((tip) => (
                    <div key={tip.title} className="flex gap-3">
                      <GlassIcon icon={Lightbulb} tone="gold" size="sm" />
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-ink">{tip.title}</div>
                        <p className="text-sm text-ink">
                          <span className="text-ink-muted">Khẩu hình: </span>
                          {tip.mouth}
                        </p>
                        <p className="text-sm text-ink-muted">{tip.tip}</p>
                        {tip.example && (
                          <p lang="zh-CN" className="text-sm text-primary">
                            {tip.example}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopAll();
                        void speakChineseAsync(selectedAudio || selected.char, getSlowSpeechRate(rate));
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
                      {selectedAudio === selected.char ? 'Nghe riêng chữ ' + selected.char : 'Nghe ' + selected.char + ' trong câu'}
                    </button>
                    {onLookupWord && (
                      <button
                        type="button"
                        data-testid="shadowing-lookup-btn"
                        onClick={() => onLookupWord(selected.char, buildCurrentShadowContext())}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                      >
                        <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                        Tra chữ {selected.char}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {micIssue && permission && (
                <div
                  role="alert"
                  className="rounded-2xl border border-accent/40 bg-accent-soft/50 p-4 text-left space-y-2.5"
                  data-testid="shadowing-mic-issue"
                >
                  <div className="font-semibold text-sm text-ink">{MIC_ISSUE_TEXT[micIssue]}</div>
                  {micIssue === 'not-allowed' && (
                    <ol className="list-decimal list-inside text-xs text-ink-muted space-y-1">
                      {permission.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={shadowOnce}
                      className="h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Thử lại micro
                    </button>
                    <button
                      type="button"
                      onClick={startSelfPractice}
                      className="h-9 rounded-xl border border-border px-3.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                    >
                      Chuyển sang nghe & tự đánh giá
                    </button>
                  </div>
                </div>
              )}

              {(selfMode || !recognitionSupported) && (
                <div
                  className="rounded-2xl bg-surface-2 p-4 space-y-3"
                  data-testid="shadowing-self-rate"
                >
                  <div className="text-xs font-medium text-ink-muted">
                    Tự chấm lượt đọc vừa rồi của bạn:
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Chưa kịp', 'Tạm ổn', 'Trôi chảy'] as const).map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={selfRated === label}
                        onClick={() => rateSelf(label)}
                        className={`h-11 rounded-xl text-sm font-semibold cursor-pointer ${
                          selfRated === label
                            ? 'bg-primary text-on-primary'
                            : i === 0
                            ? 'bg-accent-soft text-accent'
                            : i === 1
                            ? 'bg-highlight/15 text-gold'
                            : 'bg-success-soft text-success'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {selfRated && (
                    <p className="text-xs text-ink-muted">
                      Đã lưu lượt luyện. Nghe mẫu và giọng của bạn để so sánh, rồi luyện câu tiếp theo.
                    </p>
                  )}
                </div>
              )}

              </div>


              {!busy && !playingMine && !autoMode && <details ref={tonePanel} className="shadow-options" open={toneOpen}
                onToggle={e => {
                  if (!e.currentTarget.open) cancelChineseSpeech();
                  setToneOpen(e.currentTarget.open);
                }}>
                <summary>Đo thanh điệu từng chữ</summary>
                {toneOpen && <React.Suspense fallback={<p>Đang mở…</p>}>
                  <ToneCoach key={current.id + '-' + selectedSyl} start={selectedSyl ?? 0} hanzi={current.hanzi} pinyin={current.pinyin}/>
                </React.Suspense>}
              </details>}
              <details className="shadow-options" data-testid="shadowing-advanced-options">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-ink">
                  <SlidersHorizontal className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
                  {abLoopEnabled ? `Lặp câu ${abStartIdx + 1}–${abEndIdx + 1}` : loopCurrentSentence ? 'Đang bật lặp câu' : 'Lặp câu và luyện tự động'}
                  <ChevronDown className="ml-auto" size={16}/>
                </summary>
                <div className="space-y-3 pb-3">
              <div className="flex flex-col gap-3 pt-4 border-t border-border">
                {/* Loop Sentence, A-B Repeat & Auto-Advance Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="shadowing-loop-sentence-btn"
                      aria-pressed={loopCurrentSentence}
                      onClick={() => {
                        stopAll();
                        setAbLoopEnabled(false);
                        setLoopCurrentSentence((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-8 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                        loopCurrentSentence
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-2 text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                      Lặp câu hiện tại
                    </button>

                    <button
                      type="button"
                      data-testid="shadowing-ab-loop-btn"
                      aria-pressed={abLoopEnabled}
                      disabled={sentences.length < 2}
                      onClick={() => {
                        stopAll();
                        setLoopCurrentSentence(false);
                        setAbLoopEnabled((v) => !v);
                        if (!abLoopEnabled) {
                          setAbStartIdx(safeIndex);
                          setAbEndIdx(Math.min(sentences.length - 1, safeIndex + 1));
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-8 rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                        abLoopEnabled
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-2 text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                      Lặp đoạn A–B
                    </button>

                    {abLoopEnabled && sentences.length > 1 && (
                      <div
                        data-testid="shadowing-ab-range-controls"
                        className="shadow-range"
                      >
                        <span>Từ</span>
                        <select
                          aria-label="Câu bắt đầu A"
                          value={abStartIdx}
                          onChange={(e) => {
                            stopAll();
                            const v = Number(e.target.value);
                            setAbStartIdx(v);
                            if (abEndIdx < v) setAbEndIdx(v);
                          }}
                          className="rounded bg-surface-2 px-1.5 py-0.5 text-ink font-semibold"
                        >
                          {sentences.map((_, idx) => (
                            <option key={idx} value={idx}>
                              #{idx + 1}
                            </option>
                          ))}
                        </select>
                        <span>đến</span>
                        <select
                          aria-label="Câu kết thúc B"
                          value={abEndIdx}
                          onChange={(e) => {
                            stopAll();
                            setAbEndIdx(Math.max(abStartIdx, Number(e.target.value)));
                          }}
                          className="rounded bg-surface-2 px-1.5 py-0.5 text-ink font-semibold"
                        >
                          {sentences.map((_, idx) => (
                            <option key={idx} value={idx} disabled={idx < abStartIdx}>
                              #{idx + 1}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAdvanceOn80}
                      onChange={(e) => setAutoAdvanceOn80(e.target.checked)}
                      className="rounded accent-primary"
                    />
                    <span>Tự qua câu khi đạt ≥ 80%</span>
                  </label>
                </div>

              </div>

              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <button
                  type="button"
                  data-testid="shadowing-auto-btn"
                  onClick={autoMode ? stopAll : startAuto}
                  className={`w-full inline-flex items-center justify-center gap-2 min-h-12 rounded-2xl text-sm font-semibold cursor-pointer ${
                    autoMode
                      ? 'bg-inverse text-white hover:opacity-90'
                      : 'liquid-glass-bar text-ink hover:text-primary'
                  }`}
                >
                  {autoMode ? (
                    <>
                      <Square className="w-4 h-4" aria-hidden="true" />
                      Dừng luyện liên tục
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden="true" />
                      {abLoopEnabled
                        ? `Luyện câu ${abStartIdx + 1}–${abEndIdx + 1}`
                        : 'Luyện liên tục từ câu này'}
                      <span className="hidden sm:inline font-normal text-ink-muted">
                        · {recognitionSupported && !selfMode ? 'nghe → đọc → chấm' : 'nghe → nhại'}
                      </span>
                    </>
                  )}
                </button>
                {!micIssue && (
                  <button
                    type="button"
                    data-testid="shadowing-self-mode-btn"
                    onClick={startSelfPractice}
                    disabled={autoMode}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-medium text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer disabled:opacity-50"
                  >
                    <Ear className="h-4 w-4" aria-hidden="true" />
                    Luyện nghe & tự đánh giá
                  </button>
                )}
              </div>
                </div>
              </details>
            </>
          ) : (
            <p className="text-sm text-ink-muted text-center py-10">
              {passage
                ? 'Bài đọc này chưa có câu nào.'
                : `Chưa có câu nào ở HSK ${level}. Thêm đoạn văn của bạn ở bên cạnh để bắt đầu.`}
            </p>
          )}
        </section>

        {/* Interactive Sentence Transcript List & Custom Passages */}
        <aside className="space-y-4 min-w-0">
          <div className="study-panel shadow-list">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">
                {activeTodaiiArticle ? (
                  <span lang="zh-CN" className="font-hanzi">
                    {scriptMode === 'traditional'
                      ? toTraditionalHanzi(activeTodaiiArticle.title)
                      : activeTodaiiArticle.title}
                  </span>
                ) : passage ? (
                  <span lang="zh-CN" className="font-hanzi">
                    {passage.title}
                  </span>
                ) : (
                  `Câu HSK ${level}`
                )}
              </h2>
              <span className="text-xs text-ink-subtle">
                {activeTodaiiArticle
                  ? `Phụ đề tương tác · ${activeTodaiiArticle.lines.length} câu`
                  : passage
                  ? `${passage.lines.length} câu`
                  : `${sentences.length} câu`}
              </span>
            </div>
            <input className="shadow-search" type="search" placeholder="Tìm chữ Hán, pinyin, nghĩa…" value={searchText}
              aria-label="Tìm câu luyện" onChange={event => setSearchText(event.target.value)} />
            {!matched.length && <p className="p-4 text-sm text-ink-muted" role="status">Không có câu phù hợp.</p>}
            <ol
              ref={listRef}
              data-testid="shadowing-interactive-transcript"
              className="max-h-[25rem] overflow-y-auto p-2 space-y-1"
            >
              {matched.map(({ s, i }) => {
                const best = progress[s.id]?.best || 0;
                const tried = Boolean(progress[s.id]?.attempts);
                const active = i === safeIndex;
                const inAbRange =
                  abLoopEnabled && i >= abStartIdx && i <= abEndIdx;
                const lineSpeaker = 'speaker' in s && typeof s.speaker === 'string' ? s.speaker : undefined;
                const lineStartSec = 'startTimeSec' in s && typeof s.startTimeSec === 'number'
                  ? Math.max(0, Math.floor(s.startTimeSec)) : undefined;
                const displayHanzi =
                  scriptMode === 'traditional' ? toTraditionalHanzi(s.hanzi) : s.hanzi;

                return (
                  <li key={s.id} data-row={i}>
                    <button
                      type="button"
                      data-testid={`shadowing-transcript-row-${i}`}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => goTo(i)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left cursor-pointer ${
                        active
                          ? 'bg-primary-soft border border-primary/30'
                          : inAbRange
                          ? 'bg-amber-500/10 border border-amber-500/25'
                          : 'hover:bg-surface-2'
                      }`}
                    >
                      <span className="min-w-7 text-xs text-ink-muted tabular-nums shrink-0">
                        {lineStartSec !== undefined
                          ? `${Math.floor(lineStartSec / 60)}:${String(lineStartSec % 60).padStart(2, '0')}`
                          : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          lang={scriptMode === 'traditional' ? 'zh-Hant' : 'zh-CN'}
                          className={`block truncate font-['Noto_Sans_SC'] ${
                            active ? 'text-success font-semibold' : 'text-ink'
                          }`}
                        >
                          {lineSpeaker && (
                            <span className="inline-block rounded bg-primary/15 text-primary px-1.5 py-0.2 text-[10px] font-bold mr-1.5">
                              {lineSpeaker}
                            </span>
                          )}
                          {displayHanzi}
                        </span>
                        <span className="block text-xs text-ink-muted">
                          {s.meaning || `${SOURCE_LABELS[s.source]} · ${s.sourceLabel}`}
                        </span>
                      </span>
                      {tried && (
                        <span
                          className={`shrink-0 text-xs font-semibold tabular-nums ${
                            best ? scoreTone(best) : 'text-ink-subtle'
                          }`}
                          aria-label={best ? `Điểm cao nhất ${best}` : 'Đã luyện'}
                        >
                          {best || <Check className="w-4 h-4" aria-hidden="true" />}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div
            className={`rounded-2xl bg-surface border border-border px-4 py-2 space-y-3 ${
              mode !== 'level' ? 'hidden' : ''
            }`}
          >
            <button
              type="button"
              aria-expanded={isAddOpen}
              onClick={() => setIsAddOpen((v) => !v)}
              className="w-full min-h-11 flex items-center justify-between gap-2 text-sm font-semibold text-ink cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
                Thêm đoạn văn của bạn
              </span>
              <span className="text-xs font-normal text-ink-subtle">vào HSK {level}</span>
            </button>
            {isAddOpen && (
              <div className="space-y-2.5 animate-rise-in">
                <input
                  type="text"
                  value={passageTitle}
                  onChange={(e) => setPassageTitle(e.target.value)}
                  placeholder="Tên (VD: Bài khóa 5)"
                  aria-label="Tên đoạn văn"
                  className="w-full min-h-10 px-3 rounded-xl bg-surface-2 border border-border text-sm text-ink placeholder:text-ink-subtle"
                />
                <textarea
                  rows={4}
                  value={passageText}
                  onChange={(e) => setPassageText(e.target.value)}
                  placeholder="Dán đoạn tiếng Trung, mỗi câu kết thúc bằng 。！？"
                  aria-label="Nội dung tiếng Trung"
                  className="w-full p-3 rounded-xl bg-surface-2 border border-border text-sm text-ink placeholder:text-ink-subtle font-['Noto_Sans_SC',_inherit]"
                />
                <button
                  type="button"
                  disabled={passageSentences.length === 0}
                  onClick={addPassage}
                  className="w-full min-h-10 mb-2 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {passageSentences.length > 0
                    ? `Thêm ${passageSentences.length} câu`
                    : 'Thêm câu'}
                </button>
              </div>
            )}
            {levelCustom.length > 0 && (
              <ul className="space-y-1 pt-1">
                {levelCustom.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-ink">
                      {p.title}{' '}
                      <span className="text-ink-subtle text-xs">· {p.sentences.length} câu</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Xóa ${p.title}`}
                      onClick={() => removePassage(p.id)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-muted hover:text-accent hover:bg-surface-2 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
        </>
      )}
    </div>
  );
};
