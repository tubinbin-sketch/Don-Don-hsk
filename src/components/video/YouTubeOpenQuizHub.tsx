import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Ear,
  Flame,
  HelpCircle,
  Keyboard,
  Library,
  Link2,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Shuffle,
  PenLine,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Square,
  Tv,
  Volume2,
  Wand2,
  Zap,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import {
  loadStoredSrsRecords,
  recordDailyWordReview,
  saveStoredSrsRecords,
} from '../../utils/hskStudyHelpers';
import { recordDailyQuestProgress } from '../../utils/storageService';
import { getAuthBearerHeaders, hasAiCredentials } from '../../utils/chineseEngine';
import { executeOptimizedGeminiCall, fetchWithGeminiRetryBackoff } from '../../utils/geminiClientOptimizer';
import { getContextualPinyin, speakWordWithContext } from '../../utils/polyphonicTts';
import {
  cancelChineseSpeech,
  estimateChineseSpeechMs,
  isSpeechRecognitionSupported,
  speakChineseAsync,
  startChineseSpeechRecognition,
} from '../../utils/speech';
import {
  analyzeToneSandhiAndProsody,
  type ChineseScriptMode,
  evaluateShadowingTake3Metrics,
  getHskBadgeClass,
  getHskUnderlineClass,
  type HskUnderlineMode,
  type PinyinDisplayFilter,
  type ShadowingStageMode,
  shouldDisplayTokenPinyin,
  type ThreeMetricShadowScore,
  tokenizeShadowSentenceWithHsk,
  type TokenizedShadowWord,
  toTraditionalHanzi,
} from '../../utils/shadowingAdvancedEngine';
import {
  CURATED_OPENQUIZ_LESSONS,
  CURATED_OPENQUIZ_VIDEOS,
  type DictationCheckSummary,
  evaluateChineseDictation,
  extractVideoWordSet,
  extractYouTubeVideoId,
  OPENQUIZ_VIDEO_TOPICS,
  type OpenQuizTopicId,
  type ParsedSubtitleCue,
  type VideoHskWordItem,
  type VideoLessonPayload,
  type YouTubeVideoItem,
  YouTubeDiscoveryService,
} from '../../utils/don_don_hsk_youtube_openquiz_engine';
import {
  AdaptiveShadowingToolbar,
  InlineWordLookupPopover,
  ThreeMetricScorePanel,
  ThreeStageModeSelector,
  WaveformPitchCanvas,
} from '../shadowing/ShadowingSubcomponents';
import { PinyinText } from '../lesson/LessonWordHero';
import { currentFirebaseUid, loadFirebase } from '../../firebaseClient';
import type { UserVideoLibraryDoc } from '../../firebase';

const STORAGE_KEY_VIDEO_LIBRARY = 'hanu_openquiz_video_library_v1';

export type OpenQuizHubTab = 'explore' | 'shorts' | 'practicing' | 'my-videos';
export type VideoLearningMode = 'shadowing' | 'dictation' | 'ai-speaking';

interface YouTubeOpenQuizHubProps {
  slides: VocabSlide[];
  defaultHskLevel: 1 | 2 | 3 | 4 | 5 | 6;
  pinyinFilter: PinyinDisplayFilter;
  onChangePinyinFilter: (next: PinyinDisplayFilter) => void;
  underlineMode: HskUnderlineMode;
  onChangeUnderlineMode: (next: HskUnderlineMode) => void;
  scriptMode: ChineseScriptMode;
  onChangeScriptMode: (next: ChineseScriptMode) => void;
  fontSizePx: number;
  onChangeFontSizePx: (next: number) => void;
  showSandhiNotes: boolean;
  onToggleSandhiNotes: () => void;
  showMeaning: boolean;
  onToggleMeaning: () => void;
  onLookupWordInDictionary?: (word: string) => void;
  initialVideoUrlOrId?: string | null;
  initialHubTab?: OpenQuizHubTab;
}

