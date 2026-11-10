import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Ear,
  Headphones,
  Lightbulb,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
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
import { recordDailyWordReview } from '../utils/hskStudyHelpers';
import { alignPinyinToChars } from '../utils/lessonInsights';
import {
  classifyMicError,
  MIC_ISSUE_TEXT,
  MicIssue,
  micPermissionSteps,
  MicSession,
  releaseAllMicSessions,
  SPECTRUM_BARS,
} from '../utils/micCapture';
import {
  getPronunciationTips,
  REASON_LABELS,
  rememberReadings,
  scoreBestAlternative,
  SentenceScore,
} from '../utils/pronunciationScoring';
import {
  cancelChineseSpeech,
  ChineseVoiceOption,
  describeSpeechFailure,
  estimateChineseSpeechMs,
  getPreferredChineseVoiceName,
  isSpeechRecognitionSupported,
  listChineseVoices,
  playGentleChime,
  setPreferredChineseVoice,
  speakChineseAsync,
  startChineseSpeechRecognition,
  subscribeVoicesChanged,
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
  suggestStartingLevel,
} from '../utils/shadowing';
import { GlassIcon } from './ui/GlassIcon';

const SPEEDS = [
  { value: 0.6, label: '0.6×', hint: 'Chậm rõ âm' },
  { value: 0.7, label: '0.7×', hint: 'Chậm, đọc thơ' },
  { value: 0.85, label: '0.85×', hint: 'Vừa phải' },
  { value: 1, label: '1.0×', hint: 'Tự nhiên' },
];

type Phase = 'idle' | 'playing' | 'listening' | 'pause' | 'self';

const HANZI_RE = /[㐀-鿿]/;
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function nearestSpeed(rate: number): number {
  return SPEEDS.reduce((best, s) => (Math.abs(s.value - rate) < Math.abs(best - rate) ? s.value : best), 1);
}