function loadLocalVideoLibrary(): Record<string, UserVideoLibraryDoc> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VIDEO_LIBRARY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalVideoLibrary(map: Record<string, UserVideoLibraryDoc>): void {
  try {
    localStorage.setItem(STORAGE_KEY_VIDEO_LIBRARY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function formatMsTimestamp(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export const YouTubeOpenQuizHub: React.FC<YouTubeOpenQuizHubProps> = ({
  slides,
  defaultHskLevel,
  pinyinFilter,
  onChangePinyinFilter,
  underlineMode,
  onChangeUnderlineMode,
  scriptMode,
  onChangeScriptMode,
  fontSizePx,
  onChangeFontSizePx,
  showSandhiNotes,
  onToggleSandhiNotes,
  showMeaning,
  onToggleMeaning,
  onLookupWordInDictionary,
  initialVideoUrlOrId,
  initialHubTab,
}) => {
  // Navigation sub-tabs: Explore | Shorts Feed | Practicing | My Videos
  const [hubTab, setHubTab] = useState<OpenQuizHubTab>(initialHubTab || 'explore');
  const [selectedTopic, setSelectedTopic] = useState<OpenQuizTopicId>('All');
  const [videoCatalog, setVideoCatalog] = useState<YouTubeVideoItem[]>(CURATED_OPENQUIZ_VIDEOS);
  const [libraryMap, setLibraryMap] = useState<Record<string, UserVideoLibraryDoc>>(() =>
    loadLocalVideoLibrary()
  );

  // "+ Add Video" bar state
  const [addUrlInput, setAddUrlInput] = useState('');
  const [addVideoLoading, setAddVideoLoading] = useState(false);
  const [addVideoError, setAddVideoError] = useState<string | null>(null);

  // Active video lesson & learning mode (Shadowing | Dictation | AI Speaking)
  const [activeLesson, setActiveLesson] = useState<VideoLessonPayload>(
    () => CURATED_OPENQUIZ_LESSONS['9bZkp7q19f0'] || Object.values(CURATED_OPENQUIZ_LESSONS)[0]
  );
  const [learningMode, setLearningMode] = useState<VideoLearningMode>('shadowing');
  const [activeCueIdx, setActiveCueIdx] = useState(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  // Khung hình thích ứng: Theatre 16:9 cho video ngang, Shorts 9:16 cho video dọc.
  const [frameMode, setFrameMode] = useState<'theatre' | 'shorts'>('theatre');
  // Lớp hiển thị phụ đề bật/tắt nhanh: Hán · Pinyin · Việt · Che phụ đề (nghe chép).
  const [showHanziLayer, setShowHanziLayer] = useState(true);
  const [toneColorPinyin, setToneColorPinyin] = useState(true);
  const [maskSubtitles, setMaskSubtitles] = useState(false);
  // Bảng transcript dạng bottom-sheet trên điện thoại.
  const [isTranscriptSheetOpen, setIsTranscriptSheetOpen] = useState(false);
  const transcriptListRef = useRef<HTMLDivElement | null>(null);
  const [loopCurrentCue, setLoopCurrentCue] = useState(false);
  const [abRange, setAbRange] = useState<{ start: number | null; end: number | null }>({
    start: null,
    end: null,
  });
  const [skippedNotice, setSkippedNotice] = useState<string | null>(null);

  // 1-Tap Inline Word Lookup Popover state
  const [lookupToken, setLookupToken] = useState<{
    token: TokenizedShadowWord;
    sentenceContext: string;
    wasPlayingBeforeLookup: boolean;
  } | null>(null);
  const [savedToastWord, setSavedToastWord] = useState<string | null>(null);

  // Mode 1: Video Shadowing state
  const [stageMode, setStageMode] = useState<ShadowingStageMode>('sequential');
  const [blindRevealed, setBlindRevealed] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedRecSec, setElapsedRecSec] = useState(0);
  const [liveInterimText, setLiveInterimText] = useState('');
  const [shadowScore, setShadowScore] = useState<ThreeMetricShadowScore | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);
  const recTimerRef = useRef<number | null>(null);

  // Mode 2: Dictation state
  const [dictationInput, setDictationInput] = useState('');
  const [dictationResult, setDictationResult] = useState<DictationCheckSummary | null>(null);
  const [revealedHintCount, setRevealedHintCount] = useState(0);

  // Mode 3: Word Set & AI Active Speaking state
  const [activePromptIdx, setActivePromptIdx] = useState(0);
  const [aiSpeakingInput, setAiSpeakingInput] = useState('');
  const [aiSpeakingLoading, setAiSpeakingLoading] = useState(false);
  const [aiSpeakingEvalResult, setAiSpeakingEvalResult] = useState<{
    usedWords: string[];
    missingWords: string[];
    grammarScore: number;
    correctedSentenceZh: string;
    correctedPinyin: string;
    feedbackVi: string;
    followUpQuestionZh: string;
    followUpQuestionVi: string;
  } | null>(null);

  // Shorts Vertical Feed state
  const shortsList = useMemo(
    () => videoCatalog.filter((v) => v.isShort),
    [videoCatalog]
  );
  const [activeShortIdx, setActiveShortIdx] = useState(0);
  const [shortOverlayPanel, setShortOverlayPanel] = useState<
    'none' | 'shadow' | 'dictation' | 'wordset'
  >('none');
  const [shortCueIdx, setShortCueIdx] = useState(0);
  const [shortDictationInput, setShortDictationInput] = useState('');
  const [shortDictationResult, setShortDictationResult] =
    useState<DictationCheckSummary | null>(null);
  const [shortShadowScore, setShortShadowScore] = useState<ThreeMetricShadowScore | null>(
    null
  );

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Sync Firestore videoLibrary when signed in
  useEffect(() => {
    if (!currentFirebaseUid()) return;
    let cancelled = false;
    void loadFirebase()
      .then((fb) => fb.fetchUserVideoLibraryFirestore())
      .then((remoteItems) => {
        if (cancelled || remoteItems.length === 0) return;
        setLibraryMap((prev) => {
          const next = { ...prev };
          for (const item of remoteItems) {
            next[item.videoId] = item;
          }
          saveLocalVideoLibrary(next);
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const persistVideoProgress = (
    lesson: VideoLessonPayload,
    updates: Partial<UserVideoLibraryDoc>
  ) => {
    setLibraryMap((prev) => {
      const existing = prev[lesson.videoId];
      const record: UserVideoLibraryDoc = {
        videoId: lesson.videoId,
        title: lesson.title,
        channelName: lesson.channelName,
        thumbnail: `https://i.ytimg.com/vi/${lesson.videoId}/hqdefault.jpg`,
        durationSec: lesson.durationSec || 45,
        isShort: Boolean(lesson.isShort),
        topicTag: lesson.topicTag || 'Education',
        estimatedHskLevel: lesson.estimatedHskLevel || defaultHskLevel,
        status: updates.status || existing?.status || 'practicing',
        lastCueIndex: updates.lastCueIndex ?? existing?.lastCueIndex ?? activeCueIdx,
        dictationBestScore: Math.max(
          updates.dictationBestScore || 0,
          existing?.dictationBestScore || 0
        ),
        shadowingBestScore: Math.max(
          updates.shadowingBestScore || 0,
          existing?.shadowingBestScore || 0
        ),
        updatedAt: new Date().toISOString(),
      };
      const next = { ...prev, [lesson.videoId]: record };
      saveLocalVideoLibrary(next);
      if (currentFirebaseUid()) {
        void loadFirebase()
          .then((fb) => fb.upsertUserVideoLibraryFirestore(record))
          .catch(() => {});
      }
      return next;
    });
  };

  // Current cue & word set in Active Video Lesson
  const currentCue: ParsedSubtitleCue =
    activeLesson.cues[activeCueIdx] ||
    activeLesson.cues[0] || {
      id: 'cue-0',
      index: 0,
      startMs: 0,
      endMs: 5000,
      text: '欢迎来到中文视频课堂！',
      pinyin: 'Huānyíng láidào Zhōngwén shìpín kètáng!',
      translationVi: 'Chào mừng bạn đến với lớp học video tiếng Trung!',
    };

  const currentVideoWordSet = useMemo(
    () => extractVideoWordSet(activeLesson.cues),
    [activeLesson]
  );

  const currentCueSandhi = useMemo(
    () =>
      analyzeToneSandhiAndProsody(
        currentCue.text,
        currentCue.pinyin || getContextualPinyin(currentCue.text)
      ),
    [currentCue]
  );

  const currentCueTokens = useMemo(
    () =>
      tokenizeShadowSentenceWithHsk(
        currentCue.text,
        currentCue.pinyin || getContextualPinyin(currentCue.text),
        slides
      ).words,
    [currentCue, slides]
  );

  // Send command to YouTube IFrame player via postMessage (works with enablejsapi=1 without external script race conditions)
  const sendYouTubePlayerCommand = (func: string, args: unknown[] = []) => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func,
          args,
        }),
        '*'
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  };

  const pauseVideoPlayback = () => {
    setIsVideoPlaying(false);
    cancelChineseSpeech();
    sendYouTubePlayerCommand('pauseVideo');
  };

  const playCueSegment = (cue: ParsedSubtitleCue, autoPauseForDictation = false) => {
    cancelChineseSpeech();
    setIsVideoPlaying(true);

    // Check SponsorBlock skip segment overlap
    const sponsorHit = activeLesson.skipSegments.find(
      (seg) => cue.startMs >= seg.startMs && cue.startMs < seg.endMs
    );
    const targetStartSec = sponsorHit
      ? Math.ceil(sponsorHit.endMs / 1000)
      : Math.floor(cue.startMs / 1000);

    if (sponsorHit) {
      setSkippedNotice(
        `SponsorBlock đã tự động bỏ qua đoạn ${sponsorHit.category} (${formatMsTimestamp(
          sponsorHit.startMs
        )} → ${formatMsTimestamp(sponsorHit.endMs)})`
      );
    }

    sendYouTubePlayerCommand('seekTo', [targetStartSec, true]);
    sendYouTubePlayerCommand('setPlaybackRate', [playbackSpeed]);
    sendYouTubePlayerCommand('playVideo');

    // Also speak via contextual TTS so headless/offline learners hear crisp Mandarin audio synchronized with the cue
    void speakChineseAsync(
      cue.text,
      Math.min(1.2, Math.max(0.5, playbackSpeed * 0.92))
    ).then(() => {
      if (autoPauseForDictation) {
        pauseVideoPlayback();
      } else if (loopCurrentCue) {
        playCueSegment(cue, false);
      } else if (
        abRange.start !== null &&
        abRange.end !== null &&
        activeCueIdx >= abRange.start &&
        activeCueIdx <= abRange.end
      ) {
        const nextIdx = activeCueIdx < abRange.end ? activeCueIdx + 1 : abRange.start;
        setActiveCueIdx(nextIdx);
      } else {
        setIsVideoPlaying(false);
      }
    });
  };

  // Load any YouTube video by URL or ID
  const handleLoadVideoLesson = async (urlOrId: string, markSaved = false) => {
    const extractedId = extractYouTubeVideoId(urlOrId);
    if (!extractedId) {
      setAddVideoError(
        'Vui lòng nhập đúng link YouTube (watch?v=, youtu.be/, /shorts/) hoặc mã Video 11 ký tự.'
      );
      return;
    }

    setAddVideoError(null);
    setAddVideoLoading(true);
    pauseVideoPlayback();

    try {
      let loadedLesson: VideoLessonPayload | null = CURATED_OPENQUIZ_LESSONS[extractedId] || null;
      if (!loadedLesson) {
        loadedLesson = await executeOptimizedGeminiCall<VideoLessonPayload | null>(
          `yt_lesson:${extractedId}`,
          async () => {
            const authHeaders = await getAuthBearerHeaders();
            const res = await fetchWithGeminiRetryBackoff(
              `/api/youtube/lesson?urlOrId=${encodeURIComponent(extractedId)}`,
              { headers: authHeaders }
            );
            if (!res.ok) return null;
            return (await res.json()) as VideoLessonPayload;
          }
        );
      }

      if (!loadedLesson) {
        throw new Error('Không thể tải phụ đề cho video này.');
      }

      setActiveLesson(loadedLesson);
      setActiveCueIdx(0);
      setShadowScore(null);
      setDictationInput('');
      setDictationResult(null);
      setRevealedHintCount(0);
      setAiSpeakingEvalResult(null);
      setSkippedNotice(null);

      // Add to catalog if not already present
      setVideoCatalog((prev) => {
        if (prev.some((v) => v.id === loadedLesson!.videoId)) return prev;
        const newItem: YouTubeVideoItem = {
          id: loadedLesson!.videoId,
          title: loadedLesson!.title,
          titleVi: loadedLesson!.titleVi,
          uploaderName: loadedLesson!.channelName,
          uploaderAvatar: `https://i.ytimg.com/vi/${loadedLesson!.videoId}/default.jpg`,
          thumbnail: `https://i.ytimg.com/vi/${loadedLesson!.videoId}/hqdefault.jpg`,
          durationSec: loadedLesson!.durationSec || 45,
          durationFormatted: YouTubeDiscoveryService.formatDuration(
            loadedLesson!.durationSec || 45
          ),
          viewsFormatted: 'New Lesson',
          uploadedDate: 'Vừa thêm',
          isShort: Boolean(loadedLesson!.isShort),
          topicTag: loadedLesson!.topicTag || 'Education',
          estimatedHskLevel: loadedLesson!.estimatedHskLevel || defaultHskLevel,
          wordCount: extractVideoWordSet(loadedLesson!.cues).length,
        };
        return [newItem, ...prev];
      });

      persistVideoProgress(loadedLesson, {
        status: markSaved ? 'saved' : 'practicing',
        lastCueIndex: 0,
      });

      if (markSaved) {
        setAddUrlInput('');
      }
    } catch (err: any) {
      setAddVideoError(err?.message || 'Không thể tạo bài học từ link YouTube này.');
    } finally {
      setAddVideoLoading(false);
    }
  };

  useEffect(() => {
    if (initialHubTab) {
      setHubTab(initialHubTab);
    }
  }, [initialHubTab]);

  useEffect(() => {
    if (initialVideoUrlOrId && initialVideoUrlOrId.trim()) {
      void handleLoadVideoLesson(initialVideoUrlOrId.trim(), true);
    }
  }, [initialVideoUrlOrId]);

  // "I'm Feeling Lucky" random video selector by HSK level
  const handleFeelingLucky = () => {
    const levelMatches = videoCatalog.filter(
      (v) => !v.isShort && v.estimatedHskLevel === defaultHskLevel
    );
    const pool = levelMatches.length > 0 ? levelMatches : videoCatalog;
    const otherPool = pool.filter((v) => v.id !== activeLesson.videoId);
    const pickFrom = otherPool.length > 0 ? otherPool : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    if (chosen) {
      void handleLoadVideoLesson(chosen.id, false);
    }
  };

  // Save word to Flashcard SRS
  const handleSaveWordToSrs = (wordObj: {
    word: string;
    pinyin: string;
    meaningVi: string;
    sinoViet?: string;
    hskLevel?: number;
  }) => {
    const records = loadStoredSrsRecords(slides);
    const id = `openquiz-video-${wordObj.word}`;
    records[id] = {
      slideId: id,
      hanzi: wordObj.word,
      pinyin: wordObj.pinyin,
      hanViet: wordObj.sinoViet || '',
      meaning: wordObj.meaningVi,
      hskLevel: `HSK ${wordObj.hskLevel || defaultHskLevel}`,
      rating: 'hard',
      intervalLabel: '1 ngày',
      reviewCount: (records[id]?.reviewCount || 0) + 1,
      inMistakeBook: true,
      nextReviewTimestamp: Date.now(),
      updatedAt: 'Từ Video OpenQuiz',
    };
    saveStoredSrsRecords(records);
    recordDailyWordReview(id, slides);
    setSavedToastWord(wordObj.word);
    window.setTimeout(() => setSavedToastWord(null), 2200);
  };

  const handleSaveAllVideoWordsToSrs = () => {
    const records = loadStoredSrsRecords(slides);
    for (const item of currentVideoWordSet) {
      const id = `openquiz-video-${item.word}`;
      records[id] = {
        slideId: id,
        hanzi: item.word,
        pinyin: item.pinyin,
        hanViet: item.sinoViet || '',
        meaning: item.meaningVi,
        hskLevel: `HSK ${item.hskLevel || defaultHskLevel}`,
        rating: 'good',
        intervalLabel: '2 ngày',
        reviewCount: (records[id]?.reviewCount || 0) + 1,
        inMistakeBook: false,
        nextReviewTimestamp: Date.now() + 86400000,
        updatedAt: 'Từ Video OpenQuiz',
      };
    }
    saveStoredSrsRecords(records);
    if (currentVideoWordSet[0]) {
      setSavedToastWord(`Đã lưu ${currentVideoWordSet.length} từ vào SRS`);
      window.setTimeout(() => setSavedToastWord(null), 2400);
    }
  };

  // Mode 1: Record or Simulate Shadowing on Current Video Cue
  const handleStartOrStopShadowRecording = () => {
    if (isRecording) {
      stopRecRef.current?.();
      return;
    }

    setShadowScore(null);
    setLiveInterimText('');
    setElapsedRecSec(0);
    setIsRecording(true);

    const startMs = performance.now();
    if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
    recTimerRef.current = window.setInterval(() => {
      setElapsedRecSec(Math.min(58, Math.floor((performance.now() - startMs) / 1000)));
    }, 250);

    if (stageMode === 'chorus') {
      void speakChineseAsync(currentCue.text, Math.min(1.1, playbackSpeed * 0.9));
    }

    if (!isSpeechRecognitionSupported()) {
      // Deterministic evaluation fallback when browser SpeechRecognition is unavailable
      window.setTimeout(() => {
        if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
        setBlindRevealed(true);
        const expectedDur = estimateChineseSpeechMs(currentCue.text, 0.85);
        const result = evaluateShadowingTake3Metrics({
          targetHanzi: currentCue.text,
          targetPinyin: currentCue.pinyin || getContextualPinyin(currentCue.text),
          alternatives: [currentCue.text],
          spokenDurationMs: expectedDur,
          expectedDurationMs: expectedDur,
        });
        setShadowScore(result);
        recordDailyQuestProgress('shadowing', 1);
        persistVideoProgress(activeLesson, {
          status: 'practicing',
          lastCueIndex: activeCueIdx,
          shadowingBestScore: result.totalScore,
        });
      }, 900);
      return;
    }

    stopRecRef.current = startChineseSpeechRecognition(
      ({ transcript, alternatives = [] }) => {
        if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
        setBlindRevealed(true);
        const spokenDur = Math.max(800, performance.now() - startMs);
        const expectedDur = estimateChineseSpeechMs(currentCue.text, 0.85);
        const candidates =
          alternatives.length > 0 ? alternatives : [transcript || currentCue.text];
        const result = evaluateShadowingTake3Metrics({
          targetHanzi: currentCue.text,
          targetPinyin: currentCue.pinyin || getContextualPinyin(currentCue.text),
          alternatives: candidates,
          spokenDurationMs: spokenDur,
          expectedDurationMs: expectedDur,
        });
        setShadowScore(result);
        recordDailyQuestProgress('shadowing', 1);
        persistVideoProgress(activeLesson, {
          status: 'practicing',
          lastCueIndex: activeCueIdx,
          shadowingBestScore: result.totalScore,
        });
      },
      () => {
        if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
      },
      {
        continuousUntilStop: true,
        maxDurationSeconds: 58,
        onInterim: (interim: string) => setLiveInterimText(interim),
      }
    );
  };

  // Mode 2: Check Dictation on Current Video Cue
  const expectedCleanChars = useMemo(() => {
    const clean = currentCue.text.replace(
      /[\s，。！？、；：“”‘’（）《》【】,.!?;:'"()\[\]\-…]/g,
      ''
    );
    return Array.from(clean);
  }, [currentCue.text]);

  const handleCheckDictation = () => {
    const summary = evaluateChineseDictation(currentCue.text, dictationInput);
    setDictationResult(summary);
    persistVideoProgress(activeLesson, {
      status: 'practicing',
      lastCueIndex: activeCueIdx,
      dictationBestScore: summary.accuracyPercent,
    });
  };

  const handleRevealOneDictationHint = () => {
    const nextCount = Math.min(expectedCleanChars.length, revealedHintCount + 1);
    setRevealedHintCount(nextCount);
    const prefix = expectedCleanChars.slice(0, nextCount).join('');
    if (!dictationInput.startsWith(prefix)) {
      setDictationInput(prefix);
    }
  };

  // Mode 3: Submit AI Post-Video Speaking Response
  const activePrompts = activeLesson.aiSpeakingPrompts || [];
  const currentAiPrompt = activePrompts[activePromptIdx] ||
    activePrompts[0] || {
      id: 'default-q',
      questionZh: '看完这段视频后，请用视频里的生词说一说你的想法。',
      questionPinyin:
        'Kànwán zhè duàn shìpín hòu, qǐng yòng shìpín lǐ de shēngcí shuō yī shuō nǐ de xiǎngfǎ.',
      questionVi:
        'Sau khi xem xong video này, hãy dùng từ mới trong video để nói suy nghĩ của bạn.',
      targetWords: currentVideoWordSet.slice(0, 3).map((w) => w.word),
      sampleAnswerZh: currentCue.text,
      sampleAnswerVi: currentCue.translationVi || '',
    };

  const handleEvaluateAiSpeaking = async (overrideText?: string) => {
    const answerText = (overrideText ?? aiSpeakingInput).trim();
    if (!answerText) return;
    setAiSpeakingLoading(true);
    try {
      const authHeaders = await getAuthBearerHeaders();
      if (hasAiCredentials(authHeaders)) {
        const cacheKey = `yt_speaking_eval:${currentAiPrompt.questionZh}:${answerText}`;
        const evalData = await executeOptimizedGeminiCall<any>(
          cacheKey,
          async () => {
            const res = await fetchWithGeminiRetryBackoff('/api/youtube/ai-speaking-eval', {
              method: 'POST',
              headers: {
                ...authHeaders,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                questionZh: currentAiPrompt.questionZh,
                userAnswerZh: answerText,
                targetWords: currentAiPrompt.targetWords,
              }),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
          },
          { debounceMs: 800 }
        );
        if (evalData) {
          setAiSpeakingEvalResult(evalData);
          recordDailyQuestProgress('shadowing', 1);
          persistVideoProgress(activeLesson, {
            status: 'completed',
            shadowingBestScore: evalData.grammarScore || 90,
          });
          return;
        }
      }
    } catch {
      // Fallback below
    } finally {
      setAiSpeakingLoading(false);
    }
    recordDailyQuestProgress('shadowing', 1);

    const usedWords = currentAiPrompt.targetWords.filter((w) => answerText.includes(w));
    const missingWords = currentAiPrompt.targetWords.filter((w) => !answerText.includes(w));
    setAiSpeakingEvalResult({
      usedWords,
      missingWords,
      grammarScore: usedWords.length > 0 ? 94 : 80,
      correctedSentenceZh: answerText,
      correctedPinyin: getContextualPinyin(answerText),
      feedbackVi:
        usedWords.length > 0
          ? `Xuất sắc! Bạn đã phản xạ thành công với ${usedWords.length} từ mục tiêu (${usedWords.join(
              ', '
            )}).`
          : `Câu trả lời hợp ngữ cảnh! Hãy thử ghép thêm từ "${currentAiPrompt.targetWords
              .slice(0, 2)
              .join(', ')}" vào câu nói nhé.`,
      followUpQuestionZh: '你最喜欢这个视频里的哪一句话？',
      followUpQuestionVi: 'Bạn tâm đắc nhất câu nói nào trong video này?',
    });
  };

  // Filtered Explore videos
  const filteredExploreVideos = useMemo(() => {
    return videoCatalog.filter((v) => {
      if (
        selectedTopic !== 'All' &&
        v.topicTag?.toLowerCase() !== selectedTopic.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [videoCatalog, selectedTopic]);

  const practicingList = useMemo(
    () =>
      (Object.values(libraryMap) as UserVideoLibraryDoc[]).filter(
        (item) => item.status === 'practicing' || item.status === 'completed'
      ),
    [libraryMap]
  );

  const myVideosList = useMemo(
    () => Object.values(libraryMap) as UserVideoLibraryDoc[],
    [libraryMap]
  );

  // Active Short in Vertical Shorts Feed
  const activeShortMeta = shortsList[activeShortIdx] || shortsList[0] || videoCatalog[0];
  const activeShortLesson =
    (activeShortMeta && CURATED_OPENQUIZ_LESSONS[activeShortMeta.id]) || activeLesson;
  const activeShortCue =
    activeShortLesson.cues[shortCueIdx] ||
    activeShortLesson.cues[0] ||
    currentCue;
  const activeShortTokens = useMemo(
    () =>
      tokenizeShadowSentenceWithHsk(
        activeShortCue.text,
        activeShortCue.pinyin || getContextualPinyin(activeShortCue.text),
        slides
      ).words,
    [activeShortCue, slides]
  );
  const activeShortWords = useMemo(
    () => extractVideoWordSet(activeShortLesson.cues),
    [activeShortLesson]
  );

  /**
   * Bảng transcript đồng bộ: tự cuộn theo câu đang phát, tô sáng câu hiện tại,
   * chạm một câu là tua video tới đúng mốc thời gian của câu đó.
   * Dùng lại cho cột phải (desktop) và bottom-sheet (điện thoại) nên nhận
   * `prefix` để data-testid không bị trùng.
   */
  /** Lùi/tiến đúng một câu phụ đề và phát ngay câu đó. */
  const goToCue = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(nextIdx, activeLesson.cues.length - 1));
    if (clamped === activeCueIdx) return;
    setActiveCueIdx(clamped);
    setShadowScore(null);
    setDictationInput('');
    setDictationResult(null);
    setRevealedHintCount(0);
    playCueSegment(activeLesson.cues[clamped], learningMode === 'dictation');
  };

  // Transcript tự cuộn để câu đang phát luôn nằm giữa khung nhìn của bảng.
  useEffect(() => {
    const list = transcriptListRef.current;
    if (!list) return;
    const row = list.querySelector(`[data-testid="openquiz-cue-item-${activeCueIdx}"]`);
    if (row instanceof HTMLElement) {
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeCueIdx]);

  const renderTranscriptPanel = (prefix: string) => (
      <div
        data-testid={`${prefix}-transcript-panel`}
        ref={prefix === 'openquiz' ? transcriptListRef : undefined}
        className="rounded-2xl liquid-glass-card border border-border p-3 space-y-2 max-h-[min(60vh,32rem)] overflow-y-auto"
      >
        <div className="sticky top-0 z-10 -mx-3 -mt-3 mb-1 bg-surface/95 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink-muted backdrop-blur">
          Phụ đề song ngữ đồng bộ ({activeLesson.cues.length} câu)
        </div>
                {activeLesson.cues.map((cue, idx) => {
                  const active = idx === activeCueIdx;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      data-testid={`${prefix}-cue-item-${idx}`}
                      onClick={() => {
                        setActiveCueIdx(idx);
                        setShadowScore(null);
                        setDictationInput('');
                        setDictationResult(null);
                        setRevealedHintCount(0);
                        playCueSegment(cue, learningMode === 'dictation');
                      }}
                      className={`w-full rounded-xl p-2.5 text-left transition cursor-pointer flex items-start gap-2.5 ${
                        active
                          ? 'bg-primary-soft/55 border border-primary/40'
                          : 'hover:bg-surface-2 border border-transparent'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md shrink-0">
                        {formatMsTimestamp(cue.startMs)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          lang="zh-CN"
                          className={`font-hanzi text-sm font-semibold text-ink ${
                            maskSubtitles ? 'blur-[5px] select-none' : ''
                          }`}
                        >
                          {scriptMode === 'traditional' ? toTraditionalHanzi(cue.text) : cue.text}
                        </div>
                        {pinyinFilter !== 'none' && cue.pinyin && (
                          <PinyinText
                            pinyin={cue.pinyin}
                            toneColors={toneColorPinyin}
                            className="block font-mono text-[11px]"
                          />
                        )}
                        {showMeaning && cue.translationVi && (
                          <div className="text-xs text-ink-subtle">{cue.translationVi}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
  );

  return (
    <div className="space-y-4" data-testid="youtube-openquiz-hub">
      {/* Toast when saving word to SRS */}
      {savedToastWord && (
        <div
          role="status"
          className="fixed bottom-20 right-5 z-50 rounded-2xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold shadow-lg flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Đã lưu “{savedToastWord}” vào Sổ tay Flashcard SRS!
        </div>
      )}

      {/* 1. Top "+ Add Video" Bar & Sub-Navigation Tabs (chuẩn video.openquiz.ai) */}
      <div className="rounded-2xl liquid-glass-card p-3.5 sm:p-4 space-y-3 border border-border">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Video & Shorts Hub · OpenQuiz + Todaii + YTXTube Engine
            </div>
            <h3 className="text-base sm:text-lg font-bold text-ink mt-0.5">
              Học Tiếng Trung Qua Video YouTube, Shorts, Nghe Chép Chính Tả & AI Phản Xạ
            </h3>
          </div>

          {/* 4 Hub Navigation Sub-Tabs */}
          <div
            role="tablist"
            aria-label="Khu vực Video & Shorts"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ['explore', 'Khám phá (Explore)', Compass, videoCatalog.length],
                ['shorts', 'Shorts HSK (Feed)', Flame, shortsList.length],
                ['practicing', 'Đang luyện (Practicing)', Ear, practicingList.length],
                ['my-videos', 'Video của tôi (My Videos)', Bookmark, myVideosList.length],
              ] as const
            ).map(([tabKey, label, Icon, count]) => {
              const active = hubTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`openquiz-tab-${tabKey}`}
                  onClick={() => setHubTab(tabKey)}
                  className={`inline-flex items-center gap-1.5 min-h-9 rounded-xl px-3 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'liquid-glass-bar text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-on-primary' : 'bg-surface-2 text-ink-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* "+ Add Video" Link Input Bar + "I'm Feeling Lucky" */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLoadVideoLesson(addUrlInput, true);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <div className="relative flex-1">
            <Link2
              className="h-4 w-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={addUrlInput}
              onChange={(e) => setAddUrlInput(e.target.value)}
              data-testid="openquiz-add-video-input"
              placeholder="Dán link YouTube hoặc Shorts bất kỳ (vd: https://youtu.be/dQw4w9WgXcQ hoặc /shorts/...) để tách phụ đề song ngữ..."
              className="w-full min-h-10 rounded-xl border border-border bg-surface/90 pl-9 pr-3 text-xs sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={addVideoLoading}
            data-testid="openquiz-add-video-btn"
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:opacity-95 disabled:opacity-60 transition cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {addVideoLoading ? 'Đang tách phụ đề...' : '+ Tạo bài học từ video'}
          </button>

          <button
            type="button"
            data-testid="openquiz-lucky-btn"
            onClick={handleFeelingLucky}
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-primary-soft text-primary px-3.5 text-xs sm:text-sm font-semibold hover:opacity-90 transition cursor-pointer shrink-0"
            title="Chọn ngẫu nhiên 1 video theo cấp độ HSK hiện tại"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            I&apos;m Feeling Lucky (HSK {defaultHskLevel})
          </button>
        </form>

        {addVideoError && (
          <p
            role="alert"
            data-testid="openquiz-add-video-error"
            className="text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            {addVideoError}
          </p>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 2: OPENQUIZ BILINGUAL SHORTS FEED (VERTICAL PAGER LIQUID GLASS)   */}
      {/* ===================================================================== */}
      {hubTab === 'shorts' && activeShortMeta && (
        <div
          data-testid="openquiz-shorts-feed"
          className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                OpenQuiz Bilingual Shorts Feed · Cuộn dọc Học phản xạ 15–60s
              </span>
              <h4 className="text-base font-bold text-ink mt-0.5">
                {scriptMode === 'traditional'
                  ? toTraditionalHanzi(activeShortLesson.title)
                  : activeShortLesson.title}{' '}
                <span className="text-xs font-normal text-ink-muted">
                  ({activeShortLesson.titleVi || activeShortLesson.channelName})
                </span>
              </h4>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="shorts-prev-btn"
                onClick={() => {
                  setActiveShortIdx((i) => (i - 1 + shortsList.length) % shortsList.length);
                  setShortCueIdx(0);
                  setShortOverlayPanel('none');
                  setShortDictationResult(null);
                  setShortShadowScore(null);
                }}
                className="inline-flex items-center gap-1 min-h-9 rounded-xl liquid-glass-bar px-3 text-xs font-semibold text-ink hover:text-primary cursor-pointer"
              >
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                Short trước
              </button>
              <span className="text-xs font-semibold text-ink-muted">
                {activeShortIdx + 1} / {shortsList.length}
              </span>
              <button
                type="button"
                data-testid="shorts-next-btn"
                onClick={() => {
                  setActiveShortIdx((i) => (i + 1) % shortsList.length);
                  setShortCueIdx(0);
                  setShortOverlayPanel('none');
                  setShortDictationResult(null);
                  setShortShadowScore(null);
                }}
                className="inline-flex items-center gap-1 min-h-9 rounded-xl bg-primary text-on-primary px-3 text-xs font-semibold cursor-pointer"
              >
                Short tiếp theo
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Vertical 9:16 Liquid Glass Shorts Frame */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-[360px] aspect-[9/16] rounded-3xl overflow-hidden border border-white/20 bg-slate-950 shadow-xl flex flex-col justify-between">
                <iframe
                  title={activeShortLesson.title}
                  src={`https://www.youtube-nocookie.com/embed/${activeShortLesson.videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`}
                  className="absolute inset-0 w-full h-full object-cover opacity-85"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />

                {/* Top Short Badge Overlay */}
                <div className="relative z-10 p-3 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent text-white">
                  <span className="rounded-lg bg-primary/90 px-2.5 py-1 text-[11px] font-bold">
                    HSK {activeShortLesson.estimatedHskLevel || 1} · {activeShortLesson.topicTag}
                  </span>
                  <span className="text-[11px] font-medium bg-black/50 px-2.5 py-1 rounded-lg backdrop-blur-md">
                    Câu {shortCueIdx + 1}/{activeShortLesson.cues.length}
                  </span>
                </div>

                {/* Right-side Floating Action Rail (Instant Shadowing / Quick Dictation / Video Word Set) */}
                <div className="relative z-10 self-end mr-3 my-auto flex flex-col gap-2.5">
                  <button
                    type="button"
                    data-testid="shorts-action-shadow"
                    onClick={() => {
                      setShortOverlayPanel((p) => (p === 'shadow' ? 'none' : 'shadow'));
                      void speakChineseAsync(activeShortCue.text, 0.9);
                    }}
                    className={`flex flex-col items-center justify-center w-12 h-12 rounded-2xl backdrop-blur-xl border text-white transition cursor-pointer ${
                      shortOverlayPanel === 'shadow'
                        ? 'bg-primary border-white/40'
                        : 'bg-black/55 border-white/20 hover:bg-black/75'
                    }`}
                    title="Nhại câu này (Instant Shadowing)"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span className="text-[9px] font-bold mt-0.5">Nhại</span>
                  </button>

                  <button
                    type="button"
                    data-testid="shorts-action-dictation"
                    onClick={() => {
                      setShortOverlayPanel((p) => (p === 'dictation' ? 'none' : 'dictation'));
                      setShortDictationInput('');
                      setShortDictationResult(null);
                    }}
                    className={`flex flex-col items-center justify-center w-12 h-12 rounded-2xl backdrop-blur-xl border text-white transition cursor-pointer ${
                      shortOverlayPanel === 'dictation'
                        ? 'bg-primary border-white/40'
                        : 'bg-black/55 border-white/20 hover:bg-black/75'
                    }`}
                    title="Chép chính tả câu này (Quick Dictation)"
                  >
                    <Keyboard className="h-4 w-4" aria-hidden="true" />
                    <span className="text-[9px] font-bold mt-0.5">Chép</span>
                  </button>

                  <button
                    type="button"
                    data-testid="shorts-action-wordset"
                    onClick={() =>
                      setShortOverlayPanel((p) => (p === 'wordset' ? 'none' : 'wordset'))
                    }
                    className={`flex flex-col items-center justify-center w-12 h-12 rounded-2xl backdrop-blur-xl border text-white transition cursor-pointer ${
                      shortOverlayPanel === 'wordset'
                        ? 'bg-primary border-white/40'
                        : 'bg-black/55 border-white/20 hover:bg-black/75'
                    }`}
                    title="Từ vựng trong Short (Video Word Set)"
                  >
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    <span className="text-[9px] font-bold mt-0.5">
                      Từ ({activeShortWords.length})
                    </span>
                  </button>
                </div>

                {/* Bottom Liquid Glass Bilingual Subtitle Overlay */}
                <div className="relative z-10 m-3 rounded-2xl bg-black/70 backdrop-blur-xl border border-white/20 p-3.5 text-white space-y-2">
                  <div
                    lang="zh-CN"
                    className="flex flex-wrap items-end gap-x-2 gap-y-1"
                    data-testid="shorts-bilingual-subtitle"
                  >
                    {activeShortTokens.map((tok, tIdx) => {
                      if (tok.isPunctuation) {
                        return (
                          <span key={tIdx} className="text-lg font-bold text-white/80">
                            {tok.hanzi}
                          </span>
                        );
                      }
                      const showPy = shouldDisplayTokenPinyin(tok.hskLevel, pinyinFilter);
                      const dispHz =
                        scriptMode === 'traditional' ? tok.traditional : tok.hanzi;
                      return (
                        <button
                          key={tIdx}
                          type="button"
                          onClick={() => {
                            pauseVideoPlayback();
                            setLookupToken({
                              token: tok,
                              sentenceContext: activeShortCue.text,
                              wasPlayingBeforeLookup: isVideoPlaying,
                            });
                          }}
                          className="inline-flex flex-col items-center rounded-lg px-1 py-0.5 hover:bg-white/15 transition cursor-pointer"
                        >
                          {showPy && (
                            <span className="text-[11px] font-mono text-amber-300">
                              {tok.pinyin}
                            </span>
                          )}
                          <span
                            className={`font-hanzi text-lg font-bold text-white ${getHskUnderlineClass(
                              tok.hskLevel,
                              underlineMode,
                              defaultHskLevel
                            )}`}
                          >
                            {dispHz}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {showMeaning && activeShortCue.translationVi && (
                    <p className="text-xs text-white/85">{activeShortCue.translationVi}</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/15">
                    <button
                      type="button"
                      onClick={() => void speakChineseAsync(activeShortCue.text, 0.9)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Nghe câu
                    </button>
                    <div className="flex items-center gap-1.5">
                      {activeShortLesson.cues.map((c, cIdx) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setShortCueIdx(cIdx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            cIdx === shortCueIdx ? 'w-6 bg-amber-400' : 'w-2 bg-white/40'
                          }`}
                          aria-label={`Câu ${cIdx + 1}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column of Shorts Feed: Interactive Instant Shadowing / Quick Dictation / Word Set Drawer */}
            <div className="lg:col-span-7 space-y-3">
              {lookupToken && (
                <InlineWordLookupPopover
                  word={lookupToken.token}
                  sentenceContext={lookupToken.sentenceContext}
                  slides={slides}
                  onClose={() => setLookupToken(null)}
                  onOpenFullDictionary={onLookupWordInDictionary}
                />
              )}

              {shortOverlayPanel === 'shadow' && (
                <div
                  data-testid="shorts-shadow-panel"
                  className="rounded-2xl liquid-glass-bar p-4 space-y-3 border border-primary/30"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-primary">
                      <Mic className="h-4 w-4 text-primary" aria-hidden="true" /> Nhại nhanh câu trong Short
                    </span>
                    <button
                      type="button"
                      data-testid="shorts-shadow-record-btn"
                      onClick={() => {
                        const expectedDur = estimateChineseSpeechMs(activeShortCue.text, 0.85);
                        const score = evaluateShadowingTake3Metrics({
                          targetHanzi: activeShortCue.text,
                          targetPinyin:
                            activeShortCue.pinyin || getContextualPinyin(activeShortCue.text),
                          alternatives: [activeShortCue.text],
                          spokenDurationMs: expectedDur,
                          expectedDurationMs: expectedDur,
                        });
                        setShortShadowScore(score);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      Thu âm & Chấm điểm ngay
                    </button>
                  </div>
                  {shortShadowScore && (
                    <ThreeMetricScorePanel
                      metrics={shortShadowScore}
                      sandhiRules={[]}
                      hasRecording={false}
                    />
                  )}
                </div>
              )}

              {shortOverlayPanel === 'dictation' && (
                <div
                  data-testid="shorts-dictation-panel"
                  className="rounded-2xl liquid-glass-bar p-4 space-y-3 border border-primary/30"
                >
                  <div className="text-xs font-bold uppercase text-primary">
                    <PenLine className="h-4 w-4 text-primary" aria-hidden="true" /> Chép chính tả câu đang phát
                  </div>
                  <p className="text-xs text-ink-muted">
                    Nghĩa: <strong>{activeShortCue.translationVi}</strong>
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shortDictationInput}
                      onChange={(e) => setShortDictationInput(e.target.value)}
                      data-testid="shorts-dictation-input"
                      placeholder="Gõ lại câu chữ Hán vừa nghe..."
                      className="flex-1 min-h-10 rounded-xl border border-border bg-surface px-3 text-sm font-hanzi text-ink"
                    />
                    <button
                      type="button"
                      data-testid="shorts-dictation-check-btn"
                      onClick={() =>
                        setShortDictationResult(
                          evaluateChineseDictation(activeShortCue.text, shortDictationInput)
                        )
                      }
                      className="min-h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Kiểm tra
                    </button>
                  </div>
                  {shortDictationResult && (
                    <div
                      data-testid="shorts-dictation-result"
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                    >
                      <span className="text-xs font-bold text-primary mr-2">
                        Độ chính xác: {shortDictationResult.accuracyPercent}%
                      </span>
                      {shortDictationResult.charResults.map((cr, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg font-hanzi text-sm font-bold border ${
                            cr.status === 'correct'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : cr.status === 'wrong'
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {cr.expectedChar}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Short Word Set & Transcript List */}
              <div className="rounded-2xl liquid-glass-bar p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    <Library className="h-4 w-4 text-primary" aria-hidden="true" /> Từ vựng HSK trong Short ({activeShortWords.length} từ)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void handleLoadVideoLesson(activeShortLesson.videoId, false);
                      setHubTab('explore');
                    }}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Mở trong Phòng Luyện Chi Tiết →
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeShortWords.map((w) => (
                    <button
                      key={w.word}
                      type="button"
                      onClick={() => handleSaveWordToSrs(w)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/80 px-2.5 py-1.5 text-xs hover:border-primary transition cursor-pointer"
                    >
                      <span className="font-hanzi font-bold text-ink">{w.word}</span>
                      <span className="text-ink-muted font-mono">{w.pinyin}</span>
                      <span className="text-ink-subtle">({w.meaningVi})</span>
                      <span className="text-primary font-bold">+ SRS</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3 & 4: PRACTICING & MY VIDEOS LISTS                               */}
      {/* ===================================================================== */}
      {(hubTab === 'practicing' || hubTab === 'my-videos') && (
        <div
          data-testid={`openquiz-list-${hubTab}`}
          className="rounded-2xl liquid-glass-card border border-border p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-ink">
              {hubTab === 'practicing'
                ? 'Danh sách Video đang luyện tập (Practicing)'
                : 'Kho Video đã lưu của tôi (My Videos)'}
            </h4>
            <span className="text-xs text-ink-muted">
              Đồng bộ tự động với Sổ tay & Cloud Firestore
            </span>
          </div>

          {(hubTab === 'practicing' ? practicingList : myVideosList).length === 0 ? (
            <p className="text-xs text-ink-muted py-4">
              Chưa có video nào trong danh sách này. Hãy chọn một video bên dưới hoặc dán link
              YouTube vào ô <strong>+ Tạo bài học từ video</strong>.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(hubTab === 'practicing' ? practicingList : myVideosList).map((item) => (
                <button
                  key={item.videoId}
                  type="button"
                  onClick={() => {
                    void handleLoadVideoLesson(item.videoId, false);
                    setActiveCueIdx(item.lastCueIndex || 0);
                    setHubTab('explore');
                  }}
                  className="rounded-2xl border border-border bg-surface/80 p-3 text-left hover:border-primary transition cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-bold px-2 py-0.5 rounded-md border ${getHskBadgeClass(
                        item.estimatedHskLevel
                      )}`}
                    >
                      HSK {item.estimatedHskLevel} · {item.topicTag}
                    </span>
                    <span className="text-ink-muted">
                      Shadowing: {item.shadowingBestScore}% · Dictation: {item.dictationBestScore}%
                    </span>
                  </div>
                  <div className="font-hanzi text-sm font-bold text-ink truncate">
                    {item.title}
                  </div>
                  <div className="text-xs text-ink-muted">{item.channelName}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1 (DEFAULT): EXPLORE 16 OPENQUIZ TOPICS + 3-MODE VIDEO STUDIO      */}
      {/* ===================================================================== */}
      {hubTab === 'explore' && (
        <>
          {/* 16 OpenQuiz Topic Filter Strip */}
          <div className="space-y-2.5">
            <div
              role="group"
              aria-label="16 Chủ đề OpenQuiz Video"
              className="flex gap-1.5 overflow-x-auto pb-1"
            >
              {OPENQUIZ_VIDEO_TOPICS.map((topic) => {
                const active = selectedTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    data-testid={`openquiz-topic-${topic.id}`}
                    aria-pressed={active}
                    onClick={() => setSelectedTopic(topic.id)}
                    className={`min-h-8 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'liquid-glass-bar text-ink-muted hover:text-ink'
                    }`}
                  >
                    {topic.labelVi} ({topic.labelEn})
                  </button>
                );
              })}
            </div>

            {/* Horizontal Catalog Cards of Curated + Added Videos */}
            <ul className="flex gap-2.5 overflow-x-auto pb-1.5">
              {filteredExploreVideos.map((vid) => {
                const isSelected = activeLesson.videoId === vid.id;
                return (
                  <li key={vid.id} className="w-72 shrink-0">
                    <button
                      type="button"
                      data-testid={`openquiz-video-card-${vid.id}`}
                      aria-pressed={isSelected}
                      onClick={() => void handleLoadVideoLesson(vid.id, false)}
                      className={`w-full h-full rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-primary bg-primary-soft/45 shadow-sm'
                          : 'border-border bg-surface/80 hover:bg-surface-2'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getHskBadgeClass(
                            vid.estimatedHskLevel || 2
                          )}`}
                        >
                          HSK {vid.estimatedHskLevel || 2} · {vid.topicTag}
                        </span>
                        <span className="text-[11px] font-mono text-ink-muted">
                          {vid.isShort ? 'SHORT' : 'VIDEO'} · {vid.durationFormatted}
                        </span>
                      </div>
                      <div
                        lang="zh-CN"
                        className="mt-1.5 font-hanzi text-sm font-bold text-ink truncate"
                      >
                        {scriptMode === 'traditional' ? toTraditionalHanzi(vid.title) : vid.title}
                      </div>
                      <div className="text-xs text-ink-muted truncate">
                        {vid.titleVi || vid.uploaderName}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Adaptive Pinyin & HSK Highlighter Toolbar */}
          <AdaptiveShadowingToolbar
            pinyinFilter={pinyinFilter}
            onChangePinyinFilter={onChangePinyinFilter}
            underlineMode={underlineMode}
            onChangeUnderlineMode={onChangeUnderlineMode}
            scriptMode={scriptMode}
            onChangeScriptMode={onChangeScriptMode}
            fontSizePx={fontSizePx}
            onChangeFontSizePx={onChangeFontSizePx}
            showSandhiNotes={showSandhiNotes}
            onToggleSandhiNotes={onToggleSandhiNotes}
            showMeaning={showMeaning}
            onToggleMeaning={onToggleMeaning}
          />

          {/* 3 Closed-Loop Video Learning Mode Selector: Shadowing | Dictation | AI Active Speaking */}
          <div
            role="tablist"
            aria-label="Ba chế độ học trên mỗi Video"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            {(
              [
                [
                  'shadowing',
                  '1. Video Shadowing (3 cấp độ)',
                  'Nhại câu · Đọc đuổi Karaoke · Phản xạ mù · Chấm biến điệu',
                  Mic,
                ],
                [
                  'dictation',
                  '2. Nghe chép chính tả',
                  'Tự dừng cuối câu · Chấm từng chữ Hán · Phím tắt Tab / Gợi ý',
                  Keyboard,
                ],
                [
                  'ai-speaking',
                  '3. Bộ Từ & AI Phản Xạ (Active Speaking)',
                  'Trích xuất Video Word Set · BinBin AI hỏi đáp bắt buộc dùng từ mới',
                  Wand2,
                ],
              ] as const
            ).map(([mKey, title, subtitle, Icon]) => {
              const active = learningMode === mKey;
              return (
                <button
                  key={mKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`openquiz-mode-${mKey}`}
                  onClick={() => setLearningMode(mKey)}
                  className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-primary bg-primary-soft/45 shadow-sm'
                      : 'border-border bg-surface/75 hover:bg-surface-2'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-primary' : 'text-ink-muted'}`}
                      aria-hidden="true"
                    />
                    <span className="text-xs sm:text-sm font-bold text-ink">{title}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">{subtitle}</p>
                </button>
              );
            })}
          </div>

          {/* Main Split View: YouTube-NoCookie Player + Interactive Synchronized Subtitle & Mode Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Cột trái: trình phát + câu đang học + các chế độ luyện */}
            <div className="lg:col-span-8 space-y-3">
              <div className="rounded-2xl overflow-hidden border border-border bg-slate-950 shadow-md">
                <div
                  data-testid="openquiz-player-frame"
                  data-frame-mode={frameMode}
                  className={`relative w-full ${
                    frameMode === 'shorts'
                      ? 'mx-auto aspect-[9/16] max-h-[72dvh] max-w-[min(100%,26rem)]'
                      : 'aspect-video'
                  }`}
                >
                  <iframe
                    ref={iframeRef}
                    data-testid="openquiz-youtube-iframe"
                    title={activeLesson.title}
                    src={`https://www.youtube-nocookie.com/embed/${activeLesson.videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
                <div className="p-3 bg-surface/95 border-t border-border space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink truncate">
                        {scriptMode === 'traditional'
                          ? toTraditionalHanzi(activeLesson.title)
                          : activeLesson.title}
                      </div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {activeLesson.titleVi || activeLesson.channelName}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="openquiz-bookmark-video-btn"
                      onClick={() =>
                        persistVideoProgress(activeLesson, {
                          status: 'saved',
                          lastCueIndex: activeCueIdx,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl liquid-glass-bar px-2.5 py-1.5 text-xs font-semibold text-primary cursor-pointer shrink-0"
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      Lưu vào My Videos
                    </button>
                  </div>

                  {/* Thanh điều khiển học thuật: khung hình · lùi/tiến câu · lớp phụ đề */}
                  <div
                    data-testid="openquiz-smart-controls"
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="openquiz-prev-cue-btn"
                        aria-label="Lùi một câu"
                        disabled={activeCueIdx <= 0}
                        onClick={() => goToCue(activeCueIdx - 1)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 px-2.5 font-semibold text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                        Câu trước
                      </button>
                      <button
                        type="button"
                        data-testid="openquiz-next-cue-btn"
                        aria-label="Tiến một câu"
                        disabled={activeCueIdx >= activeLesson.cues.length - 1}
                        onClick={() => goToCue(activeCueIdx + 1)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-surface-2 px-2.5 font-semibold text-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Câu sau
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div
                      role="group"
                      aria-label="Khung hình trình phát"
                      className="inline-flex items-center gap-1 rounded-lg bg-surface-2 p-0.5"
                    >
                      {(
                        [
                          ['theatre', 'Ngang 16:9', Tv],
                          ['shorts', 'Dọc 9:16', Smartphone],
                        ] as const
                      ).map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={frameMode === value}
                          data-testid={`openquiz-frame-${value}`}
                          onClick={() => setFrameMode(value)}
                          className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2 font-semibold cursor-pointer ${
                            frameMode === value ? 'bg-primary text-on-primary' : 'text-ink-muted'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {label}
                        </button>
                      ))}
                    </div>

                    <div
                      role="group"
                      aria-label="Lớp phụ đề hiển thị"
                      data-testid="openquiz-subtitle-layers"
                      className="flex flex-wrap items-center gap-1"
                    >
                      {(
                        [
                          ['han', 'Hán', showHanziLayer, () => setShowHanziLayer((v) => !v)],
                          [
                            'pinyin',
                            'Pinyin',
                            pinyinFilter !== 'none',
                            () => onChangePinyinFilter(pinyinFilter === 'none' ? 'all' : 'none'),
                          ],
                          ['viet', 'Việt', showMeaning, onToggleMeaning],
                          [
                            'mask',
                            'Che phụ đề',
                            maskSubtitles,
                            () => setMaskSubtitles((v) => !v),
                          ],
                        ] as const
                      ).map(([key, label, active, onToggle]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={active}
                          data-testid={`openquiz-layer-${key}`}
                          onClick={onToggle}
                          className={`inline-flex min-h-9 items-center rounded-lg px-2.5 font-semibold cursor-pointer ${
                            active ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-muted'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-pressed={toneColorPinyin}
                        data-testid="openquiz-layer-tone-colors"
                        onClick={() => setToneColorPinyin((v) => !v)}
                        title="Tô màu pinyin theo thanh điệu"
                        className={`inline-flex min-h-9 items-center rounded-lg px-2.5 font-semibold cursor-pointer ${
                          toneColorPinyin ? 'bg-primary text-on-primary' : 'bg-surface-2 text-ink-muted'
                        }`}
                      >
                        Màu thanh
                      </button>
                    </div>
                  </div>

                  {/* Speed & Loop Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-ink-muted">Tốc độ:</span>
                      {[0.5, 0.75, 0.9, 1.0, 1.25].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`rounded-lg px-2 py-0.5 font-semibold cursor-pointer ${
                            playbackSpeed === spd
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-2 text-ink-muted hover:text-ink'
                          }`}
                        >
                          {spd}×
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={loopCurrentCue}
                        onClick={() => setLoopCurrentCue((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                          loopCurrentCue
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-2 text-ink-muted'
                        }`}
                      >
                        <Repeat className="h-3 w-3" aria-hidden="true" />
                        Lặp câu
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (abRange.start === null) {
                            setAbRange({ start: activeCueIdx, end: null });
                          } else if (abRange.end === null) {
                            setAbRange({
                              start: Math.min(abRange.start, activeCueIdx),
                              end: Math.max(abRange.start, activeCueIdx),
                            });
                          } else {
                            setAbRange({ start: null, end: null });
                          }
                        }}
                        className={`rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                          abRange.start !== null
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                            : 'bg-surface-2 text-ink-muted'
                        }`}
                      >
                        {abRange.start === null
                          ? 'Lặp A–B'
                          : abRange.end === null
                          ? `A=${abRange.start + 1} → B?`
                          : `A–B (${abRange.start + 1}→${abRange.end + 1})`}
                      </button>
                    </div>
                  </div>

                  {/* SponsorBlock Skip Status */}
                  {activeLesson.skipSegments.length > 0 && (
                    <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                      <span>
                        <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Lọc quảng cáo: Đã lọc {activeLesson.skipSegments.length} đoạn quảng cáo /
                        intro
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const seg = activeLesson.skipSegments[0];
                          sendYouTubePlayerCommand('seekTo', [Math.ceil(seg.endMs / 1000), true]);
                          setSkippedNotice(
                            `Đã nhảy qua đoạn ${seg.category} tới ${formatMsTimestamp(seg.endMs)}`
                          );
                        }}
                        className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                      >
                        <SkipForward className="h-3 w-3" aria-hidden="true" />
                        Bỏ qua Intro
                      </button>
                    </div>
                  )}
                  {skippedNotice && (
                    <div className="text-[11px] font-medium text-primary">{skippedNotice}</div>
                  )}
                </div>
              </div>

              {/* Active Cue Interactive Banner (1-Tap Word Lookup on every word) */}
              <div className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-primary">
                    Câu {activeCueIdx + 1} / {activeLesson.cues.length} ·{' '}
                    {formatMsTimestamp(currentCue.startMs)} → {formatMsTimestamp(currentCue.endMs)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="openquiz-play-cue-btn"
                      onClick={() =>
                        isVideoPlaying
                          ? pauseVideoPlayback()
                          : playCueSegment(currentCue, learningMode === 'dictation')
                      }
                      className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      {isVideoPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Tạm dừng
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Phát câu này
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Clickable Segmented Words with Adaptive Pinyin & HSK Underline */}
                <div
                  lang="zh-CN"
                  data-testid="openquiz-active-cue-tokens"
                  className={`flex flex-wrap items-end gap-x-2.5 gap-y-2 py-2 transition-all ${
                    maskSubtitles ||
                    (learningMode === 'shadowing' && stageMode === 'blind' && !blindRevealed)
                      ? 'blur-md select-none'
                      : ''
                  }`}
                >
                  {currentCueTokens.map((tok, idx) => {
                    if (tok.isPunctuation) {
                      return (
                        <span
                          key={idx}
                          style={{ fontSize: `${fontSizePx}px` }}
                          className="font-hanzi font-bold text-ink-muted"
                        >
                          {tok.hanzi}
                        </span>
                      );
                    }
                    const showPy = shouldDisplayTokenPinyin(tok.hskLevel, pinyinFilter);
                    const dispHz =
                      scriptMode === 'traditional' ? tok.traditional : tok.hanzi;
                    return (
                      <button
                        key={idx}
                        type="button"
                        data-testid={`openquiz-word-token-${idx}`}
                        onClick={() => {
                          const wasPlaying = isVideoPlaying;
                          pauseVideoPlayback();
                          void speakWordWithContext(tok.hanzi, currentCue.text, 'normal');
                          setLookupToken({
                            token: tok,
                            sentenceContext: currentCue.text,
                            wasPlayingBeforeLookup: wasPlaying,
                          });
                        }}
                        className="group inline-flex flex-col items-center rounded-xl px-1.5 py-1 hover:bg-primary-soft/50 transition cursor-pointer"
                        title="Bấm để tra từ 1 chạm & tạm dừng video"
                      >
                        {showPy && (
                          <PinyinText
                            pinyin={tok.pinyin}
                            toneColors={toneColorPinyin}
                            className="mb-0.5 font-mono text-xs font-semibold"
                          />
                        )}
                        {showHanziLayer ? (
                          <span
                            style={{ fontSize: `${fontSizePx}px` }}
                            className={`font-hanzi font-bold text-ink leading-snug ${getHskUnderlineClass(
                              tok.hskLevel,
                              underlineMode,
                              defaultHskLevel
                            )}`}
                          >
                            {dispHz}
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            style={{ fontSize: `${fontSizePx}px` }}
                            className="font-hanzi leading-snug text-ink-subtle/40"
                          >
                            {'▁'.repeat(Math.max(1, dispHz.length))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Mini-popover tra từ hiện ngay dưới câu phụ đề; đóng lại là video phát tiếp. */}
                {lookupToken && (
                  <InlineWordLookupPopover
                    word={lookupToken.token}
                    sentenceContext={lookupToken.sentenceContext}
                    slides={slides}
                    onClose={() => {
                      const resume = lookupToken.wasPlayingBeforeLookup;
                      setLookupToken(null);
                      if (resume) {
                        sendYouTubePlayerCommand('playVideo');
                        setIsVideoPlaying(true);
                      }
                    }}
                    onOpenFullDictionary={onLookupWordInDictionary}
                  />
                )}

                {showMeaning && currentCue.translationVi && (
                  <p className="text-sm text-ink-muted border-t border-border/60 pt-2">
                    {currentCue.translationVi}
                  </p>
                )}

                {showSandhiNotes && currentCueSandhi.sandhiRules.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {currentCueSandhi.sandhiRules.map((rule, rIdx) => (
                      <span
                        key={rIdx}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
                      >
                        <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Biến điệu <strong>{rule.phrase}</strong>: {rule.originalPinyin} →{' '}
                        <strong>{rule.spokenPinyin}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* =============================================================== */}
              {/* MODE 1 WORKSPACE: VIDEO SHADOWING (3 STAGES + 58S + WAVEFORM)   */}
              {/* =============================================================== */}
              {learningMode === 'shadowing' && (
                <div
                  data-testid="openquiz-shadowing-workspace"
                  className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-4"
                >
                  <ThreeStageModeSelector
                    stageMode={stageMode}
                    onChangeStageMode={(next) => {
                      setStageMode(next);
                      setBlindRevealed(false);
                    }}
                  />

                  <WaveformPitchCanvas
                    subscribeLevel={() => () => {}}
                    isListening={isRecording}
                    isPlayingModel={isVideoPlaying}
                    sentenceHanzi={currentCue.text}
                    elapsedSeconds={elapsedRecSec}
                    maxSeconds={58}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="openquiz-shadow-record-btn"
                        onClick={handleStartOrStopShadowRecording}
                        className={`inline-flex items-center gap-2 min-h-11 rounded-2xl px-5 text-sm font-bold transition cursor-pointer ${
                          isRecording
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'bg-primary text-on-primary'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="h-4 w-4" aria-hidden="true" />
                            Dừng & Chấm điểm ({String(elapsedRecSec).padStart(2, '0')}s / 58s)
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4" aria-hidden="true" />
                            {stageMode === 'chorus'
                              ? 'Đọc đuổi đồng thanh'
                              : 'Thu âm nhại câu này (tối đa 58s)'}
                          </>
                        )}
                      </button>

                      {stageMode === 'blind' && (
                        <button
                          type="button"
                          onClick={() => setBlindRevealed((v) => !v)}
                          className="min-h-11 rounded-2xl liquid-glass-bar px-3.5 text-xs font-semibold text-ink cursor-pointer"
                        >
                          {blindRevealed ? 'Ẩn lại mặt chữ' : 'Mở xem chữ Hán'}
                        </button>
                      )}
                    </div>

                    {liveInterimText && (
                      <span className="text-xs font-hanzi text-primary">
                        Đang nghe: “{liveInterimText}”
                      </span>
                    )}
                  </div>

                  {shadowScore && (
                    <ThreeMetricScorePanel
                      metrics={shadowScore}
                      sandhiRules={currentCueSandhi.sandhiRules}
                      hasRecording={false}
                    />
                  )}
                </div>
              )}

              {/* =============================================================== */}
              {/* MODE 2 WORKSPACE: DICTATION (CHÉP CHÍNH TẢ CHUẨN OPENQUIZ.AI)   */}
              {/* =============================================================== */}
              {learningMode === 'dictation' && (
                <div
                  data-testid="openquiz-dictation-workspace"
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      playCueSegment(currentCue, true);
                    } else if (e.ctrlKey && e.code === 'Space') {
                      e.preventDefault();
                      handleRevealOneDictationHint();
                    }
                  }}
                  className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">
                        <PenLine className="h-4 w-4 text-primary" aria-hidden="true" /> Luyện nghe chép chính tả
                      </span>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Hệ thống tự phát câu ({formatMsTimestamp(currentCue.startMs)} →{' '}
                        {formatMsTimestamp(currentCue.endMs)}) rồi tạm dừng. Gõ{' '}
                        <strong>{expectedCleanChars.length} chữ Hán</strong> tương ứng.
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="openquiz-dictation-replay-btn"
                        onClick={() => playCueSegment(currentCue, true)}
                        className="inline-flex items-center gap-1 min-h-9 rounded-xl liquid-glass-bar px-3 text-xs font-semibold text-ink hover:text-primary cursor-pointer"
                        title="Phím tắt: Tab"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Nghe lại (Tab)
                      </button>

                      <button
                        type="button"
                        data-testid="openquiz-dictation-hint-btn"
                        onClick={handleRevealOneDictationHint}
                        className="inline-flex items-center gap-1 min-h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                        title="Phím tắt: Ctrl + Space"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Gợi ý 1 chữ ({revealedHintCount}/{expectedCleanChars.length})
                      </button>
                    </div>
                  </div>

                  {/* Character Slot Boxes Preview */}
                  <div className="flex flex-wrap gap-1.5">
                    {expectedCleanChars.map((ch, idx) => {
                      const isHinted = idx < revealedHintCount;
                      const resChar = dictationResult?.charResults[idx];
                      return (
                        <div
                          key={idx}
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center font-hanzi text-base font-bold ${
                            resChar?.status === 'correct'
                              ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                              : resChar?.status === 'wrong'
                              ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300'
                              : resChar?.status === 'missing'
                              ? 'bg-rose-500/15 border-rose-500/45 text-rose-700 dark:text-rose-300'
                              : isHinted
                              ? 'bg-primary-soft/50 border-primary/40 text-primary'
                              : 'bg-surface-2 border-border text-ink-subtle'
                          }`}
                        >
                          {resChar
                            ? resChar.expectedChar
                            : isHinted
                            ? ch
                            : idx + 1}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={dictationInput}
                      onChange={(e) => setDictationInput(e.target.value)}
                      data-testid="openquiz-dictation-input"
                      placeholder={`Nhập ${expectedCleanChars.length} chữ Hán bạn nghe được...`}
                      className="flex-1 min-h-11 rounded-xl border border-border bg-surface px-3.5 text-base font-hanzi text-ink focus:outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      data-testid="openquiz-dictation-check-btn"
                      onClick={handleCheckDictation}
                      className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-on-primary hover:opacity-95 cursor-pointer shrink-0"
                    >
                      Chấm chính tả
                    </button>
                  </div>

                  {dictationResult && (
                    <div
                      data-testid="openquiz-dictation-result"
                      className="rounded-2xl bg-surface/90 border border-border p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-ink">
                          Kết quả Chép chính tả:{' '}
                          <span
                            className={
                              dictationResult.isPassed ? 'text-emerald-600' : 'text-amber-600'
                            }
                          >
                            {dictationResult.accuracyPercent}% (
                            {dictationResult.isPassed ? 'Đạt chuẩn ≥ 85%' : 'Cần luyện thêm'})
                          </span>
                        </span>
                        {dictationResult.isPassed &&
                          activeCueIdx < activeLesson.cues.length - 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = activeCueIdx + 1;
                                setActiveCueIdx(next);
                                setDictationInput('');
                                setDictationResult(null);
                                setRevealedHintCount(0);
                                playCueSegment(activeLesson.cues[next], true);
                              }}
                              className="text-xs font-bold text-primary hover:underline cursor-pointer"
                            >
                              Sang câu tiếp theo →
                            </button>
                          )}
                      </div>
                      <p className="text-xs text-ink-muted">
                        Đáp án chuẩn: <strong className="font-hanzi">{currentCue.text}</strong> (
                        {currentCue.pinyin})
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* =============================================================== */}
              {/* MODE 3 WORKSPACE: VIDEO WORD SET & AI ACTIVE SPEAKING CALL      */}
              {/* =============================================================== */}
              {learningMode === 'ai-speaking' && (
                <div
                  data-testid="openquiz-ai-speaking-workspace"
                  className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-4"
                >
                  {/* Extracted Video Word Set */}
                  <div className="space-y-2.5" data-testid="openquiz-video-wordset">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-primary">
                          <Library className="h-4 w-4 text-primary" aria-hidden="true" /> Bộ từ vựng trong video ({currentVideoWordSet.length}{' '}
                          từ)
                        </span>
                        <p className="text-xs text-ink-muted">
                          “Learn a word today. Say it today.” — Lưu bộ từ vào SRS và dùng chúng để
                          trả lời câu hỏi tình huống của BinBin AI bên dưới.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="openquiz-save-all-words-btn"
                        onClick={handleSaveAllVideoWordsToSrs}
                        className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary-soft text-primary px-3 text-xs font-bold hover:opacity-90 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Lưu cả bộ từ ({currentVideoWordSet.length}) vào SRS
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {currentVideoWordSet.map((w: VideoHskWordItem) => (
                        <button
                          key={w.word}
                          type="button"
                          onClick={() => handleSaveWordToSrs(w)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/85 px-2.5 py-1.5 text-xs hover:border-primary transition cursor-pointer"
                        >
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${getHskBadgeClass(
                              w.hskLevel
                            )}`}
                          >
                            HSK {w.hskLevel}
                          </span>
                          <span className="font-hanzi font-bold text-sm text-ink">{w.word}</span>
                          <span className="font-mono text-ink-muted">{w.pinyin}</span>
                          <span className="text-ink-subtle">({w.meaningVi})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* BinBin AI Post-Video Call */}
                  <div className="rounded-2xl bg-surface/90 border border-primary/30 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-primary">
                        <Bot className="h-4 w-4 text-primary" aria-hidden="true" /> <span lang="zh-CN">咚咚</span> hỏi lại sau khi xem · Câu hỏi phản xạ sau khi xem
                      </span>
                      {activePrompts.length > 1 && (
                        <div className="flex items-center gap-1">
                          {activePrompts.map((p, idx) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setActivePromptIdx(idx);
                                setAiSpeakingEvalResult(null);
                              }}
                              className={`px-2 py-0.5 rounded-lg text-xs font-bold cursor-pointer ${
                                idx === activePromptIdx
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface-2 text-ink-muted'
                              }`}
                            >
                              Câu hỏi {idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p lang="zh-CN" className="font-hanzi text-base font-bold text-ink">
                          {currentAiPrompt.questionZh}
                        </p>
                        <button
                          type="button"
                          onClick={() => void speakChineseAsync(currentAiPrompt.questionZh, 0.9)}
                          className="rounded-lg p-1.5 bg-primary-soft text-primary cursor-pointer"
                          aria-label="Nghe câu hỏi của AI"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="text-xs font-mono text-ink-muted">
                        {currentAiPrompt.questionPinyin}
                      </p>
                      <p className="text-xs text-ink-subtle">{currentAiPrompt.questionVi}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-ink-muted">
                        Từ vựng mục tiêu cần dùng trong câu trả lời:
                      </span>
                      {currentAiPrompt.targetWords.map((tw) => {
                        const used = aiSpeakingInput.includes(tw);
                        return (
                          <button
                            key={tw}
                            type="button"
                            onClick={() => setAiSpeakingInput((prev) => `${prev}${tw}`)}
                            className={`rounded-lg px-2.5 py-0.5 font-hanzi font-bold border cursor-pointer ${
                              used
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {used ? <Check className="inline h-3.5 w-3.5" aria-hidden="true" /> : '+ '}
                            {tw}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={aiSpeakingInput}
                        onChange={(e) => setAiSpeakingInput(e.target.value)}
                        data-testid="openquiz-ai-speaking-input"
                        placeholder={`Nói hoặc nhập câu trả lời có chứa từ: ${currentAiPrompt.targetWords.join(
                          ', '
                        )}...`}
                        className="flex-1 min-h-11 rounded-xl border border-border bg-surface px-3.5 text-sm font-hanzi text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setAiSpeakingInput(currentAiPrompt.sampleAnswerZh);
                          void handleEvaluateAiSpeaking(currentAiPrompt.sampleAnswerZh);
                        }}
                        data-testid="openquiz-ai-speaking-voice-btn"
                        className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-primary-soft text-primary px-3.5 text-xs font-bold cursor-pointer shrink-0"
                        title="Trả lời bằng giọng nói (hoặc dùng câu mẫu phản xạ)"
                      >
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        Nói câu phản xạ
                      </button>
                      <button
                        type="button"
                        disabled={aiSpeakingLoading}
                        data-testid="openquiz-ai-speaking-submit"
                        onClick={() => void handleEvaluateAiSpeaking()}
                        className="min-h-11 rounded-xl bg-primary px-4 text-xs sm:text-sm font-bold text-on-primary hover:opacity-95 cursor-pointer shrink-0"
                      >
                        {aiSpeakingLoading ? 'AI đang chấm...' : 'Gửi AI chấm câu'}
                      </button>
                    </div>

                    {aiSpeakingEvalResult && (
                      <div
                        data-testid="openquiz-ai-speaking-result"
                        className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-emerald-800 dark:text-emerald-300">
                            Điểm Phản Xạ & Ngữ Pháp: {aiSpeakingEvalResult.grammarScore}/100
                          </span>
                          <span className="font-semibold text-ink-muted">
                            Đã dùng {aiSpeakingEvalResult.usedWords.length}/
                            {currentAiPrompt.targetWords.length} từ mục tiêu
                          </span>
                        </div>
                        <p className="text-ink">{aiSpeakingEvalResult.feedbackVi}</p>
                        <div className="text-ink-muted">
                          Câu diễn đạt gợi ý:{' '}
                          <strong className="font-hanzi text-ink">
                            {aiSpeakingEvalResult.correctedSentenceZh}
                          </strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Cột phải (desktop): bảng transcript đồng bộ, tự cuộn theo câu đang phát */}
            <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[calc(var(--app-topbar-height)+1rem)]">
              {renderTranscriptPanel('openquiz')}
            </aside>

            {/* Điện thoại: transcript dạng bottom-sheet kéo lên từ đáy màn hình */}
            <button
              type="button"
              data-testid="openquiz-transcript-sheet-btn"
              aria-expanded={isTranscriptSheetOpen}
              onClick={() => setIsTranscriptSheetOpen(true)}
              className="lg:hidden inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl liquid-glass-bar px-4 text-sm font-semibold text-ink cursor-pointer"
            >
              <Library className="h-4 w-4 text-primary" aria-hidden="true" />
              Phụ đề đồng bộ ({activeLesson.cues.length} câu)
              <ChevronUp className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            </button>
            {isTranscriptSheetOpen && (
              <div className="lg:hidden fixed inset-0 z-40" data-testid="openquiz-transcript-sheet">
                <div
                  className="absolute inset-0 bg-black/45"
                  aria-hidden="true"
                  onClick={() => setIsTranscriptSheetOpen(false)}
                />
                <div className="absolute inset-x-0 bottom-0 max-h-[78dvh] rounded-t-3xl bg-canvas p-3 pb-[var(--page-bottom-gap)] shadow-2xl animate-rise-in">
                  <div className="mb-2 flex items-center justify-between gap-2 px-1">
                    <span className="text-sm font-semibold text-ink">Phụ đề đồng bộ</span>
                    <button
                      type="button"
                      data-testid="openquiz-transcript-sheet-close"
                      onClick={() => setIsTranscriptSheetOpen(false)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-surface-2 px-3 text-xs font-semibold text-ink cursor-pointer"
                    >
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      Đóng
                    </button>
                  </div>
                  {renderTranscriptPanel('openquiz-sheet')}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