function scoreTone(score: number): string {
  if (score >= 85) return 'text-success';
  if (score >= 60) return 'text-warning';
  return 'text-accent';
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
type LevelStore = ReturnType<typeof createLevelStore>;

function MicButton({
  store,
  phase,
  disabled,
  onClick,
}: {
  store: LevelStore;
  phase: Phase;
  disabled: boolean;
  onClick: () => void;
}) {
  const [level, setLevel] = useState(0);
  const [bars, setBars] = useState<number[]>(() => new Array(SPECTRUM_BARS).fill(0));
  const listening = phase === 'listening';
  useEffect(() => {
    if (!listening) {
      setLevel(0);
      setBars(new Array(SPECTRUM_BARS).fill(0));
      return;
    }
    return store.subscribe((l, b) => {
      setLevel(l);
      setBars(b);
    });
  }, [store, listening]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative grid h-[132px] w-[132px] place-items-center">
        {listening && (
          <>
            <span className="mic-ring" style={{ transform: `scale(${1 + level * 0.55})`, opacity: 0.18 + level * 0.5 }} aria-hidden="true" />
            <span className="mic-ring mic-ring-pulse" aria-hidden="true" />
          </>
        )}
        <button
          type="button"
          data-testid="shadowing-record-btn"
          aria-pressed={listening}
          aria-label={listening ? 'Dừng thu âm' : 'Đọc theo và chấm điểm'}
          onClick={onClick}
          disabled={disabled}
          className={`mic-orb relative z-10 grid h-[92px] w-[92px] place-items-center rounded-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
            listening ? 'mic-orb-live' : ''
          }`}
        >
          {listening ? <Square className="h-7 w-7" aria-hidden="true" /> : <Mic className="h-8 w-8" aria-hidden="true" />}
        </button>
      </div>
      <div className="flex h-7 items-end gap-[3px]" aria-hidden="true" data-testid="shadowing-spectrum">
        {bars.map((b, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-primary transition-[height] duration-75"
            style={{ height: `${Math.max(3, Math.round((listening ? b : 0) * 28))}px`, opacity: listening ? 0.45 + b * 0.55 : 0.25 }}
          />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Studio                                                                      */
/* -------------------------------------------------------------------------- */

export const ShadowingStudio: React.FC<{
  slides: VocabSlide[];
  /** Bấm vào một chữ để tra nghĩa trong trang Tra từ. */
  onLookupWord?: (word: string) => void;
}> = ({ slides, onLookupWord }) => {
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

  const [level, setLevel] = useState<HskLevel>(() => loadShadowLevel() || suggestStartingLevel(slides));
  const preset = LEVEL_PRESETS[level];
  const [rate, setRate] = useState(() => nearestSpeed(preset.rate));
  const [showPinyin, setShowPinyin] = useState(preset.showPinyin);
  const [showMeaning, setShowMeaning] = useState(true);
  const [showHanzi, setShowHanzi] = useState(true);

  const [mode, setMode] = useState<'level' | 'passage'>('level');
  const [tier, setTier] = useState<ReadingTier>(() => tierForLevel(loadShadowLevel() || 1));
  const [passageId, setPassageId] = useState<string | null>(null);
  const passage = useMemo(
    () => (mode === 'passage' ? READING_PASSAGES.find((item) => item.id === passageId) || null : null),
    [mode, passageId]
  );
  const tierPassages = useMemo(() => passagesForTier(tier), [tier]);

  /**
   * Câu để luyện: khi đang mở một bài đọc thì lấy từng câu của bài, còn lại là
   * câu lẻ theo cấp HSK như trước.
   */
  const sentences = useMemo(() => {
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
  }, [passage, library, level]);
  const [index, setIndex] = useState(0);
  const safeIndex = sentences.length ? Math.min(index, sentences.length - 1) : 0;
  const current: ShadowSentence | undefined = sentences[safeIndex];

  const [phase, setPhase] = useState<Phase>('idle');
  const [autoMode, setAutoMode] = useState(false);
  const [result, setResult] = useState<SentenceScore | null>(null);
  const [selectedSyl, setSelectedSyl] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [micIssue, setMicIssue] = useState<MicIssue | null>(null);
  const [selfMode, setSelfMode] = useState(false);
  const [selfRated, setSelfRated] = useState<string | null>(null);
  const [karaokeIdx, setKaraokeIdx] = useState(-1);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [playingMine, setPlayingMine] = useState(false);
  const [progress, setProgress] = useState(() => loadShadowProgress());
  const [voices, setVoices] = useState<ChineseVoiceOption[]>(() => listChineseVoices());
  const [voiceName, setVoiceName] = useState<string | null>(() => getPreferredChineseVoiceName());
  const recognitionSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  const runIdRef = useRef(0);
  const stopRecognitionRef = useRef<(() => void) | null>(null);
  const micRef = useRef<MicSession | null>(null);
  const karaokeTimerRef = useRef<number | null>(null);
  const mineAudioRef = useRef<HTMLAudioElement | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const levelStore = useMemo(() => createLevelStore(), []);

  // Characters of the current sentence with their pinyin (karaoke tokens).
  const tokens = useMemo(() => {
    if (!current) return [] as { char: string; pinyin: string; hanziIndex: number }[];
    const chars = Array.from(current.hanzi);
    const hanziCount = chars.filter((c) => HANZI_RE.test(c)).length;
    const syls = alignPinyinToChars(current.pinyin, hanziCount);
    let k = -1;
    return chars.map((c) => {
      if (!HANZI_RE.test(c)) return { char: c, pinyin: '', hanziIndex: -1 };
      k += 1;
      return { char: c, pinyin: syls ? syls[k].toLowerCase() : '', hanziIndex: k };
    });
  }, [current]);
  const hasAlignedPinyin = tokens.some((t) => t.pinyin);

  useEffect(() => {
    if (current) rememberReadings(current.hanzi, current.pinyin);
  }, [current]);

  useEffect(() => {
    const sync = () => setVoices(listChineseVoices());
    sync();
    return subscribeVoicesChanged(sync);
  }, []);

  const clearKaraoke = () => {
    if (karaokeTimerRef.current) window.clearInterval(karaokeTimerRef.current);
    karaokeTimerRef.current = null;
  };

  const releaseMic = useCallback(() => {
    stopRecognitionRef.current?.();
    stopRecognitionRef.current = null;
    micRef.current?.release();
    micRef.current = null;
    releaseAllMicSessions();
  }, []);

  const stopAll = useCallback(() => {
    runIdRef.current += 1;
    cancelChineseSpeech();
    clearKaraoke();
    setKaraokeIdx(-1);
    releaseMic();
    mineAudioRef.current?.pause();
    setPlayingMine(false);
    setPhase('idle');
    setAutoMode(false);
  }, [releaseMic]);

  // Leaving the page or hiding the tab releases the microphone immediately.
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

  // Keep the active row visible in the sentence list (list only, never the page).
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-row="${safeIndex}"]`);
    if (!list || !row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + row.offsetHeight - list.clientHeight;
    }
  }, [safeIndex, level]);

  const resetTake = () => {
    setResult(null);
    setSelectedSyl(null);
    setNotice(null);
    setSelfRated(null);
    setRecordingUrl(null);
  };

  const changeLevel = (next: HskLevel) => {
    stopAll();
    setLevel(next);
    saveShadowLevel(next);
    setIndex(0);
    resetTake();
    setRate(nearestSpeed(LEVEL_PRESETS[next].rate));
    setShowPinyin(LEVEL_PRESETS[next].showPinyin);
  };

  const goTo = (nextIndex: number) => {
    stopAll();
    if (!sentences.length) return;
    setIndex((nextIndex + sentences.length) % sentences.length);
    resetTake();
  };

  const chooseVoice = (name: string | null) => {
    setVoiceName(name);
    setPreferredChineseVoice(name);
  };

  /* ------------------------------- model voice ------------------------------ */

  const speakWithKaraoke = async (sentence: ShadowSentence, run: number) => {
    const total = Array.from(sentence.hanzi).filter((c) => HANZI_RE.test(c)).length;
    const perChar = Math.max(120, (estimateChineseSpeechMs(sentence.hanzi, rate) - 350) / Math.max(1, total));
    let boundaryIdx = -1;
    let startedAt = 0;
    setKaraokeIdx(-1);
    const startTimer = () => {
      startedAt = performance.now();
      clearKaraoke();
      karaokeTimerRef.current = window.setInterval(() => {
        if (run !== runIdRef.current) return clearKaraoke();
        const byTime = Math.min(total - 1, Math.floor((performance.now() - startedAt) / perChar));
        setKaraokeIdx(Math.max(byTime, boundaryIdx));
      }, 60);
    };
    await speakChineseAsync(sentence.hanzi, rate, {
      onStart: startTimer,
      onBoundary: (charIndex) => {
        boundaryIdx = Array.from(sentence.hanzi.slice(0, charIndex)).filter((c) => HANZI_RE.test(c)).length;
      },
    });
    clearKaraoke();
    if (!startedAt) {
      // No onstart (muted / unsupported): still show the sentence as read.
    }
    if (run === runIdRef.current) setKaraokeIdx(total);
  };

  const playModel = async () => {
    if (!current) return;
    stopAll();
    const run = runIdRef.current;
    setNotice(null);
    setPhase('playing');
    await speakWithKaraoke(current, run);
    if (run === runIdRef.current) {
      setPhase('idle');
      window.setTimeout(() => run === runIdRef.current && setKaraokeIdx(-1), 900);
    }
  };

  const playMine = () => {
    if (!recordingUrl) return;
    cancelChineseSpeech();
    const audio = mineAudioRef.current || new Audio();
    mineAudioRef.current = audio;
    audio.src = recordingUrl;
    audio.onended = () => setPlayingMine(false);
    audio.onerror = () => setPlayingMine(false);
    setPlayingMine(true);
    void audio.play().catch(() => setPlayingMine(false));
  };

  /* --------------------------------- listen --------------------------------- */

  const saveAttempt = (sentence: ShadowSentence, score: number | null) => {
    setProgress((prev) => recordShadowAttempt(prev, sentence.id, score));
    recordDailyWordReview(`shadow-${sentence.id}`, slides);
  };

  /**
   * One take: open the mic (level meter + recording), run speech recognition,
   * score each syllable. Resolves null when nothing could be graded.
   */
  const listenOnce = async (sentence: ShadowSentence, run: number): Promise<SentenceScore | null> => {
    setMicIssue(null);
    let mic: MicSession | null = null;
    try {
      mic = await MicSession.open(levelStore.emit, () => {
        // Track ended mid-take: headset unplugged, permission revoked, device switched.
        setMicIssue('ended');
        stopRecognitionRef.current?.();
      });
      micRef.current = mic;
    } catch (err) {
      const issue = classifyMicError(err);
      if (issue !== 'unsupported') {
        setMicIssue(issue);
        return null;
      }
    }
    if (run !== runIdRef.current) {
      mic?.release();
      return null;
    }

    const finishRecording = async () => {
      const blob = mic ? await mic.stop() : null;
      micRef.current = null;
      if (blob && blob.size > 0) setRecordingUrl(URL.createObjectURL(blob));
    };

    if (!recognitionSupported) {
      // Record only; the learner compares by ear and rates themselves.
      await wait(estimateChineseSpeechMs(sentence.hanzi, 0.8) * 1.6 + 1200);
      await finishRecording();
      if (run === runIdRef.current) setSelfMode(true);
      return null;
    }

    const timeoutMs = Math.min(16000, estimateChineseSpeechMs(sentence.hanzi, 0.8) * 2 + 3500);
    const outcome = await new Promise<{ alternatives: string[] } | { reason: SpeechFailureReason }>((resolve) => {
      let settled = false;
      const done = (v: { alternatives: string[] } | { reason: SpeechFailureReason }) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(v);
      };
      const stop = startChineseSpeechRecognition(
        ({ transcript, alternatives = [] }) => done({ alternatives: [transcript, ...alternatives].filter(Boolean) }),
        (reason) => done({ reason: reason || 'no-result' })
      );
      stopRecognitionRef.current = () => {
        stop();
        window.setTimeout(() => done({ reason: 'aborted' }), 900);
      };
      const timer = window.setTimeout(() => {
        stop();
        window.setTimeout(() => done({ reason: 'timeout' }), 900);
      }, timeoutMs);
    });
    stopRecognitionRef.current = null;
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
    const scored = scoreBestAlternative(sentence.hanzi, sentence.pinyin, outcome.alternatives);
    playGentleChime(scored.score >= 85 ? 783.99 : scored.score >= 60 ? 659.25 : 440, 0.2);
    return scored;
  };

  const shadowOnce = async () => {
    if (!current) return;
    if (phase === 'listening') {
      // Second tap: stop and grade what was heard.
      stopRecognitionRef.current?.();
      return;
    }
    stopAll();
    const run = runIdRef.current;
    resetTake();
    setSelfMode(false);
    setPhase('listening');
    const scored = await listenOnce(current, run);
    if (run !== runIdRef.current) return;
    setPhase('idle');
    if (scored) {
      setResult(scored);
      saveAttempt(current, scored.score);
      const firstWeak = scored.syllables.findIndex((s) => s.status !== 'good');
      setSelectedSyl(firstWeak >= 0 ? firstWeak : null);
    }
  };

  /** Hands-free shadowing: model → repeat → next, until stopped or the list ends. */
  const startAuto = async () => {
    if (!sentences.length) return;
    stopAll();
    const run = runIdRef.current;
    setAutoMode(true);
    resetTake();
    for (let i = safeIndex; i < sentences.length; i++) {
      if (run !== runIdRef.current) return;
      const sentence = sentences[i];
      setIndex(i);
      setResult(null);
      setSelectedSyl(null);
      setPhase('playing');
      await speakWithKaraoke(sentence, run);
      if (run !== runIdRef.current) return;
      if (recognitionSupported && !selfMode) {
        setPhase('listening');
        const scored = await listenOnce(sentence, run);
        if (run !== runIdRef.current) return;
        if (!scored) {
          setPhase('idle');
          setAutoMode(false);
          return;
        }
        setResult(scored);
        saveAttempt(sentence, scored.score);
        setPhase('pause');
        await wait(1600);
      } else {
        setPhase('pause');
        await wait(estimateChineseSpeechMs(sentence.hanzi, rate) * LEVEL_PRESETS[level].pauseFactor);
        saveAttempt(sentence, null);
      }
      setKaraokeIdx(-1);
    }
    if (run !== runIdRef.current) return;
    setPhase('idle');
    setAutoMode(false);
    setNotice(`Đã luyện hết ${sentences.length} câu HSK ${level}. Chọn câu bất kỳ để luyện lại.`);
  };

  /** Self-assessed listen & repeat: model ×3 with gaps to repeat, then rate yourself. */
  const startSelfPractice = async () => {
    if (!current) return;
    stopAll();
    const run = runIdRef.current;
    setSelfMode(true);
    setMicIssue(null);
    resetTake();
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

  /* ------------------------------ derived values ----------------------------- */

  const practicedCount = sentences.filter((s) => progress[s.id]?.attempts).length;
  const scoredBest = sentences.map((s) => progress[s.id]?.best || 0).filter((b) => b > 0);
  const averageBest = scoredBest.length ? Math.round(scoredBest.reduce((a, b) => a + b, 0) / scoredBest.length) : null;

  const busy = phase !== 'idle';
  const statusText =
    phase === 'playing'
      ? 'Đang đọc mẫu… nghe kỹ ngữ điệu'
      : phase === 'listening'
      ? 'Đến lượt bạn: đọc to theo câu mẫu (bấm lần nữa để dừng)'
      : phase === 'self'
      ? 'Nhại lại câu vừa nghe…'
      : phase === 'pause'
      ? 'Chuẩn bị câu tiếp theo…'
      : recognitionSupported
      ? 'Nghe mẫu, rồi bấm micro và đọc theo để được chấm từng âm tiết.'
      : 'Trình duyệt này chưa chấm tự động được; bạn vẫn thu âm, nghe lại và tự đánh giá.';

  const syllableByHanziIndex = (k: number) => (result && k >= 0 ? result.syllables[k] : undefined);
  const selected = selectedSyl !== null && result ? result.syllables[selectedSyl] : null;
  const selectedTips = selected
    ? getPronunciationTips(selected, result?.syllables[(selectedSyl as number) + 1]?.pinyin)
    : [];
  const femaleVoice = voices.find((v) => v.gender === 'female');
  const maleVoice = voices.find((v) => v.gender === 'male');
  const permission = micIssue ? micPermissionSteps() : null;

  // ---- Add your own passage --------------------------------------------------
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [passageTitle, setPassageTitle] = useState('');
  const [passageText, setPassageText] = useState('');
  const passageSentences = useMemo(() => splitIntoShadowSentences(passageText), [passageText]);
  const levelCustom = customPassages.filter((p) => p.level === level);

  const addPassage = () => {
    if (passageSentences.length === 0) return;
    const passage: CustomShadowPassage = {
      id: Date.now().toString(36),
      title: passageTitle.trim() || `Đoạn văn ${customPassages.length + 1}`,
      level,
      sentences: passageSentences,
      createdAt: new Date().toISOString(),
    };
    const next = [passage, ...customPassages];
    setCustomPassages(next);
    saveCustomPassages(next);
    setPassageTitle('');
    setPassageText('');
    setIsAddOpen(false);
    setIndex(0);
    resetTake();
  };

  const removePassage = (id: string) => {
    stopAll();
    const next = customPassages.filter((p) => p.id !== id);
    setCustomPassages(next);
    saveCustomPassages(next);
    setIndex(0);
  };

  const toggleChip = (pressed: boolean) =>
    `inline-flex items-center min-h-9 px-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
      pressed ? 'bg-primary-soft text-primary' : 'text-ink-muted hover:text-ink hover:bg-surface-2'
    }`;

  return (
    <div className="space-y-5" data-testid="shadowing-studio">
      {/* Chọn kiểu luyện: câu lẻ theo cấp, hay bài đọc & văn thơ */}
      <div role="tablist" aria-label="Kiểu bài luyện" className="flex gap-1.5">
        {([
          ['level', 'Câu theo cấp HSK'],
          ['passage', 'Bài đọc & Văn thơ'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            data-testid={`shadowing-mode-${value}`}
            onClick={() => {
              setMode(value);
              setIndex(0);
              setResult(null);
              setSelectedSyl(null);
              if (value === 'passage' && !passageId) {
                setPassageId(passagesForTier(tier)[0]?.id || null);
              }
            }}
            className={`min-h-10 rounded-xl px-3.5 text-sm transition-colors cursor-pointer ${
              mode === value
                ? 'bg-primary text-on-primary font-semibold'
                : 'liquid-glass-bar text-ink hover:text-primary font-medium'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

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
                    setTier(value);
                    setPassageId(passagesForTier(value)[0]?.id || null);
                    setIndex(0);
                    setResult(null);
                    setSelectedSyl(null);
                  }}
                  className={`min-h-10 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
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
                      setPassageId(item.id);
                      setIndex(0);
                      setResult(null);
                      setSelectedSyl(null);
                      setRate(item.genre === 'tho-duong' || item.genre === 'tong-tu' ? 0.7 : nearestSpeed(LEVEL_PRESETS[level].rate));
                    }}
                    className={`w-44 rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                      active ? 'border-primary bg-primary-soft/40' : 'border-border bg-surface hover:bg-surface-2'
                    }`}
                  >
                    <span className="block text-[11px] font-medium text-ink-subtle">
                      {GENRE_LABELS[item.genre]} · {item.lines.length} câu
                    </span>
                    <span lang="zh-CN" className="mt-0.5 block font-hanzi text-base font-semibold text-ink">
                      {item.title}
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
                <span lang="zh-CN" className="font-hanzi">{passage.title}</span> — {passage.titleVi}
                {passage.author && <span className="font-normal text-ink-muted"> · {passage.author}</span>}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">{passage.note}</p>
            </div>
          )}
        </div>
      )}

      {/* Level picker */}
      <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${mode === 'passage' ? 'hidden' : ''}`}>
        <div role="radiogroup" aria-label="Cấp độ HSK" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap">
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
                className={`inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  active ? 'bg-primary text-on-primary font-semibold' : 'liquid-glass-bar text-ink hover:text-primary font-medium'
                }`}
              >
                HSK {lv}
                <span className={`text-xs tabular-nums ${active ? 'opacity-80' : 'text-ink-subtle'}`}>{countByLevel[lv] || 0}</span>
              </button>
            );
          })}
        </div>
        <p className="text-sm text-ink-muted tabular-nums">
          Đã luyện <strong className="text-ink">{practicedCount}</strong>/{sentences.length} câu
          {averageBest !== null && (
            <>
              {' '}· điểm TB <strong className="text-ink">{averageBest}</strong>
            </>
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-5 items-start">
        {/* Practice card */}
        <section aria-label="Câu đang luyện" className="rounded-3xl liquid-glass-card p-5 sm:p-7 space-y-5 min-w-0">
          {current ? (
            <>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                <div className="inline-flex items-center gap-1">
                  <button type="button" aria-label="Câu trước" onClick={() => goTo(safeIndex - 1)} className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full hover:bg-surface-2 text-ink transition-colors cursor-pointer">
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <span className="tabular-nums min-w-[4.5rem] text-center text-sm">
                    Câu {safeIndex + 1}/{sentences.length}
                  </span>
                  <button type="button" aria-label="Câu tiếp theo" onClick={() => goTo(safeIndex + 1)} className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-2 text-ink transition-colors cursor-pointer">
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="glass-pill px-2 py-0.5 font-medium text-ink-muted">{SOURCE_LABELS[current.source]}</span>
                  <span lang="zh-CN" className="truncate max-w-[12rem]">{current.sourceLabel}</span>
                </span>
              </div>

              {/* Karaoke sentence */}
              <div className="text-center space-y-3 py-1 min-h-[9rem] flex flex-col justify-center">
                {showHanzi ? (
                  <p lang="zh-CN" data-testid="shadowing-hanzi" className="flex flex-wrap items-end justify-center gap-x-1 gap-y-3 text-balance" aria-label={current.hanzi}>
                    {tokens.map((t, i) => {
                      if (t.hanziIndex < 0) {
                        return (
                          <span key={i} className="font-hanzi text-3xl sm:text-4xl text-ink-subtle leading-none" aria-hidden="true">
                            {t.char}
                          </span>
                        );
                      }
                      const syl = syllableByHanziIndex(t.hanziIndex);
                      const sung = karaokeIdx >= 0 && t.hanziIndex < karaokeIdx;
                      const now = karaokeIdx === t.hanziIndex;
                      const cls = syl ? `karaoke-${syl.status}` : now ? 'karaoke-now' : sung ? 'karaoke-sung' : '';
                      const clickable = Boolean(syl);
                      const content = (
                        <>
                          {showPinyin && hasAlignedPinyin && (
                            <span className="karaoke-pinyin block text-xs sm:text-sm font-medium leading-tight">{t.pinyin}</span>
                          )}
                          <span className="block font-hanzi text-3xl sm:text-4xl leading-none">{t.char}</span>
                        </>
                      );
                      return clickable ? (
                        <button
                          key={i}
                          type="button"
                          data-testid={`shadowing-syl-${t.hanziIndex}`}
                          data-status={syl?.status}
                          aria-pressed={selectedSyl === t.hanziIndex}
                          aria-label={`${t.char} ${t.pinyin}: ${syl?.score} điểm, ${REASON_LABELS[syl!.reason]}`}
                          onClick={() => setSelectedSyl(t.hanziIndex)}
                          className={`karaoke-token rounded-lg px-1 py-0.5 cursor-pointer ${cls}`}
                        >
                          {content}
                        </button>
                      ) : onLookupWord ? (
                        <button
                          key={i}
                          type="button"
                          data-testid={`shadowing-char-${t.hanziIndex}`}
                          onClick={() => onLookupWord(t.char)}
                          aria-label={`Tra chữ ${t.char} trong từ điển`}
                          title={`Tra ${t.char}`}
                          className={`karaoke-token rounded-lg px-1 py-0.5 cursor-pointer hover:bg-primary-soft/60 ${cls}`}
                        >
                          {content}
                        </button>
                      ) : (
                        <span key={i} className={`karaoke-token px-1 py-0.5 ${cls}`} data-testid={`shadowing-char-${t.hanziIndex}`}>
                          {content}
                        </span>
                      );
                    })}
                  </p>
                ) : (
                  <p className="text-sm text-ink-muted">Chữ Hán đang ẩn — nghe rồi nhại lại bằng tai.</p>
                )}
                {showPinyin && current.pinyin && (!hasAlignedPinyin || !showHanzi) && <p className="text-base sm:text-lg text-primary">{current.pinyin}</p>}
                {showMeaning && current.meaning && <p className="text-sm text-ink-muted">{current.meaning}</p>}
              </div>

              {/* Model · mic · my recording */}
              <div className="flex items-center justify-center gap-4 sm:gap-8">
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="shadowing-play-btn"
                    onClick={playModel}
                    disabled={autoMode}
                    aria-pressed={phase === 'playing' && !autoMode}
                    className={`grid h-14 w-14 place-items-center rounded-full cursor-pointer disabled:opacity-50 ${phase === 'playing' ? 'audio-wave' : ''}`}
                    aria-label="Nghe giọng mẫu"
                  >
                    <GlassIcon icon={Volume2} tone={phase === 'playing' ? 'solid' : 'primary'} size="lg" className="!h-14 !w-14 !rounded-full" />
                  </button>
                  <span className="text-xs font-medium text-ink-muted">Giọng mẫu</span>
                </div>

                <MicButton store={levelStore} phase={phase} disabled={autoMode || selfMode && !recognitionSupported && phase !== 'idle'} onClick={shadowOnce} />

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="shadowing-playback-btn"
                    onClick={playingMine ? () => mineAudioRef.current?.pause() : playMine}
                    disabled={!recordingUrl}
                    aria-pressed={playingMine}
                    className={`grid h-14 w-14 place-items-center rounded-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${playingMine ? 'audio-wave' : ''}`}
                    aria-label="Nghe lại giọng của tôi"
                  >
                    <GlassIcon icon={Headphones} tone={playingMine ? 'solid' : 'gold'} size="lg" className="!h-14 !w-14 !rounded-full" />
                  </button>
                  <span className="text-xs font-medium text-ink-muted">Giọng tôi</span>
                </div>
              </div>

              {/* Status, result, guidance */}
              <div className="min-h-[3.5rem] flex flex-col items-center justify-center gap-2 text-center" aria-live="polite">
                {result ? (
                  <div className="space-y-2 animate-pop-in w-full" data-testid="shadowing-result">
                    <div className="flex items-baseline justify-center gap-2">
                      <span className={`text-4xl font-semibold tabular-nums ${scoreTone(result.score)}`}>{result.score}</span>
                      <span className="text-sm text-ink-muted">/100 · {result.score >= 85 ? 'Chuẩn xác' : result.score >= 60 ? 'Gần đúng' : 'Cần luyện thêm'}</span>
                    </div>
                    <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                      <li className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-success" />Chuẩn ≥ 85</li>
                      <li className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-warning" />Chú ý 60–84</li>
                      <li className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent" />Sai / thiếu &lt; 60</li>
                    </ul>
                    {result.transcript && (
                      <p className="text-sm text-ink-muted">
                        Máy nghe được: <span lang="zh-CN" className="text-ink">{result.transcript}</span>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className={`text-sm ${busy ? 'text-primary font-medium' : 'text-ink-muted'}`}>{statusText}</p>
                )}
                {notice && (
                  <p role="alert" className="text-sm text-accent max-w-md">
                    {notice}
                  </p>
                )}
              </div>

              {selected && selected.status !== 'good' && (
                <div className="rounded-2xl liquid-glass-bar p-4 text-left space-y-3 animate-rise-in" data-testid="shadowing-tip-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className={`mizige-tile h-12 w-12 font-hanzi text-2xl karaoke-${selected.status}`}>{selected.char}</span>
                      <div>
                        <div className="text-sm font-semibold text-ink">
                          {selected.pinyin} · <span className={scoreTone(selected.score)}>{selected.score} điểm</span>
                        </div>
                        <div className="text-xs text-ink-muted">
                          {REASON_LABELS[selected.reason]}
                          {selected.heard && selected.heard !== selected.char && (
                            <>
                              {' '}— máy nghe ra <span lang="zh-CN" className="text-ink">{selected.heard}</span>
                              {selected.heardPinyin && ` (${selected.heardPinyin})`}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <button type="button" aria-label="Đóng mẹo" onClick={() => setSelectedSyl(null)} className="grid h-9 w-9 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 cursor-pointer">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {selectedTips.map((tip) => (
                    <div key={tip.title} className="flex gap-3">
                      <GlassIcon icon={Lightbulb} tone="gold" size="sm" />
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-ink">{tip.title}</div>
                        <p className="text-sm text-ink"><span className="text-ink-muted">Khẩu hình: </span>{tip.mouth}</p>
                        <p className="text-sm text-ink-muted">{tip.tip}</p>
                        {tip.example && <p lang="zh-CN" className="text-sm text-primary">{tip.example}</p>}
                      </div>
                    </div>
                  ))}
                  {onLookupWord && (
                    <button
                      type="button"
                      data-testid="shadowing-lookup-btn"
                      onClick={() => onLookupWord(selected.char)}
                      className="mr-2 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                    >
                      <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                      Tra chữ {selected.char}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      cancelChineseSpeech();
                      void speakChineseAsync(selected.char, Math.min(rate, 0.7));
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <Ear className="h-4 w-4 text-primary" aria-hidden="true" />
                    Nghe chậm chữ “{selected.char}”
                  </button>
                </div>
              )}

              {micIssue && permission && (
                <div role="alert" className="rounded-2xl border border-accent/30 bg-accent-soft/40 p-4 text-left space-y-3" data-testid="shadowing-mic-help">
                  <div className="flex items-start gap-3">
                    <GlassIcon icon={MicOff} tone="accent" size="sm" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-ink">{MIC_ISSUE_TEXT[micIssue]}</p>
                      {(micIssue === 'not-allowed' || micIssue === 'ended') && (
                        <ol className="list-decimal pl-4 text-sm text-ink-muted space-y-0.5">
                          {permission.steps.map((st) => (
                            <li key={st}>{st}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={shadowOnce} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer">
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Thử lại micro
                    </button>
                    <button type="button" data-testid="shadowing-self-mode-btn" onClick={startSelfPractice} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer">
                      <Ear className="h-4 w-4" aria-hidden="true" />
                      Tự đánh giá & luyện nghe lặp lại
                    </button>
                  </div>
                </div>
              )}

              {selfMode && phase === 'idle' && !result && (
                <div className="rounded-2xl liquid-glass-bar p-4 space-y-2 text-center" data-testid="shadowing-self-rate">
                  <p className="text-sm font-medium text-ink">Bạn tự thấy mình nhại giống giọng mẫu đến đâu?</p>
                  <div className="grid grid-cols-3 gap-2">
                    {['Chưa giống', 'Gần giống', 'Rất giống'].map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={selfRated === label}
                        onClick={() => rateSelf(label)}
                        className={`h-11 rounded-xl text-sm font-semibold cursor-pointer ${
                          selfRated === label ? 'bg-primary text-on-primary' : i === 0 ? 'bg-accent-soft text-accent' : i === 1 ? 'bg-highlight/15 text-gold' : 'bg-success-soft text-success'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {selfRated && <p className="text-xs text-ink-muted">Đã lưu lượt luyện. Nghe mẫu và giọng của bạn để so sánh, rồi luyện câu tiếp theo.</p>}
                </div>
              )}

              {/* Options */}
              <div className="flex flex-col gap-3 pt-4 border-t border-border">
                <div className="flex flex-wrap items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
                  <div role="radiogroup" aria-label="Tốc độ đọc mẫu" className="flex flex-wrap items-center gap-1">
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp.value}
                        type="button"
                        role="radio"
                        aria-checked={rate === sp.value}
                        data-testid={`shadowing-speed-${sp.value}`}
                        onClick={() => setRate(sp.value)}
                        className={`${toggleChip(rate === sp.value)} gap-1.5`}
                      >
                        <span className="tabular-nums">{sp.label}</span>
                        <span className="text-xs font-normal opacity-80">{sp.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {voices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Activity className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
                    <span className="text-xs text-ink-subtle">Giọng đọc:</span>
                    {femaleVoice && maleVoice ? (
                      <div role="radiogroup" aria-label="Giọng đọc mẫu" className="flex gap-1">
                        {[
                          { v: femaleVoice, label: 'Nữ' },
                          { v: maleVoice, label: 'Nam' },
                        ].map(({ v, label }) => (
                          <button key={label} type="button" role="radio" aria-checked={voiceName === v.name} onClick={() => chooseVoice(v.name)} className={toggleChip(voiceName === v.name)} title={v.name}>
                            {label}
                          </button>
                        ))}
                        <button type="button" role="radio" aria-checked={!voiceName} onClick={() => chooseVoice(null)} className={toggleChip(!voiceName)}>
                          Tự động
                        </button>
                      </div>
                    ) : (
                      <select
                        aria-label="Giọng đọc mẫu"
                        value={voiceName || ''}
                        onChange={(e) => chooseVoice(e.target.value || null)}
                        className="h-9 max-w-[16rem] rounded-lg border border-border bg-surface px-2 text-sm text-ink"
                      >
                        <option value="">Tự động (giọng phổ thông tốt nhất)</option>
                        {voices.map((v) => (
                          <option key={v.name} value={v.name}>
                            {v.name}
                            {v.gender !== 'unknown' ? ` · ${v.gender === 'female' ? 'Nữ' : 'Nam'}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs text-ink-subtle mr-1">Hiện:</span>
                  <button type="button" aria-pressed={showHanzi} onClick={() => setShowHanzi((v) => !v)} className={toggleChip(showHanzi)}>
                    Chữ Hán
                  </button>
                  <button type="button" aria-pressed={showPinyin} onClick={() => setShowPinyin((v) => !v)} className={toggleChip(showPinyin)}>
                    Pinyin
                  </button>
                  <button type="button" aria-pressed={showMeaning} onClick={() => setShowMeaning((v) => !v)} className={toggleChip(showMeaning)}>
                    Nghĩa
                  </button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <button
                  type="button"
                  data-testid="shadowing-auto-btn"
                  onClick={autoMode ? stopAll : startAuto}
                  className={`w-full inline-flex items-center justify-center gap-2 min-h-12 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
                    autoMode ? 'bg-inverse text-white hover:opacity-90' : 'liquid-glass-bar text-ink hover:text-primary'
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
                      Luyện liên tục từ câu này
                      <span className="hidden sm:inline font-normal text-ink-muted">· {recognitionSupported ? 'nghe → đọc → chấm' : 'nghe → nhại'}</span>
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
            </>
          ) : (
            <p className="text-sm text-ink-muted text-center py-10">
              {passage
                ? 'Bài đọc này chưa có câu nào.'
                : `Chưa có câu nào ở HSK ${level}. Thêm đoạn văn của bạn ở bên cạnh để bắt đầu.`}
            </p>
          )}
        </section>

        {/* Sentence list & own passages */}
        <aside className="space-y-4 min-w-0">
          <div className="rounded-2xl bg-surface border border-border">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">
                {passage ? <span lang="zh-CN" className="font-hanzi">{passage.title}</span> : `Câu HSK ${level}`}
              </h2>
              <span className="text-xs text-ink-subtle">
                {passage ? `${passage.lines.length} câu` : preset.label}
              </span>
            </div>
            <ol ref={listRef} className="max-h-[22rem] lg:max-h-[30rem] overflow-y-auto p-1.5">
              {sentences.map((s, i) => {
                const best = progress[s.id]?.best || 0;
                const tried = Boolean(progress[s.id]?.attempts);
                const active = i === safeIndex;
                return (
                  <li key={s.id} data-row={i}>
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => goTo(i)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active ? 'bg-primary-soft' : 'hover:bg-surface-2'
                      }`}
                    >
                      <span className="w-6 text-xs text-ink-subtle tabular-nums shrink-0">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span lang="zh-CN" className={`block truncate font-['Noto_Sans_SC'] ${active ? 'text-primary font-medium' : 'text-ink'}`}>
                          {s.hanzi}
                        </span>
                        <span className="block truncate text-xs text-ink-subtle">
                          {SOURCE_LABELS[s.source]} · {s.sourceLabel}
                        </span>
                      </span>
                      {tried && (
                        <span
                          className={`shrink-0 text-xs font-semibold tabular-nums ${best ? scoreTone(best) : 'text-ink-subtle'}`}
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

          <div className={`rounded-2xl bg-surface border border-border px-4 py-2 space-y-3 ${passage ? 'hidden' : ''}`}>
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
                  className="w-full min-h-10 mb-2 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {passageSentences.length > 0 ? `Thêm ${passageSentences.length} câu` : 'Thêm câu'}
                </button>
              </div>
            )}
            {levelCustom.length > 0 && (
              <ul className="space-y-1 pt-1">
                {levelCustom.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-ink">
                      {p.title} <span className="text-ink-subtle text-xs">· {p.sentences.length} câu</span>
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
    </div>
  );
};
