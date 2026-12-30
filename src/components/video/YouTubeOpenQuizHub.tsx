import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { placeAnchoredPopover, type PopoverPlacement } from '../../utils/anchoredPopover';
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  HelpCircle,
  Keyboard,
  Library,
  Link2,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  PenLine,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import { ProgressiveImage } from '../ProgressiveImage';
import { recordStudyActivity } from '../../utils/hskStudyHelpers';
import { quickAddWordToPersonalFlashcards } from '../../utils/unifiedVocab';
import { recordDailyQuestProgress } from '../../utils/storageService';
import { getAuthBearerHeaders } from '../../utils/chineseEngine';
import { executeOptimizedGeminiCall, fetchWithGeminiRetryBackoff } from '../../utils/geminiClientOptimizer';
import { getContextualPinyin, speakWordWithContext } from '../../utils/polyphonicTts';
import {
  cancelChineseSpeech,
  describeSpeechFailure,
  getPreferredSpeechRate,
  getSpeechGeneration,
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
  shouldDisplayTokenPinyin,
  type ThreeMetricShadowScore,
  tokenizeShadowSentenceWithHsk,
  type TokenizedShadowWord,
  toTraditionalHanzi,
  UNKNOWN_WORD_MEANING_VI,
} from '../../utils/shadowingAdvancedEngine';
import { pinyin } from 'pinyin-pro';
import {
  buildCuesFromCustomTranscript,
  buildSocialVideoLessonFallback,
  buildYouTubeVideoLesson,
  CURATED_OPENQUIZ_LESSONS,
  CURATED_OPENQUIZ_VIDEOS,
  type DictationCheckSummary,
  distributeCueTimestamps,
  enrichSubtitleCuesLocally,
  evaluateChineseDictation,
  extractVideoWordSet,
  generateSentencePinyinWithPinyinPro,
  isPlaceholderOrMissingTranslationVi,
  OPENQUIZ_VIDEO_TOPICS,
  type OpenQuizTopicId,
  type ParsedSubtitleCue,
  parseVideoUrl,
  type VideoHskWordItem,
  type VideoLessonPayload,
  type YouTubeVideoItem,
  YouTubeDiscoveryService,
} from '../../utils/don_don_hsk_youtube_openquiz_engine';
import { mergeServerCuesKeepingRealVietnamese, realCueVietnamese } from '../../utils/realCueVietnamese';
import {
  InlineWordLookupPopover,
  ThreeMetricScorePanel,
  WaveformPitchCanvas,
} from '../shadowing/ShadowingSubcomponents';
import { PinyinText } from '../lesson/LessonWordHero';
import { currentFirebaseUid, loadFirebase } from '../../firebaseClient';
import type { UserVideoLibraryDoc } from '../../firebase';

import { platformNames, type VideoPlatform } from '../../utils/videoLinks';

type VideoRecord = UserVideoLibraryDoc & { socialUrl?: string; transcript?: string };
const COVER = '/illustrations/learning-connections.webp';
const sourceHints = {
  douyin: '抖音 · Chọn Chia sẻ → Sao chép liên kết, rồi dán cả mô tả và link.',
  xiaohongshu: '小红书 · Sao chép liên kết của bài đăng hoặc video, kèm phần chữ muốn học.',
  youtube: 'Dán liên kết video hoặc Shorts để luyện theo phụ đề.',
};
const STORAGE_KEY_VIDEO_LIBRARY = 'hanu_openquiz_video_library_v1';

const PASTE_HINT =
  'Bấm "Nhập/dán lời thoại" để dán lời gốc (tiếng Trung, tiếng Việt, tiếng Anh hoặc LRC); app sẽ chia câu, dịch sang tiếng Trung và tạo pinyin.';

/** Lý do không tự tạo được phụ đề, kèm cách xử lý. */
function manualTranscriptNotice(reason: VideoLessonPayload['manualTranscriptReason']): string {
  if (reason === 'too_long') {
    return `Video không có phụ đề và dài hơn 10 phút, nên hệ thống không tự chép lời. ${PASTE_HINT}`;
  }
  if (reason === 'ai_unavailable') {
    return `Video không có phụ đề, và tính năng tự chép lời tạm chưa sẵn sàng lúc này. ${PASTE_HINT}`;
  }
  if (reason === 'ai_failed') {
    return `Video không có phụ đề và chưa thể nhận diện giọng nói từ video này (video riêng tư, giới hạn độ tuổi hoặc không có lời thoại rõ). Thử lại sau ít phút, hoặc: ${PASTE_HINT}`;
  }
  return `Video này chưa có phụ đề. ${PASTE_HINT}`;
}

export type OpenQuizHubTab = 'explore' | 'shorts' | 'saved';
export type VideoLearningMode = 'shadowing' | 'dictation' | 'wordset';

export interface VideoReturnMeta {
  itemId?: string;
  timestamp?: number;
  sentenceIndex?: number;
}

interface YouTubeOpenQuizHubProps {
  slides: VocabSlide[];
  defaultHskLevel: 1 | 2 | 3 | 4 | 5 | 6;
  pinyinFilter: PinyinDisplayFilter;
  onChangePinyinFilter: (next: PinyinDisplayFilter) => void;
  underlineMode: HskUnderlineMode;
  scriptMode: ChineseScriptMode;
  fontSizePx: number;
  showSandhiNotes: boolean;
  showMeaning: boolean;
  onToggleMeaning: () => void;
  onAddSlides?: (newSlides: VocabSlide[]) => void;
  onPracticeWriting?: (hanzi: string, context?: VideoReturnMeta) => void;
  onLookupWordInDictionary?: (word: string, context?: VideoReturnMeta) => void;
  embeddedLookup?: boolean;
  onTranslateCue?: (text: string) => void;
  initialVideoUrlOrId?: string | null;
  initialTimestampSec?: number | null;
  initialCueIndex?: number | null;
  initialHubTab?: OpenQuizHubTab;
}

function loadLocalVideoLibrary(key: string): Record<string, VideoRecord> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalVideoLibrary(key: string, map: Record<string, VideoRecord>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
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
  scriptMode,
  fontSizePx,
  showSandhiNotes,
  showMeaning,
  onToggleMeaning,
  onAddSlides,
  onPracticeWriting,
  onLookupWordInDictionary,
  embeddedLookup = false,
  onTranslateCue,
  initialVideoUrlOrId,
  initialTimestampSec,
  initialCueIndex,
  initialHubTab,
}) => {
  // Navigation sub-tabs: Explore | Shorts Feed | Practicing | My Videos
  const [hubTab, setHubTab] = useState<OpenQuizHubTab>(initialHubTab || 'explore');
  const [selectedTopic, setSelectedTopic] = useState<OpenQuizTopicId>('All');
  const [selectedHskFilter, setSelectedHskFilter] = useState<'all' | 1 | 2 | 3 | 4 | 5 | 6>('all');
  const [refreshSeed, setRefreshSeed] = useState<number>(0);
  const [feedLoading, setFeedLoading] = useState<boolean>(false);
  const [customAddedVideos, setCustomAddedVideos] = useState<YouTubeVideoItem[]>([]);
  const [videoCatalog, setVideoCatalog] = useState<YouTubeVideoItem[]>(CURATED_OPENQUIZ_VIDEOS);
  const [owner, setOwner] = useState(currentFirebaseUid);
  const libraryKey = owner ? STORAGE_KEY_VIDEO_LIBRARY + ':' + owner : STORAGE_KEY_VIDEO_LIBRARY;
  const [libraryMap, setLibraryMap] = useState<Record<string, VideoRecord>>(() => loadLocalVideoLibrary(libraryKey));
  const [source, setSource] = useState<VideoPlatform>('douyin');
  const [manualInput, setManualInput] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [showCatalog, setShowCatalog] = useState(!initialVideoUrlOrId);
  const playerContainer = useRef<HTMLDivElement>(null);
  // "+ Add Video" bar state (YouTube / Shorts / Douyin / Xiaohongshu)
  const [addUrlInput, setAddUrlInput] = useState('');
  const [addVideoLoading, setAddVideoLoading] = useState(false);
  const [addVideoError, setAddVideoError] = useState<string | null>(null);
  const [addVideoNotice, setAddVideoNotice] = useState<string | null>(null);

  // Inline custom transcript editor for Douyin / Xiaohongshu / YouTube without CC
  const [showCustomTranscriptEditor, setShowCustomTranscriptEditor] = useState(false);
  const [customTranscriptDraft, setCustomTranscriptDraft] = useState('');

  // Active video lesson & learning mode (Shadowing | Dictation | AI Speaking)
  const [activeLesson, setActiveLesson] = useState<VideoLessonPayload>(
    () => CURATED_OPENQUIZ_LESSONS['9bZkp7q19f0'] || Object.values(CURATED_OPENQUIZ_LESSONS)[0]
  );
  const [openingLink, setOpeningLink] = useState(embeddedLookup);
  const social = activeLesson.platform === 'douyin' || activeLesson.platform === 'xiaohongshu';
  const [learningMode, setLearningMode] = useState<VideoLearningMode>('shadowing');
  const [activeCueIdx, setActiveCueIdx] = useState(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(getPreferredSpeechRate);
  const [modelVoice, setModelVoice] = useState(false);
  const playingModel = useRef(false);
  const cueTimer = useRef<number | undefined>(undefined);
  // 4 lớp hiển thị phụ đề bật/tắt độc lập & đồng bộ: Chữ Hán · Pinyin · Tiếng Việt · Che phụ đề
  const [showHanziLayer, setShowHanziLayer] = useState(true);
  const [maskSubtitles, setMaskSubtitles] = useState(false);
  // Bảng transcript dạng bottom-sheet trên điện thoại.
  const [isTranscriptSheetOpen, setIsTranscriptSheetOpen] = useState(false);
  const transcriptListRef = useRef<HTMLDivElement | null>(null);
  const [loopCurrentCue, setLoopCurrentCue] = useState(false);
  const [skippedNotice, setSkippedNotice] = useState<string | null>(null);
  const currentPlayMsRef = useRef<number>(0);
  const [currentPlayMs, setCurrentPlayMs] = useState<number>(0);

  // 1-Tap Inline Word Lookup Popover state
  const [lookupToken, setLookupToken] = useState<{
    token: TokenizedShadowWord;
    sentenceContext: string;
    wasPlayingBeforeLookup: boolean;
    /** Chỉ số từ trong câu phụ đề chính, để neo ô tra từ ngay dưới từ đó. */
    tokenIdx?: number;
  } | null>(null);
  // Khung chứa phụ đề chính + ô tra từ; vị trí ô tính theo từ được chạm.
  const cueAreaRef = useRef<HTMLDivElement | null>(null);
  const [lookupPlacement, setLookupPlacement] = useState<PopoverPlacement | null>(null);
  const lookupTokenIdx = lookupToken?.tokenIdx;
  useLayoutEffect(() => {
    if (lookupTokenIdx === undefined) {
      setLookupPlacement(null);
      return;
    }
    const measure = () => {
      const area = cueAreaRef.current;
      const btn = area?.querySelector<HTMLElement>(`[data-testid="openquiz-word-token-${lookupTokenIdx}"]`);
      if (!area || !btn) {
        setLookupPlacement(null);
        return;
      }
      const a = area.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      setLookupPlacement(
        placeAnchoredPopover({ left: b.left - a.left, width: b.width, bottom: b.bottom - a.top }, a.width)
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [lookupTokenIdx]);
  const [savedToastWord, setSavedToastWord] = useState<string | null>(null);

  // Mode 1: Video Shadowing state
  const [shadowNotice, setShadowNotice] = useState<string | null>(null);
  const [toneOpen, setToneOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedRecSec, setElapsedRecSec] = useState(0);
  const [liveInterimText, setLiveInterimText] = useState('');
  const [shadowScore, setShadowScore] = useState<ThreeMetricShadowScore | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);
  const recTimerRef = useRef<number | null>(null);

  // Mode 2: Dictation & Cloze (Điền từ khuyết) state
  const [dictationInput, setDictationInput] = useState('');
  const [dictationResult, setDictationResult] = useState<DictationCheckSummary | null>(null);
  const [revealedHintCount, setRevealedHintCount] = useState(0);
  const [clozeSelectedWord, setClozeSelectedWord] = useState<string | null>(null);

  // Mode 3: Word Set & AI Active Speaking state
  const shortsList = useMemo(
    () => videoCatalog.filter((v) => v.isShort && !!CURATED_OPENQUIZ_LESSONS[v.id]),
    [videoCatalog]
  );
  const [activeShortIdx, setActiveShortIdx] = useState(0);
  const [shortCueIdx, setShortCueIdx] = useState(0);
  const [shortDictationInput, setShortDictationInput] = useState('');
  const [shortDictationResult, setShortDictationResult] =
    useState<DictationCheckSummary | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);


  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void loadFirebase().then(fb => {
      if (!disposed) unsubscribe = fb.onAuthStateChanged(fb.auth, user => setOwner(user?.uid || null));
    }).catch(() => {});
    return () => { disposed = true; unsubscribe?.(); };
  }, []);
  useEffect(() => {
    setLibraryMap(loadLocalVideoLibrary(libraryKey));
    if (!owner) return;
    let cancelled = false;
    void loadFirebase()
      .then((fb) => fb.fetchUserVideoLibraryFirestore())
      .then((remoteItems) => {
        if (cancelled || remoteItems.length === 0) return;
        setLibraryMap((prev) => {
          const next = { ...prev };
          for (const item of remoteItems) {
            if (!/^(dy|xhs)_/.test(item.videoId)) next[item.videoId] = item;
          }
          saveLocalVideoLibrary(libraryKey, next);
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [owner, libraryKey]);

  // Tự động tải danh sách đề xuất video theo chủ đề & cấp độ HSK (kèm hỗ trợ nút "Làm mới đề xuất")
  useEffect(() => {
    let cancelled = false;
    const fetchRecommendedFeed = async () => {
      setFeedLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('topic', selectedTopic);
        if (selectedHskFilter !== 'all') {
          params.set('hskLevel', String(selectedHskFilter));
        }
        if (refreshSeed > 0) {
          params.set('refresh', String(refreshSeed));
          params.set('liveSearch', 'true');
        }
        const authHeaders = await getAuthBearerHeaders();
        const res = await fetch(`/api/youtube/feed?${params.toString()}`, {
          headers: authHeaders,
        });
        if (!res.ok) throw new Error('feed_fetch_failed');
        const data = (await res.json()) as { items?: YouTubeVideoItem[] };
        if (!cancelled && Array.isArray(data?.items) && data.items.length > 0) {
          const seen = new Set<string>();
          const merged: YouTubeVideoItem[] = [];
          for (const item of [...customAddedVideos, ...data.items]) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            merged.push(item);
          }
          setVideoCatalog(merged);
          return;
        }
      } catch {
        // Fallback deterministically to local curated videos when offline
      } finally {
        if (!cancelled) {
          setFeedLoading(false);
        }
      }

      if (!cancelled) {
        const basePool = [...customAddedVideos, ...CURATED_OPENQUIZ_VIDEOS];
        const rotated =
          refreshSeed > 0 && basePool.length > 1
            ? [
                ...basePool.slice(refreshSeed % basePool.length),
                ...basePool.slice(0, refreshSeed % basePool.length),
              ]
            : basePool;
        setVideoCatalog(rotated);
      }
    };

    void fetchRecommendedFeed();
    return () => {
      cancelled = true;
    };
  }, [selectedTopic, selectedHskFilter, refreshSeed, customAddedVideos]);

  const persistVideoProgress = (
    lesson: VideoLessonPayload,
    updates: Partial<UserVideoLibraryDoc>,
    transcript?: string
  ) => {
    setLibraryMap((prev) => {
      const existing = prev[lesson.videoId];
      const isSocial = lesson.platform === 'douyin' || lesson.platform === 'xiaohongshu';
      const record: VideoRecord = {
        ...(isSocial ? {
          socialUrl: lesson.sourceUrl,
          transcript: (transcript ?? existing?.transcript ?? lesson.cues.map(c => c.text).join('\n')).slice(0, 10000),
        } : {}),
        videoId: lesson.videoId,
        title: lesson.title,
        channelName: lesson.channelName,
        thumbnail: isSocial ? COVER : lesson.thumbnailUrl ||
          `https://i.ytimg.com/vi/${lesson.videoId}/hqdefault.jpg`,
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
      saveLocalVideoLibrary(libraryKey, next);
      if (owner && !isSocial && owner === currentFirebaseUid()) {
        void loadFirebase()
          .then((fb) => fb.auth.currentUser?.uid === owner ? fb.upsertUserVideoLibraryFirestore(record) : undefined)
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
      // Chưa có phụ đề: để trống, không hiện câu mẫu không liên quan đến video.
      text: '',
      pinyin: '',
      translationVi: '',
    };

  const currentVideoWordSet = useMemo(
    () => extractVideoWordSet(activeLesson.cues),
    [activeLesson]
  );

  // Chỉ hiện nghĩa tiếng Việt thật (AI hoặc phụ đề gốc). Bản ghép từng từ cục bộ như "Tôi bạn."
  // gây hiểu sai, nên khi chưa có bản dịch thật thì để trống.
  const missingVietnameseCount = activeLesson.cues.filter((c) => !realCueVietnamese(c)).length;

  // "Từ vựng đáng chú ý": từ HSK khó nhất trong video, kèm câu xuất hiện đầu tiên để tua tới.
  const notableVideoWords = useMemo(() => {
    const cues = activeLesson.cues;
    return currentVideoWordSet
      .map((item) => ({ item, cueIdx: cues.findIndex((c) => (c.text || '').includes(item.word)) }))
      .filter(
        (entry) =>
          entry.cueIdx >= 0 &&
          Boolean(entry.item.meaningVi) &&
          entry.item.meaningVi !== UNKNOWN_WORD_MEANING_VI &&
          !/ngữ cảnh/i.test(entry.item.meaningVi) &&
          (Array.from(entry.item.word).length >= 2 || entry.item.hskLevel >= 3)
      )
      .sort((a, b) => b.item.hskLevel - a.item.hskLevel || a.cueIdx - b.cueIdx)
      .slice(0, 8)
      .sort((a, b) => a.cueIdx - b.cueIdx);
  }, [currentVideoWordSet, activeLesson]);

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
      win.postMessage(
        JSON.stringify({
          event: 'listening',
          id: 1,
          channel: 'widget',
        }),
        '*'
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  };

  // Tính toán vị trí từ đang đọc (Karaoke word-by-word highlight) theo tiến độ thời gian thực trong câu
  const activeKaraokeTokenIdx = useMemo(() => {
    const nonPunctIndices = currentCueTokens
      .map((t, idx) => (t.isPunctuation ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (nonPunctIndices.length === 0) return -1;
    const cueDur = Math.max(400, currentCue.endMs - currentCue.startMs);
    const relMs = Math.max(0, Math.min(cueDur - 1, currentPlayMs - currentCue.startMs));
    const ratio = relMs / cueDur;
    const pickedPos = Math.min(
      nonPunctIndices.length - 1,
      Math.floor(ratio * nonPunctIndices.length)
    );
    return nonPunctIndices[pickedPos] ?? nonPunctIndices[0];
  }, [currentCueTokens, currentCue.startMs, currentCue.endMs, currentPlayMs]);

  // Bài tập Điền từ khuyết (Cloze Practice — phong cách Trancy & OpenQuiz Video) cho câu hiện tại
  const currentCueCloze = useMemo(() => {
    const candidates = currentCueTokens
      .map((tok, idx) => ({ tok, idx }))
      .filter(({ tok }) => !tok.isPunctuation && tok.hanzi.trim().length >= 1);
    if (candidates.length === 0) return null;
    // Ưu tiên từ ghép >= 2 chữ Hán hoặc cấp HSK cao nhất trong câu
    const sorted = [...candidates].sort((a, b) => {
      const lenDiff = Array.from(b.tok.hanzi).length - Array.from(a.tok.hanzi).length;
      if (lenDiff !== 0) return lenDiff;
      return b.tok.hskLevel - a.tok.hskLevel;
    });
    const target = sorted[0];
    const distractorPool = [
      ...currentVideoWordSet.map((w) => w.word),
      '学习',
      '朋友',
      '生活',
      '非常',
      '喜欢',
      '音乐',
    ].filter((w) => w && w !== target.tok.hanzi);
    const uniqueDistractors = Array.from(new Set(distractorPool)).slice(0, 3);
    const rawOptions = [target.tok.hanzi, ...uniqueDistractors];
    // Sắp xếp ổn định theo mã ký tự để không bị nhảy thứ tự khi re-render
    const options = rawOptions.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    return {
      targetTokenIdx: target.idx,
      targetWord: target.tok.hanzi,
      targetPinyin: target.tok.pinyin,
      targetMeaningVi: target.tok.meaningVi,
      options,
    };
  }, [currentCueTokens, currentVideoWordSet]);

  // Đồng bộ thời gian thực mỗi 150ms (real-time highlight & duration sync) khi phát video qua YouTube IFrame
  useEffect(() => {
    const handleYouTubeMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || event.origin !== 'https://www.youtube-nocookie.com' || typeof event.data !== 'string') return;
      try {
        const data = JSON.parse(event.data);
        if (data?.event === 'infoDelivery' && data?.info) {
          // The embedded player can report its old position after pause.
          if (playingModel.current) {
            // If the learner presses play inside the iframe, yield to it.
            if (data.info.playerState !== 1) return;
            playingModel.current = false;
            playGeneration.current++;
            cancelChineseSpeech();
          }
          if (typeof data.info.playerState === 'number') {
            if (data.info.playerState === 1) {
              setIsVideoPlaying(true);
            } else if (data.info.playerState === 2 || data.info.playerState === 0) {
              window.clearTimeout(cueTimer.current);
              setIsVideoPlaying(false);
            }
          }
          // Tự động cập nhật tổng thời lượng thật (getDuration) từ trình phát YouTube và giãn khớp mốc thời gian
          if (
            typeof data.info.duration === 'number' &&
            Number.isFinite(data.info.duration) &&
            data.info.duration > 4
          ) {
            const realDurationSec = Math.round(data.info.duration);
            setActiveLesson((prev) => {
              if (Math.abs((prev.durationSec || 0) - realDurationSec) <= 3) return prev;
              const rescaledCues = prev.isAiGeneratedScript
                ? enrichSubtitleCuesLocally(distributeCueTimestamps(prev.cues, realDurationSec))
                : prev.cues;
              return {
                ...prev,
                durationSec: realDurationSec,
                cues: rescaledCues,
              };
            });
          }
          if (typeof data.info.currentTime === 'number' && Number.isFinite(data.info.currentTime)) {
            const nowMs = Math.round(data.info.currentTime * 1000);
            currentPlayMsRef.current = nowMs;
            setCurrentPlayMs(nowMs);
            const matchedIdx = activeLesson.cues.findIndex(
              (c) => nowMs >= c.startMs && nowMs < c.endMs
            );
            if (matchedIdx !== -1) {
              setActiveCueIdx((prev) => (prev === matchedIdx ? prev : matchedIdx));
            }
          }
        }
      } catch {
        // Ignore non-JSON messages
      }
    };

    window.addEventListener('message', handleYouTubeMessage);
    return () => window.removeEventListener('message', handleYouTubeMessage);
  }, [activeLesson.cues]);

  // Bộ đếm thời gian thực mỗi 150ms để tự động nhảy câu, cuộn transcript và highlight Karaoke từng từ
  useEffect(() => {
    if (!isVideoPlaying || learningMode === 'dictation' || playingModel.current) return;
    const stepMs = 150;
    const timer = window.setInterval(() => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
          '*'
        );
      } catch {
        // ignore cross-origin postMessage errors
      }
      const totalMs = Math.max(
        activeLesson.durationSec * 1000,
        activeLesson.cues[activeLesson.cues.length - 1]?.endMs || 30000
      );
      const nextMs = currentPlayMsRef.current + Math.round(stepMs * playbackSpeed);
      if (nextMs >= totalMs) {
        if (loopCurrentCue) {
          const cur = activeLesson.cues[activeCueIdx];
          const resetMs = cur ? cur.startMs : 0;
          currentPlayMsRef.current = resetMs;
          setCurrentPlayMs(resetMs);
        } else {
          currentPlayMsRef.current = 0;
          setCurrentPlayMs(0);
        }
        return;
      }
      currentPlayMsRef.current = nextMs;
      setCurrentPlayMs(nextMs);
      if (!loopCurrentCue) {
        const matchedIdx = activeLesson.cues.findIndex(
          (c) => nextMs >= c.startMs && nextMs < c.endMs
        );
        if (matchedIdx !== -1) {
          setActiveCueIdx((prev) => (prev === matchedIdx ? prev : matchedIdx));
        }
      }
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [
    isVideoPlaying,
    learningMode,
    playbackSpeed,
    loopCurrentCue,
    activeCueIdx,
    activeLesson.durationSec,
    activeLesson.cues,
  ]);


  const playGeneration = useRef(0);
  useEffect(() => () => {
    playGeneration.current++;
    window.clearTimeout(cueTimer.current);
    cancelChineseSpeech();
  }, []);
  const pauseVideoPlayback = () => {
    window.clearTimeout(cueTimer.current);
    playingModel.current = false;
    setIsVideoPlaying(false);
    playGeneration.current++;
    cancelChineseSpeech();
    sendYouTubePlayerCommand('pauseVideo');
  };

  const playCueSegment = (cue: ParsedSubtitleCue, autoPauseForDictation = false) => {
    if (!cue?.text?.trim() || isRecording) return;
    window.clearTimeout(cueTimer.current);
    const generation = ++playGeneration.current;
    cancelChineseSpeech();
    currentPlayMsRef.current = cue.startMs;
    setCurrentPlayMs(cue.startMs);
    setIsVideoPlaying(true);

    const useModel = modelVoice || social;
    playingModel.current = useModel;
    setSkippedNotice(null);
    if (!useModel) {
      const sponsor = activeLesson.skipSegments.find(
        seg => cue.startMs >= seg.startMs && cue.startMs < seg.endMs
      );
      const start = sponsor?.endMs ?? cue.startMs;
      if (sponsor) setSkippedNotice(`Đã bỏ qua đoạn ${sponsor.category} đến ${formatMsTimestamp(start)}.`);
      // Native audio and synthesized Mandarin must never play together.
      sendYouTubePlayerCommand('seekTo', [start / 1000, true]);
      sendYouTubePlayerCommand('setPlaybackRate', [playbackSpeed]);
      sendYouTubePlayerCommand('playVideo');
      if (autoPauseForDictation || loopCurrentCue) {
        cueTimer.current = window.setTimeout(() => {
          if (generation !== playGeneration.current) return;
          if (autoPauseForDictation || start >= cue.endMs) pauseVideoPlayback();
          else playCueSegment(cue);
        }, Math.max(350, (cue.endMs - start) / playbackSpeed));
      }
      return;
    }

    sendYouTubePlayerCommand('pauseVideo');
    const playback = speakChineseAsync(cue.text, playbackSpeed, {
      onStart: durationMs => {
        if (generation !== playGeneration.current) return;
        const start = performance.now();
        const duration = durationMs || estimateChineseSpeechMs(cue.text, playbackSpeed);
        const tick = () => {
          if (generation !== playGeneration.current || !playingModel.current) return;
          const progress = Math.min(1, (performance.now() - start) / duration);
          currentPlayMsRef.current = cue.startMs + progress * (cue.endMs - cue.startMs);
          setCurrentPlayMs(currentPlayMsRef.current);
          if (progress < 1) cueTimer.current = window.setTimeout(tick, 150);
        };
        tick();
      },
      onUnavailable: () => {
        if (generation !== playGeneration.current) return;
        pauseVideoPlayback();
        setSkippedNotice('Chưa phát được giọng mẫu. Hãy cài giọng Phổ thông hoặc nghe video gốc.');
      },
    });
    const request = getSpeechGeneration();
    void playback.then(() => {
      if (generation !== playGeneration.current) return;
      playingModel.current = false;
      if (request === getSpeechGeneration() && loopCurrentCue && !autoPauseForDictation) {
        playCueSegment(cue);
      } else {
        setIsVideoPlaying(false);
      }
    });
  };

  // Load any YouTube, Shorts, Douyin (抖音), or Xiaohongshu (小红书) video by URL, share text, or ID
  const loadReqIdRef = useRef(0);
  const handleLoadVideoLesson = async (
    rawUrlOrId: string,
    markSaved = false,
    customTranscriptOverride?: string
  ) => {
    const saved = libraryMap[rawUrlOrId];
    if (saved?.socialUrl || (/^(dy|xhs)_/.test(rawUrlOrId) && (saved || rawUrlOrId.length !== 11))) {
      const stored = parseVideoUrl(saved?.socialUrl || '');
      if (!stored || stored.platform === 'youtube' || stored.videoId !== rawUrlOrId) {
        setAddVideoError('Bài cũ chưa lưu liên kết trên máy này. Hãy dán lại liên kết gốc.');
        return;
      }
      rawUrlOrId = stored.normalizedUrl;
      customTranscriptOverride = saved.transcript;
    }
    const parsed = parseVideoUrl(rawUrlOrId);
    if (!parsed) {
      setAddVideoError(
        'Vui lòng dán đúng link YouTube, Shorts, Douyin (v.douyin.com / douyin.com) hoặc Xiaohongshu (xiaohongshu.com / xhslink.com).'
      );
      return;
    }

    setSource(parsed.platform);
    setHubTab('explore');
    setShowCatalog(parsed.platform === 'youtube');
    setShowCustomTranscriptEditor(false);
    setManualInput('');
    setShowManual(false);
    const reqId = ++loadReqIdRef.current;
    setAddVideoError(null);
    setAddVideoNotice(null);
    setAddVideoLoading(true);
    pauseVideoPlayback();

    const targetHsk =
      selectedHskFilter === 'all' ? defaultHskLevel : selectedHskFilter;
    const targetTopic =
      selectedTopic === 'All' ? 'Education' : selectedTopic;

    // Hiển thị tức thì khung phát và phụ đề sơ bộ từ link/caption trong khi chờ server/AI làm giàu
    const optimisticLesson: VideoLessonPayload =
      parsed.platform === 'youtube' &&
      !customTranscriptOverride &&
      CURATED_OPENQUIZ_LESSONS[parsed.videoId]
        ? {
            ...CURATED_OPENQUIZ_LESSONS[parsed.videoId],
            platform: 'youtube',
            sourceUrl: `https://www.youtube.com/watch?v=${parsed.videoId}`,
            thumbnailUrl: `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`,
          }
        : buildSocialVideoLessonFallback({
            platform: parsed.platform,
            videoId: parsed.videoId,
            sourceUrl: parsed.normalizedUrl,
            title: parsed.extractedCaptionText,
            description: parsed.extractedCaptionText,
            customTranscriptText: customTranscriptOverride,
            hskLevel: targetHsk,
            topicTag: targetTopic,
          });

    currentPlayMsRef.current = 0;
    setActiveLesson(optimisticLesson);
    setActiveCueIdx(0);
    setShadowScore(null);
    setDictationInput('');
    setDictationResult(null);
    setRevealedHintCount(0);
    setSkippedNotice(null);
    setCustomTranscriptDraft(optimisticLesson.cues.map((c) => c.text).join('\n'));
    if (markSaved) {
      setAddUrlInput('');
    }

    try {
      let loadedLesson: VideoLessonPayload | null = null;
      let cameFromServer = false;

      if (parsed.platform !== 'youtube' && (customTranscriptOverride || parsed.extractedCaptionText)) {
        loadedLesson = optimisticLesson;
      } else if (parsed.platform !== 'youtube') {
        try {
          const authHeaders = await getAuthBearerHeaders();
          const res = await fetch('/api/video/extract-social', {
            method: 'POST', signal: AbortSignal.timeout(8500),
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders,
            },
            body: JSON.stringify({
              rawInput: rawUrlOrId,
              url: parsed.normalizedUrl,
              customTranscriptText: customTranscriptOverride,
              hskLevel: targetHsk,
              topicTag: targetTopic,
            }),
          });
          if (res.ok) {
            loadedLesson = (await res.json()) as VideoLessonPayload;
            cameFromServer = true;
          }
        } catch {
          // Offline / network fallback handled below
        }

        if (!loadedLesson) {
          loadedLesson = optimisticLesson;
        }
      } else {
        // YouTube / Shorts
        const extractedId = parsed.videoId;
        if (!customTranscriptOverride && CURATED_OPENQUIZ_LESSONS[extractedId]) {
          loadedLesson = optimisticLesson;
          cameFromServer = true;
        } else {
          try {
            loadedLesson = await executeOptimizedGeminiCall<VideoLessonPayload | null>(
              `yt_lesson:${extractedId}:${customTranscriptOverride ? 'custom' : 'default'}`,
              async () => {
                const authHeaders = await getAuthBearerHeaders();
                const q = new URLSearchParams({
                  urlOrId: rawUrlOrId,
                  hskLevel: String(targetHsk),
                  topic: targetTopic,
                });
                if (customTranscriptOverride) {
                  q.set('customTranscript', customTranscriptOverride);
                }
                const res = await fetchWithGeminiRetryBackoff(
                  `/api/youtube/lesson?${q.toString()}`,
                  { headers: authHeaders }
                );
                if (!res.ok) {
                  throw new Error(`status_${res.status}`);
                }
                cameFromServer = true;
                return (await res.json()) as VideoLessonPayload;
              }
            );
          } catch {
            // Zero-Error Client Fallback if server or YouTube captions are unreachable
            loadedLesson = await buildYouTubeVideoLesson(rawUrlOrId, {
              strictCaptions: false,
              customTranscriptText: customTranscriptOverride,
              hskLevel: targetHsk,
              topicTag: targetTopic,
            });
          }
        }
      }

      if (reqId !== loadReqIdRef.current) return;

      if (!loadedLesson) {
        loadedLesson = await buildYouTubeVideoLesson(rawUrlOrId, {
          strictCaptions: false,
          customTranscriptText: customTranscriptOverride,
          hskLevel: targetHsk,
          topicTag: targetTopic,
        });
      }

      if (reqId !== loadReqIdRef.current) return;

      // Đảm bảo mọi câu phụ đề đều được chuẩn hóa 100% Pinyin qua pinyin-pro ngay lập tức
      loadedLesson = {
        ...loadedLesson,
        cues: enrichSubtitleCuesLocally(loadedLesson.cues),
      };

      // Phụ đề chép từ âm thanh đã có chữ Hán, nghĩa tiếng Việt và mốc thời gian thật: không dịch lại.
      const alreadyTranscribed = Boolean(loadedLesson.transcribedFromAudio);
      const hasSourceTrackToTranslate =
        !alreadyTranscribed &&
        Boolean(
          loadedLesson.requiresSourceTrackTranslation ||
            loadedLesson.cues.some((c) => Boolean(c.sourceText))
        );
      const needsAiVietnameseTranslation =
        !alreadyTranscribed &&
        loadedLesson.cues.some(
          (c) => c.isAutoTranslatedLocally || isPlaceholderOrMissingTranslationVi(c.translationVi)
        );
      const needsAiScriptGeneration =
        parsed.platform === 'youtube' &&
        !cameFromServer &&
        (loadedLesson.isAiGeneratedScript ||
          loadedLesson.requiresManualTranscript ||
          loadedLesson.cues.length === 0) &&
        !customTranscriptOverride;

      // Khi video chưa có phụ đề CC, hoặc có CC gốc tiếng Việt/Anh cần dịch sang tiếng Trung,
      // hoặc cần dịch nghĩa tiếng Việt chuẩn xác: gọi /api/ai/generate-video-script
      if (parsed.platform === 'youtube' && (hasSourceTrackToTranslate || needsAiScriptGeneration || needsAiVietnameseTranslation)) {
        try {
          const authHeaders = await getAuthBearerHeaders();
          const hasExistingCcCues = loadedLesson.cues.length > 0;
          const scriptRes = await fetch('/api/ai/generate-video-script', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders,
            },
            body: JSON.stringify({
              videoId: loadedLesson.videoId,
              url: loadedLesson.sourceUrl || parsed.normalizedUrl,
              platform: loadedLesson.platform || parsed.platform,
              title: loadedLesson.title,
              titleVi: loadedLesson.titleVi,
              description: loadedLesson.description || parsed.extractedCaptionText || '',
              channelName: loadedLesson.channelName,
              caption: parsed.extractedCaptionText || '',
              durationSec: loadedLesson.durationSec || 45,
              hskLevel: targetHsk,
              topicTag: targetTopic,
              isAiGeneratedScript: loadedLesson.isAiGeneratedScript,
              requiresSourceTrackTranslation: hasSourceTrackToTranslate,
              cues: hasExistingCcCues ? loadedLesson.cues : undefined,
            }),
          });
          if (scriptRes.ok) {
            const scriptData = (await scriptRes.json()) as {
              title?: string;
              titleVi?: string;
              durationSec?: number;
              requiresManualTranscript?: boolean;
              cues?: ParsedSubtitleCue[];
            };
            if (Array.isArray(scriptData?.cues) && scriptData.cues.length > 0) {
              loadedLesson = {
                ...loadedLesson,
                title: scriptData.title || loadedLesson.title,
                titleVi: scriptData.titleVi || loadedLesson.titleVi,
                durationSec: scriptData.durationSec || loadedLesson.durationSec,
                requiresManualTranscript: false,
                requiresSourceTrackTranslation: false,
                cues: enrichSubtitleCuesLocally(scriptData.cues),
              };
            } else if (
              scriptData?.requiresManualTranscript &&
              (loadedLesson.cues.length === 0 ||
                !loadedLesson.cues.some((c) => /[\u4e00-\u9fff]/.test(c.text || '')))
            ) {
              // Không có lời tiếng Trung: hiện ô "dán lời" thay vì phụ đề tiếng Việt trong dòng chữ Hán.
              loadedLesson = {
                ...loadedLesson,
                requiresManualTranscript: true,
                cues: [],
              };
            }
          }
        } catch {
          // Giữ nguyên bộ phụ đề & bản dịch cục bộ nếu offline
        }
      }

      if (reqId !== loadReqIdRef.current) return;

      currentPlayMsRef.current = 0;
      const resumeIndex = Math.min(saved?.lastCueIndex || 0, Math.max(0, loadedLesson.cues.length - 1));
      if (parsed.platform !== 'youtube') {
        loadedLesson.sourceUrl = parsed.normalizedUrl;
        loadedLesson.thumbnailUrl = COVER;
      }
      setActiveLesson(loadedLesson);
      setActiveCueIdx(resumeIndex);
      if (parsed.platform !== 'youtube' && window.innerWidth < 768) {
        playerContainer.current?.scrollIntoView({ block: 'start' });
      }
      setShadowScore(null);
      setDictationInput('');
      setDictationResult(null);
      setRevealedHintCount(0);
      setSkippedNotice(null);
      setCustomTranscriptDraft(loadedLesson.cues.map((c) => c.text).join('\n'));

      if (loadedLesson.cues.length === 0 || loadedLesson.requiresManualTranscript) {
        setShowCustomTranscriptEditor(true);
        setAddVideoNotice(parsed.platform === 'youtube' ? manualTranscriptNotice(loadedLesson.manualTranscriptReason) :
          'Chưa đọc được nội dung công khai. Mở bài gốc rồi dán lời bạn muốn luyện.');
      } else if (parsed.platform !== 'youtube') {
        setAddVideoNotice('Đã tạo ' + loadedLesson.cues.length + ' câu luyện. Bài được lưu trên thiết bị này.');
        if (needsAiVietnameseTranslation || hasSourceTrackToTranslate) translateLines(loadedLesson, reqId);
      } else if (loadedLesson.transcribedFromAudio) {
        setAddVideoNotice(
          'Video không có phụ đề. Hệ thống đã nghe và chép lời kèm chữ Hán, pinyin, nghĩa tiếng Việt — nếu có chỗ chưa khớp, bấm "Nhập/dán lời thoại" để sửa.'
        );
      } else if (loadedLesson.isAiGeneratedScript) {
        setAddVideoNotice(
          'Đã tìm và dịch lời thật của bài hát/video sang tiếng Trung + Pinyin + Nghĩa tiếng Việt khớp với thời lượng video.'
        );
      }

      const newItem: YouTubeVideoItem = {
        id: loadedLesson.videoId,
        title: loadedLesson.title,
        titleVi: loadedLesson.titleVi,
        uploaderName: loadedLesson.channelName,
        uploaderAvatar:
          loadedLesson.thumbnailUrl ||
          `https://i.ytimg.com/vi/${loadedLesson.videoId}/default.jpg`,
        thumbnail:
          loadedLesson.thumbnailUrl ||
          `https://i.ytimg.com/vi/${loadedLesson.videoId}/hqdefault.jpg`,
        durationSec: loadedLesson.durationSec || 45,
        durationFormatted: YouTubeDiscoveryService.formatDuration(
          loadedLesson.durationSec || 45
        ),
        viewsFormatted: 'New Lesson',
        uploadedDate: 'Vừa thêm',
        isShort: Boolean(loadedLesson.isShort),
        topicTag: loadedLesson.topicTag || targetTopic,
        estimatedHskLevel: loadedLesson.estimatedHskLevel || targetHsk,
        wordCount: extractVideoWordSet(loadedLesson.cues).length,
      };

      setCustomAddedVideos((prev) => {
        const filtered = prev.filter((v) => v.id !== newItem.id);
        return [newItem, ...filtered];
      });

      setVideoCatalog((prev) => {
        const filtered = prev.filter((v) => v.id !== newItem.id);
        return [newItem, ...filtered];
      });

      persistVideoProgress(loadedLesson, {
        status: markSaved ? 'saved' : 'practicing',
        lastCueIndex: resumeIndex,
      }, customTranscriptOverride ?? loadedLesson.cues.map(c => c.text).join('\n'));
    } catch (err: any) {
      if (reqId === loadReqIdRef.current) {
        setAddVideoError(err?.message || 'Không thể tạo bài học từ đường dẫn này.');
      }
    } finally {
      if (reqId === loadReqIdRef.current) {
        setAddVideoLoading(false);
      }
    }
  };

  const handleApplyCustomTranscript = () => {
    const trimmed = customTranscriptDraft.trim();
    if (!trimmed) return;
    const targetDuration = activeLesson.durationSec || 40;
    const newCues = buildCuesFromCustomTranscript(trimmed, {
      fallbackTitle: activeLesson.title,
      description: activeLesson.description,
      channelName: activeLesson.channelName,
      topicTag: activeLesson.topicTag || 'Education',
      hskLevel: activeLesson.estimatedHskLevel || defaultHskLevel,
      durationSec: targetDuration,
      exactUserLinesOnly: true,
    });
    if (!newCues.length) {
      setAddVideoError('Chưa đọc được lời thoại. Hãy dán mỗi câu tiếng Trung trên một dòng.');
      return;
    }
    const request = ++loadReqIdRef.current;
    pauseVideoPlayback();
    setAddVideoError(null);
    setAddVideoLoading(false);
    const hasNonChineseLines = newCues.some((c) => Boolean(c.sourceText));
    const updatedLesson: VideoLessonPayload = {
      ...activeLesson,
      cues: newCues,
      durationSec: targetDuration,
      requiresManualTranscript: false,
      requiresSourceTrackTranslation: hasNonChineseLines,
    };
    setActiveLesson(updatedLesson);
    setActiveCueIdx(0);
    setShowCustomTranscriptEditor(false);
    setAddVideoNotice('Đã cập nhật ' + newCues.length + ' câu luyện.');
    persistVideoProgress(updatedLesson, { lastCueIndex: 0 }, trimmed);
    translateLines(updatedLesson, request);
  };

  // Translate only the lines already displayed. Keep the local reading usable while offline.
  const translateLines = (updatedLesson: VideoLessonPayload, request: number) => {
    const newCues = updatedLesson.cues;
    const hasNonChineseLines = newCues.some(c => Boolean(c.sourceText));
    void (async () => {
      try {
        const authHeaders = await getAuthBearerHeaders();
        const res = await fetch('/api/ai/generate-video-script', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({
            videoId: updatedLesson.videoId,
            platform: updatedLesson.platform || 'youtube',
            title: updatedLesson.title,
            channelName: updatedLesson.channelName,
            durationSec: updatedLesson.durationSec,
            hskLevel: updatedLesson.estimatedHskLevel || defaultHskLevel,
            requiresSourceTrackTranslation: hasNonChineseLines,
            // Lời người dùng tự nhập: giữ đúng các câu này, không thay bằng lời bài hát tra từ LRCLIB.
            exactUserLines: true,
            cues: newCues,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { cues?: ParsedSubtitleCue[] };
          if (request !== loadReqIdRef.current) return;
          if (Array.isArray(data?.cues) && data.cues.length > 0) {
            setActiveLesson((prev) =>
              prev.videoId === updatedLesson.videoId
                ? {
                    ...prev,
                    requiresManualTranscript: false,
                    requiresSourceTrackTranslation: false,
                    // Bản dịch ghép từng từ (isAutoTranslatedLocally) không được ghi đè nghĩa thật đã có;
                    // chỉ thay những câu chưa có nghĩa tiếng Việt thật.
                    cues: mergeServerCuesKeepingRealVietnamese(prev.cues, enrichSubtitleCuesLocally(data.cues!)),
                  }
                : prev
            );
          }
        }
      } catch {
        // Giữ nguyên bản dịch cục bộ nếu ngoại tuyến
      }
    })();
  };

  useEffect(() => {
    if (initialHubTab) {
      setHubTab(initialHubTab);
    }
  }, [initialHubTab]);

  const restoredReturnPosRef = useRef(false);

  useEffect(() => {
    if (initialVideoUrlOrId && initialVideoUrlOrId.trim()) {
      restoredReturnPosRef.current = false;
      void handleLoadVideoLesson(initialVideoUrlOrId.trim(), true);
      setOpeningLink(false);
    }
    return () => { loadReqIdRef.current++; };
  }, [initialVideoUrlOrId]);

  useEffect(() => {
    if (restoredReturnPosRef.current) return;
    if (!activeLesson.cues.length) return;
    const hasCue = typeof initialCueIndex === 'number' && initialCueIndex >= 0;
    const hasTs = typeof initialTimestampSec === 'number' && initialTimestampSec > 0;
    if (!hasCue && !hasTs) return;
    if (
      initialVideoUrlOrId &&
      activeLesson.videoId !== initialVideoUrlOrId && activeLesson.sourceUrl !== initialVideoUrlOrId
    ) {
      return;
    }
    restoredReturnPosRef.current = true;
    if (hasCue) {
      const clamped = Math.min(activeLesson.cues.length - 1, initialCueIndex);
      setActiveCueIdx(clamped);
      const targetMs = hasTs
        ? initialTimestampSec * 1000
        : activeLesson.cues[clamped]?.startMs || 0;
      currentPlayMsRef.current = targetMs;
    } else if (hasTs) {
      const targetMs = initialTimestampSec * 1000;
      currentPlayMsRef.current = targetMs;
      const matched = activeLesson.cues.findIndex(
        (c) => targetMs >= c.startMs && targetMs <= c.endMs
      );
      if (matched >= 0) setActiveCueIdx(matched);
    }
  }, [activeLesson, initialCueIndex, initialTimestampSec, initialVideoUrlOrId]);

  // Save word to Flashcard SRS using canonical wordId (prevents duplicate entries across modules)
  const handleSaveWordToSrs = (wordObj: {
    word: string;
    pinyin: string;
    meaningVi: string;
    sinoViet?: string;
    hskLevel?: number;
  }) => {
    quickAddWordToPersonalFlashcards(
      {
        hanzi: wordObj.word,
        pinyin: wordObj.pinyin,
        hanViet: wordObj.sinoViet || '',
        meaning: wordObj.meaningVi,
        hskLevel: `HSK ${wordObj.hskLevel || defaultHskLevel}`,
      },
      slides,
      onAddSlides
    );
    // Lưu từ từ video ghi vào completedActivities (tách riêng khỏi reviewedWordIds & nhiệm vụ Flashcard).
    recordStudyActivity(slides, new Date(), {
      id: `video:${activeLesson.videoId}:${wordObj.word}`,
      type: 'video',
    });
    setSavedToastWord(wordObj.word);
    window.setTimeout(() => setSavedToastWord(null), 2200);
  };

  const handleSaveAllVideoWordsToSrs = () => {
    for (const item of currentVideoWordSet) {
      quickAddWordToPersonalFlashcards(
        {
          hanzi: item.word,
          pinyin: item.pinyin,
          hanViet: item.sinoViet || '',
          meaning: item.meaningVi,
          hskLevel: `HSK ${item.hskLevel || defaultHskLevel}`,
        },
        slides,
        onAddSlides
      );
    }
    if (currentVideoWordSet.length > 0) {
      recordStudyActivity(slides, new Date(), {
        id: `video:${activeLesson.videoId}:vocab-batch`,
        type: 'video',
      });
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
    setShadowNotice(null);
    setLiveInterimText('');
    setElapsedRecSec(0);

    if (!isSpeechRecognitionSupported()) {
      // Không chấm khi trình duyệt không nghe được: điểm phải đến từ giọng thật.
      setShadowNotice(describeSpeechFailure('unsupported'));
      return;
    }

    pauseVideoPlayback();
    setIsRecording(true);

    const startMs = performance.now();
    if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
    recTimerRef.current = window.setInterval(() => {
      setElapsedRecSec(Math.min(58, Math.floor((performance.now() - startMs) / 1000)));
    }, 250);

    stopRecRef.current = startChineseSpeechRecognition(
      ({ transcript, alternatives = [] }) => {
        if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
        const spokenDur = Math.max(800, performance.now() - startMs);
        const expectedDur = estimateChineseSpeechMs(currentCue.text, 0.85);
        const candidates = [transcript, ...alternatives].filter(Boolean);
        if (candidates.length === 0) {
          setShadowNotice(describeSpeechFailure('no-result'));
          return;
        }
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
      (reason) => {
        if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
        setIsRecording(false);
        if (reason && reason !== 'aborted') setShadowNotice(describeSpeechFailure(reason));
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

  // Filtered Explore videos (by Topic + HSK level, with non-empty fallback)
  const filteredExploreVideos = useMemo(() => {
    const strict = videoCatalog.filter((v) => {
      if (
        selectedTopic !== 'All' &&
        v.topicTag?.toLowerCase() !== selectedTopic.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedHskFilter !== 'all' &&
        v.estimatedHskLevel &&
        v.estimatedHskLevel !== selectedHskFilter
      ) {
        return false;
      }
      return true;
    });
    if (strict.length > 0) return strict;

    const relaxed = videoCatalog.filter((v) => {
      const topicOk =
        selectedTopic === 'All' ||
        v.topicTag?.toLowerCase() === selectedTopic.toLowerCase();
      const levelOk =
        selectedHskFilter === 'all' ||
        !v.estimatedHskLevel ||
        Math.abs(v.estimatedHskLevel - selectedHskFilter) <= 1;
      return topicOk || levelOk;
    });
    return relaxed.length > 0 ? relaxed : videoCatalog;
  }, [videoCatalog, selectedTopic, selectedHskFilter]);

  // Một danh sách "Đã lưu": video đang luyện hoặc đã xong lên trước.
  const savedVideosList = useMemo(
    () =>
      (Object.values(libraryMap) as UserVideoLibraryDoc[]).sort(
        (a, b) =>
          Number(b.status === 'practicing' || b.status === 'completed') -
          Number(a.status === 'practicing' || a.status === 'completed')
      ),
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
    setClozeSelectedWord(null);
    playCueSegment(activeLesson.cues[clamped], learningMode === 'dictation');
  };


  // Keep the playing cue visible without moving the document.
  useEffect(() => {
    setClozeSelectedWord(null);
    const list = transcriptListRef.current;
    if (!list) return;
    const row = list.querySelector(`[data-testid="openquiz-cue-item-${activeCueIdx}"]`);
    if (row instanceof HTMLElement) {
      const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (offset < 0 || offset + row.offsetHeight > list.clientHeight) {
        list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
      }
    }
  }, [activeCueIdx]);

  const renderNotableVocabPanel = (prefix: string) =>
    notableVideoWords.length === 0 ? null : (
      <section
        data-testid={`${prefix}-notable-vocab`}
        aria-label="Từ vựng đáng chú ý"
        className="rounded-2xl liquid-glass-card border border-border p-3 space-y-2"
      >
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Library className="h-4 w-4 text-primary" aria-hidden="true" />
          Từ vựng đáng chú ý
        </h3>
        <ul className="space-y-1.5">
          {notableVideoWords.map(({ item, cueIdx }) => {
            const cue = activeLesson.cues[cueIdx];
            return (
              <li
                key={item.word}
                className="flex items-start gap-2 rounded-xl px-2 py-1.5 hover:bg-surface-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (cueIdx === activeCueIdx) {
                      playCueSegment(cue, learningMode === 'dictation');
                    } else {
                      goToCue(cueIdx);
                    }
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="sr-only">Tua tới câu có từ </span>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span lang="zh-CN" className="font-hanzi text-base font-bold text-ink">
                      {item.word}
                    </span>
                    <span className="font-mono text-xs text-primary">{item.pinyin}</span>
                    {item.sinoViet && (
                      <span className="text-[11px] uppercase tracking-wide text-ink-muted">
                        {item.sinoViet}
                      </span>
                    )}
                    <span className="ml-auto font-mono text-[11px] text-ink-muted">
                      {formatMsTimestamp(cue.startMs)}
                    </span>
                  </span>
                  {item.meaningVi && item.meaningVi !== UNKNOWN_WORD_MEANING_VI && (
                    <span className="block text-xs text-ink-muted">{item.meaningVi}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveWordToSrs(item)}
                  aria-label={`Lưu ${item.word} vào Flashcard`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-primary-soft hover:text-primary cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );

  const renderTranscriptPanel = (prefix: string) => (
    <div
      data-testid={`${prefix}-transcript-panel`}
      ref={prefix === 'openquiz' ? transcriptListRef : undefined}
      className="rounded-2xl liquid-glass-card border border-border p-3 space-y-2 max-h-[min(68vh,36rem)] overflow-y-auto"
    >
      <div className="sticky top-0 z-10 -mx-3 -mt-3 mb-1 bg-surface/95 px-4 py-2.5 backdrop-blur">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-ink">Phụ đề song ngữ</span>
          <span className="text-xs text-ink-muted">{activeLesson.cues.length} câu</span>
        </div>
        <p className="mt-0.5 text-[11px] text-ink-muted">Bấm chữ Hán để tra từ, bấm câu để tua</p>
      </div>
      {activeLesson.cues.length > 0 && missingVietnameseCount > activeLesson.cues.length / 2 && (
        <p
          data-testid={`${prefix}-missing-vi-notice`}
          className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-[11px] leading-snug text-ink-muted"
        >
          Chưa có nghĩa tiếng Việt cho {missingVietnameseCount}/{activeLesson.cues.length} câu: dịch vụ dịch tự động
          đang tạm gián đoạn. Chữ Hán và pinyin vẫn đúng.
        </p>
      )}
      {(activeLesson.cues.length === 0 || activeLesson.requiresManualTranscript) && (
        <div
          data-testid={`${prefix}-empty-transcript-banner`}
          className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2 text-left"
        >
          <div className="text-xs font-bold text-ink">
            Chưa tạo được phụ đề cho video này
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            {manualTranscriptNotice(activeLesson.manualTranscriptReason)}
          </p>
          <button
            type="button"
            data-testid={`${prefix}-open-paste-lyrics-btn`}
            onClick={() => {
              setIsTranscriptSheetOpen(false);
              setShowCustomTranscriptEditor(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-on-primary cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Nhập/dán lời thoại hoặc lời bài hát
          </button>
        </div>
      )}
      {activeLesson.cues.map((cue, idx) => {
        const active = idx === activeCueIdx;
        const fullCuePinyin =
          generateSentencePinyinWithPinyinPro(cue.text).fullPinyin ||
          pinyin(cue.text || '', { toneType: 'symbol', type: 'array' }).join(' ') ||
          cue.pinyin ||
          '';
        const cueWords = tokenizeShadowSentenceWithHsk(cue.text, fullCuePinyin, slides).words;
        const fullCueViet = realCueVietnamese(cue);

        const handleSeekAndPlayRow = () => {
          setActiveCueIdx(idx);
          setShadowScore(null);
          setDictationInput('');
          setDictationResult(null);
          setRevealedHintCount(0);
          setClozeSelectedWord(null);
          playCueSegment(cue, learningMode === 'dictation');
        };

        return (
          <div
            key={cue.id}
            data-testid={`${prefix}-cue-item-${idx}`}
            onClick={(e) => {
              if (!(e.target as Element).closest('button')) handleSeekAndPlayRow();
            }}
            className={`group w-full rounded-xl p-2.5 text-left transition cursor-pointer flex items-start gap-2.5 ${
              active
                ? 'bg-primary-soft/65 border border-primary/50 shadow-sm ring-1 ring-primary/25'
                : 'hover:bg-surface-2 border border-transparent'
            }`}
          >
            <button type="button" data-testid={`${prefix}-cue-play-${idx}`}
              className="font-mono text-xs font-bold text-primary-text bg-surface border border-border hover:border-primary min-h-10 px-2 rounded-lg shrink-0 cursor-pointer"
              aria-current={active ? 'time' : undefined}
              onClick={handleSeekAndPlayRow}>
              <span className="sr-only">Phát câu {idx + 1} từ </span>{formatMsTimestamp(cue.startMs)}
            </button>
            <div
              data-testid={`${prefix}-cue-content-${idx}`}
              className={`min-w-0 flex-1 space-y-0.5 transition-all duration-200 ${
                maskSubtitles
                  ? 'blur-md group-hover:blur-none hover:blur-none select-none'
                  : ''
              }`}
            >
              {showHanziLayer && (
                <div
                  lang="zh-CN"
                  data-testid={`${prefix}-cue-hanzi-${idx}`}
                  className="font-hanzi text-base leading-snug font-semibold text-ink flex flex-wrap items-baseline"
                >
                  {cueWords.map((wTok, wIdx) => {
                    const dispHz =
                      scriptMode === 'traditional' ? wTok.traditional : wTok.hanzi;
                    if (wTok.isPunctuation) {
                      return <span key={wIdx}>{dispHz}</span>;
                    }
                    const isKaraokeWord =
                      active && isVideoPlaying && wIdx === activeKaraokeTokenIdx;
                    return (
                      <button
                        key={wIdx}
                        type="button"
                        data-testid={`${prefix}-cue-word-${idx}-${wIdx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const wasPlaying = isVideoPlaying;
                          pauseVideoPlayback();
                          setActiveCueIdx(idx);
                          currentPlayMsRef.current = cue.startMs;
                          setCurrentPlayMs(cue.startMs);
                          void speakWordWithContext(wTok.hanzi, cue.text, 'normal', wTok.spokenPinyin);
                          setLookupToken({
                            token: wTok,
                            sentenceContext: cue.text,
                            wasPlayingBeforeLookup: wasPlaying,
                          });
                        }}
                        title="Bấm để tra từ điển & phát âm"
                        className={`min-w-6 min-h-7 rounded px-0.5 transition cursor-pointer hover:bg-primary/20 hover:text-primary ${
                          isKaraokeWord
                            ? 'bg-primary/25 text-primary font-bold underline decoration-primary decoration-2'
                            : ''
                        }`}
                      >
                        {dispHz}
                      </button>
                    );
                  })}
                </div>
              )}
              {pinyinFilter !== 'none' && fullCuePinyin && (
                <div data-testid={`${prefix}-cue-pinyin-${idx}`}>
                  <PinyinText
                    pinyin={fullCuePinyin}
                    toneColors={false}
                    className="block font-mono text-[11px] text-ink-muted"
                  />
                </div>
              )}
              {showMeaning && fullCueViet && (
                <div
                  data-testid={`${prefix}-cue-viet-${idx}`}
                  className="text-[13px] leading-snug text-ink-muted"
                >
                  {fullCueViet}
                </div>
              )}
              {!showHanziLayer && pinyinFilter === 'none' && !showMeaning && (
                <div className="text-xs italic text-ink-subtle">
                  Đã ẩn các dòng phụ đề — bấm để nghe câu này
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  if (openingLink) return <p role="status">Đang mở video…</p>;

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

      {/* Thanh trên: 3 tab và ô dán link đa nền tảng (YouTube · Shorts · Douyin · Xiaohongshu) */}
      <div className={embeddedLookup ? 'empty:hidden' : 'rounded-2xl border border-border bg-surface p-3.5 sm:p-4 space-y-3'}>
        {embeddedLookup && addVideoLoading && <p role="status" className="text-sm text-ink-muted">Đang đọc lời thoại…</p>}
        {!embeddedLookup && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Học qua video</h2>
          </div>
          <div role="tablist" aria-label="Video và Shorts" className="inline-flex items-center rounded-lg bg-surface-2 p-0.5">
            {(
              [
                ['explore', 'Video', null],
                ['shorts', 'Shorts', shortsList.length],
                ['saved', 'Đã lưu', savedVideosList.length],
              ] as const
            ).map(([tabKey, label, count]) => {
              const active = hubTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`openquiz-tab-${tabKey}`}
                  onClick={() => { pauseVideoPlayback(); setHubTab(tabKey); }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'bg-surface text-ink shadow-(--ds-shadow-flat)' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                  {count !== null && <span className="tabular-nums text-ink-muted">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>


        <div className="video-sources">
          <div role="group" aria-label="Hướng dẫn lấy liên kết" className="study-segments">
            {(['douyin','xiaohongshu','youtube'] as const).map(id =>
              <button type="button" key={id} aria-pressed={source === id} onClick={() => setSource(id)}>
                {platformNames[id]}
              </button>)}
          </div>
          <p>{sourceHints[source]}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLoadVideoLesson(addUrlInput, true, showManual && source !== 'youtube' ? manualInput.trim() || undefined : undefined);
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
              onChange={e => {
                setAddUrlInput(e.target.value);
                const detected = parseVideoUrl(e.target.value);
                if (detected) setSource(detected.platform);
                setAddVideoError(null);
              }}
              data-testid="openquiz-add-video-input"
              aria-label="Link video YouTube, Douyin hoặc Xiaohongshu"
              placeholder={'Dán liên kết ' + platformNames[source]}
              maxLength={4000}
              className="w-full min-h-10 rounded-xl border border-border bg-surface/90 pl-9 pr-3 text-xs sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            data-testid="openquiz-add-video-btn"
            className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:opacity-95 transition cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {addVideoLoading ? 'Đang đọc bài…' : 'Tạo bài học'}
          </button>
        </form>

        {source !== 'youtube' && <>
          <button className="video-manual" type="button" aria-expanded={showManual} onClick={() => setShowManual(v => !v)}>
            <FileText size={16}/> {showManual ? 'Ẩn lời thoại' : 'Thêm lời thoại của bạn'} <ChevronDown size={15}/>
          </button>
          {showManual && <textarea aria-label="Lời thoại bài đăng" maxLength={10000} value={manualInput}
            onChange={e => setManualInput(e.target.value)} rows={3} className="w-full p-3 rounded-xl bg-surface-2"
            placeholder="Mỗi dòng một câu tiếng Trung. Lời bạn dán sẽ được ưu tiên."/>}
        </>}

        </>}
        {addVideoError && (
          <p
            role="alert"
            data-testid="openquiz-add-video-error"
            className="text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            {addVideoError}
          </p>
        )}

        {addVideoNotice && !addVideoError && (
          <p
            role="status"
            data-testid="openquiz-add-video-notice"
            className="text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            {addVideoNotice}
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
              <h3 className="text-[15px] font-semibold text-ink">
                {scriptMode === 'traditional'
                  ? toTraditionalHanzi(activeShortLesson.title)
                  : activeShortLesson.title}{' '}
                <span className="text-xs font-normal text-ink-muted">
                  ({activeShortLesson.titleVi || activeShortLesson.channelName})
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="shorts-prev-btn"
                onClick={() => {
                  pauseVideoPlayback();
                  setActiveShortIdx((i) => (i - 1 + shortsList.length) % shortsList.length);
                  setShortCueIdx(0);
                  setShortDictationResult(null);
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
                  pauseVideoPlayback();
                  setActiveShortIdx((i) => (i + 1) % shortsList.length);
                  setShortCueIdx(0);
                  setShortDictationResult(null);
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
                  ref={iframeRef}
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
                      onClick={() => { pauseVideoPlayback(); void speakChineseAsync(activeShortCue.text); }}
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
                          onClick={() => { pauseVideoPlayback(); setShortCueIdx(cIdx); }}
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
                  onAddSlides={onAddSlides}
                  onClose={() => setLookupToken(null)}
                  onPracticeWriting={
                    onPracticeWriting
                      ? (hanzi) =>
                          onPracticeWriting(hanzi, {
                            itemId: activeShortLesson.videoId,
                            sentenceIndex: shortCueIdx,
                          })
                      : undefined
                  }
                  onOpenFullDictionary={
                    onLookupWordInDictionary
                      ? (word) =>
                          onLookupWordInDictionary(word, {
                            itemId: activeShortLesson.videoId,
                            sentenceIndex: shortCueIdx,
                          })
                      : undefined
                  }
                />
              )}

              <div
                data-testid="shorts-dictation-panel"
                className="rounded-2xl liquid-glass-bar p-4 space-y-3 border border-primary/30"
              >
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <PenLine className="h-4 w-4 text-primary" aria-hidden="true" /> Chép câu đang phát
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
                    aria-label="Chép lại câu vừa nghe"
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

              {/* Short Word Set & Transcript List */}
              <div className="rounded-2xl liquid-glass-bar p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <Library className="h-4 w-4 text-primary" aria-hidden="true" /> Từ vựng trong Short ({activeShortWords.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void handleLoadVideoLesson(activeShortLesson.videoId, false);
                      setHubTab('explore');
                    }}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Mở để học từng câu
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
                      {w.meaningVi && w.meaningVi !== UNKNOWN_WORD_MEANING_VI && (
                        <span className="text-ink-muted">{w.meaningVi}</span>
                      )}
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
      {hubTab === 'saved' && (
        <div
          data-testid="openquiz-list-saved"
          className="rounded-2xl liquid-glass-card border border-border p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Video đã lưu</h3>
          </div>

          {savedVideosList.length === 0 ? (
            <p className="text-xs text-ink-muted py-4">
              Chưa có video nào. Bấm “Lưu video” dưới trình phát, hoặc dán link YouTube, Douyin, Xiaohongshu vào ô phía trên.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedVideosList.map((item) => (
                <button
                  key={item.videoId}
                  type="button"
                  onClick={() => {
                    void handleLoadVideoLesson(item.videoId, false);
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
                      Nhại {item.shadowingBestScore}% · Chép {item.dictationBestScore}%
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
      {/* TAB 1 (DEFAULT): EXPLORE 16 OPENQUIZ TOPICS + HSK FILTER + 3-MODE     */}
      {/* ===================================================================== */}
      {hubTab === 'explore' && (
        <>
          {/* Gợi ý video và bộ lọc */}
          {!embeddedLookup && <details className="video-catalog" open={showCatalog} onToggle={e => setShowCatalog(e.currentTarget.open)}>
            <summary>Khám phá video khác</summary>
          <div className="space-y-2.5">
            <div
              role="group"
              aria-label="Chủ đề video"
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
                    {topic.labelVi}
                  </button>
                );
              })}
            </div>

            {/* HSK Level Filter Pills + "Làm mới đề xuất" button */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Lọc theo cấp độ HSK"
                className="flex flex-wrap items-center gap-1"
              >
                {(['all', 1, 2, 3, 4, 5, 6] as const).map((lv) => {
                  const active = selectedHskFilter === lv;
                  return (
                    <button
                      key={String(lv)}
                      type="button"
                      data-testid={`openquiz-hsk-filter-${lv}`}
                      aria-pressed={active}
                      onClick={() => setSelectedHskFilter(lv)}
                      className={`min-h-7 rounded-lg px-2.5 text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-2 text-ink-muted hover:text-ink'
                      }`}
                    >
                      {lv === 'all' ? 'Mọi cấp HSK' : `HSK ${lv}`}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="openquiz-refresh-recommendations-btn"
                onClick={() => setRefreshSeed((s) => s + 1)}
                disabled={feedLoading}
                className="inline-flex items-center gap-1.5 min-h-9 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-primary-text enabled:hover:border-primary disabled:cursor-wait disabled:text-ink-muted transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${feedLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {feedLoading ? 'Đang gợi ý…' : 'Làm mới đề xuất'}
              </button>
            </div>

            {/* Horizontal Catalog Cards of Recommended + Added Videos with Thumbnail */}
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
                      className={`w-full h-full rounded-2xl border p-2.5 text-left transition-all cursor-pointer flex gap-2.5 items-center ${
                        isSelected
                          ? 'border-primary bg-primary-soft/45 shadow-sm'
                          : 'border-border bg-surface/80 hover:bg-surface-2'
                      }`}
                    >
                      <div className="relative w-20 h-14 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-border/60">
                        <ProgressiveImage
                          src={vid.thumbnail || `https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover"
                          fallback={<span className="video-thumbnail-fallback">Video</span>}
                        />
                        <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] font-bold text-white">
                          {vid.durationFormatted}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${getHskBadgeClass(
                              vid.estimatedHskLevel || 2
                            )}`}
                          >
                            HSK {vid.estimatedHskLevel || 2} · {vid.topicTag}
                          </span>
                          <span className="text-[10px] font-mono text-ink-muted">
                            {vid.isShort ? 'SHORT' : 'VIDEO'}
                          </span>
                        </div>
                        <div
                          lang="zh-CN"
                          className="mt-1 font-hanzi text-sm font-bold text-ink truncate"
                        >
                          {scriptMode === 'traditional' ? toTraditionalHanzi(vid.title) : vid.title}
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {vid.titleVi || vid.uploaderName}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          </details>}
          {/* Ba cách học trên mỗi video */}
          <div role="tablist" aria-label="Cách học video" className="inline-flex items-center rounded-lg bg-surface-2 p-0.5">
            {(
              [
                ['shadowing', 'Nhại câu', Mic],
                ['dictation', 'Nghe chép', Keyboard],
                ['wordset', 'Từ vựng', Library],
              ] as const
            ).map(([mKey, title, Icon]) => {
              const active = learningMode === mKey;
              return (
                <button
                  key={mKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`openquiz-mode-${mKey}`}
                  onClick={() => { pauseVideoPlayback(); setLearningMode(mKey); }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                    active ? 'bg-surface text-ink shadow-(--ds-shadow-flat)' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {title}
                </button>
              );
            })}
          </div>

          {/* Main Split View: Multi-Platform Player + Interactive Synchronized Subtitle & Mode Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Cột trái: trình phát + câu đang học + các chế độ luyện */}
            <div className="lg:col-span-8 space-y-3">
              <div className="study-panel overflow-hidden">
                <div ref={playerContainer} data-testid="openquiz-player-frame" className={social ? 'relative social-frame' : 'relative aspect-video bg-slate-950'}>
                  {social ? (
                    <div data-testid="openquiz-social-player-card" className="social-player">
                      <strong>{activeLesson.platform === 'douyin' ? 'Douyin · 抖音' : 'Xiaohongshu · 小红书'}</strong>
                      <h3 className={currentCue.text ? 'font-hanzi' : undefined} lang={currentCue.text ? 'zh-Hans' : 'vi'}>{currentCue.text || 'Chưa có lời thoại'}</h3>
                      <p>{activeLesson.cues.length ? 'Luyện từ văn bản bằng giọng đọc tiếng Trung. Mở bài gốc để nghe tác giả.' :
                        'Dán lời thoại để luyện từng câu.'}</p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {currentCue.text && <button className="study-btn primary" type="button" onClick={() => playCueSegment(currentCue)}>
                          <Volume2 size={17}/> Nghe câu {activeCueIdx + 1}/{activeLesson.cues.length}
                        </button>}
                        {activeLesson.sourceUrl && (
                          <a className="study-btn" href={activeLesson.sourceUrl} target="_blank" rel="noopener noreferrer"
                            data-testid="openquiz-open-original-social-link"><ExternalLink size={16}/> Mở bài gốc</a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <iframe
                      ref={iframeRef}
                      data-testid="openquiz-youtube-iframe"
                      title={activeLesson.title}
                      src={`https://www.youtube-nocookie.com/embed/${activeLesson.videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  )}

                </div>
                <div className="p-3 bg-surface border-t border-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!social && <a href={`https://www.youtube.com/watch?v=${activeLesson.videoId}`}
                        data-testid="openquiz-open-youtube" target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 min-h-9 px-2 text-xs font-semibold text-primary-text">
                        <ExternalLink size={15} aria-hidden="true" /> Mở trên YouTube
                      </a>}
                      <button
                        type="button"
                        data-testid="openquiz-custom-transcript-btn"
                        aria-expanded={showCustomTranscriptEditor}
                        onClick={() => {
                          setCustomTranscriptDraft(
                            libraryMap[activeLesson.videoId]?.transcript || activeLesson.cues.map((c) => c.text).join('\n')
                          );
                          setShowCustomTranscriptEditor((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-ink hover:text-primary cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Nhập/dán lời thoại
                      </button>
                      <button
                        type="button"
                        data-testid="openquiz-bookmark-video-btn"
                        onClick={() =>
                          persistVideoProgress(activeLesson, {
                            status: 'saved',
                            lastCueIndex: activeCueIdx,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl liquid-glass-bar px-2.5 py-1.5 text-xs font-semibold text-primary cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        Lưu video
                      </button>
                    </div>
                  </div>

                  {/* Khung nhập/dán lời thoại hoặc lời bài hát tùy chỉnh (hỗ trợ tiếng Trung, tiếng Việt, tiếng Anh hoặc LRC) */}
                  {showCustomTranscriptEditor && (
                    <div
                      data-testid="openquiz-custom-transcript-drawer"
                      className="rounded-xl border border-primary/35 bg-surface-2/80 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">
                          Dán lời bài hát hoặc lời thoại gốc (tiếng Trung, tiếng Việt, tiếng Anh hoặc LRC [mm:ss.xx]):
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCustomTranscriptEditor(false)}
                          className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                        >
                          Đóng
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        aria-label="Lời thoại gốc" maxLength={10000} value={customTranscriptDraft}
                        onChange={(e) => setCustomTranscriptDraft(e.target.value)}
                        data-testid="openquiz-custom-transcript-textarea"
                        placeholder="Ví dụ: Có ai hẹn hò cùng em chưa... hoặc dán lời tiếng Trung / LRC vào đây..."
                        className="w-full rounded-xl border border-border bg-surface p-2.5 text-xs sm:text-sm font-hanzi text-ink focus:outline-none focus:border-primary"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          data-testid="openquiz-apply-custom-transcript-btn"
                          onClick={handleApplyCustomTranscript}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Cập nhật phụ đề & Pinyin
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Thanh điều khiển học thuật: khung hình · lùi/tiến câu · lớp phụ đề */}
                  <div
                    data-testid="openquiz-smart-controls"
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="openquiz-prev-cue-btn"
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
                      aria-label="Lớp phụ đề hiển thị"
                      data-testid="openquiz-subtitle-layers"
                      className="flex flex-wrap items-center gap-1"
                    >
                      {(
                        [
                          ['han', 'Chữ Hán', showHanziLayer, () => setShowHanziLayer((v) => !v)],
                          [
                            'pinyin',
                            'Pinyin',
                            pinyinFilter !== 'none',
                            () => onChangePinyinFilter(pinyinFilter === 'none' ? 'all' : 'none'),
                          ],
                          ['viet', 'Tiếng Việt', showMeaning, onToggleMeaning],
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
                    </div>
                  </div>

                  {/* Speed & Loop Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-ink-muted">Tốc độ:</span>
                      {Array.from(new Set([0.5, 0.75, 1.0, 1.25, getPreferredSpeechRate()])).sort((a, b) => a - b).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => { pauseVideoPlayback(); setPlaybackSpeed(spd); }}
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
                      {!social && (
                        <select aria-label="Nguồn âm thanh khi phát câu" value={modelVoice ? 'model' : 'video'}
                          className="min-h-9 rounded-lg bg-surface-2 px-2 font-semibold text-ink"
                          onChange={event => { pauseVideoPlayback(); setModelVoice(event.target.value === 'model'); }}>
                          <option value="video">Âm gốc</option>
                          <option value="model">Giọng mẫu</option>
                        </select>
                      )}
                      <button
                        type="button"
                        aria-pressed={loopCurrentCue}
                        onClick={() => { pauseVideoPlayback(); setLoopCurrentCue((v) => !v); }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold cursor-pointer ${
                          loopCurrentCue
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-2 text-ink-muted'
                        }`}
                      >
                        <Repeat className="h-3 w-3" aria-hidden="true" />
                        Lặp câu
                      </button>
                    </div>
                  </div>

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

                {/* Khung chứa phụ đề + ô tra từ: ô tra từ neo ngay dưới từ được chạm. */}
                <div ref={cueAreaRef} className="relative">
                {/* Khối phụ đề chính đồng bộ với 4 nút: Chữ Hán · Pinyin · Tiếng Việt · Che phụ đề (rê chuột vào tự hiện rõ) */}
                <div
                  data-testid="openquiz-active-cue-mask-box"
                  className={`space-y-2 transition-all duration-200 ${
                    maskSubtitles
                      ? 'blur-md hover:blur-none focus-within:blur-none select-none'
                      : ''
                  }`}
                >
                  {/* Clickable Segmented Words with Uniform Crisp Hanzi & Clean Pinyin */}
                  <div
                    lang="zh-CN"
                    data-testid="openquiz-active-cue-tokens"
                    className={`flex flex-wrap items-end gap-x-2.5 gap-y-2 py-2 transition-all ${
                      maskSubtitles
                        ? 'blur-md hover:blur-none focus-within:blur-none select-none'
                        : ''
                    }`}
                  >
                    {currentCueTokens.map((tok, idx) => {
                      if (tok.isPunctuation) {
                        if (!showHanziLayer) return null;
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
                      const resolvedTokenPinyin =
                        tok.pinyin ||
                        pinyin(tok.hanzi, { toneType: 'symbol', type: 'array' }).join(' ');
                      const isKaraokeActive = idx === activeKaraokeTokenIdx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          data-testid={`openquiz-word-token-${idx}`}
                          onClick={() => {
                            const wasPlaying = isVideoPlaying;
                            pauseVideoPlayback();
                            void speakWordWithContext(tok.hanzi, currentCue.text, 'normal', tok.spokenPinyin);
                            setLookupToken({
                              token: tok,
                              sentenceContext: currentCue.text,
                              wasPlayingBeforeLookup: wasPlaying,
                              tokenIdx: idx,
                            });
                          }}
                          aria-expanded={lookupToken?.tokenIdx === idx}
                          className={`group inline-flex flex-col items-center rounded-xl px-1.5 py-1 transition cursor-pointer ${
                            lookupToken?.tokenIdx === idx
                              ? 'bg-primary-soft ring-1 ring-primary/45'
                              : isKaraokeActive
                              ? 'bg-primary-soft ring-1 ring-primary/60 scale-105'
                              : 'hover:bg-primary-soft/50'
                          }`}
                          title="Bấm để tra từ 1 chạm & tạm dừng video"
                        >
                          {showPy && (
                            <span data-testid={`openquiz-word-pinyin-${idx}`}>
                              <PinyinText
                                pinyin={resolvedTokenPinyin}
                                toneColors={false}
                                className="mb-0.5 font-mono text-xs font-semibold !text-ink-muted"
                              />
                            </span>
                          )}
                          {showHanziLayer ? (
                            <span
                              data-testid={`openquiz-word-hanzi-${idx}`}
                              style={{ fontSize: `${fontSizePx}px` }}
                              className={`font-hanzi font-bold text-ink leading-snug ${getHskUnderlineClass(
                                tok.hskLevel,
                                underlineMode,
                                defaultHskLevel
                              )}`}
                            >
                              {dispHz}
                            </span>
                          ) : !showPy ? (
                            <span
                              aria-hidden="true"
                              style={{ fontSize: `${fontSizePx}px` }}
                              className="font-hanzi leading-snug text-ink-subtle/40"
                            >
                              {'▁'.repeat(Math.max(1, dispHz.length))}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {showMeaning && (
                    <p
                      data-testid="openquiz-active-cue-viet"
                      className="text-sm text-ink-muted border-t border-border/60 pt-2"
                    >
                      {realCueVietnamese(currentCue) || 'Chưa có nghĩa tiếng Việt cho câu này.'}
                    </p>
                  )}
                  {onTranslateCue && currentCue.text && (
                    <button type="button" className="translation-link" data-testid="lookup-translate-cue"
                      onClick={() => {
                        pauseVideoPlayback();
                        setLookupToken(null);
                        onTranslateCue(currentCue.text);
                      }}>
                      Tra và dịch câu này
                    </button>
                  )}
                </div>

                {/* Ô tra từ neo ngay dưới từ được chạm (màn rộng) hoặc trải dưới câu (điện thoại);
                    đóng lại là video phát tiếp. */}
                {lookupToken && (
                  <div
                    data-testid="openquiz-lookup-anchor"
                    data-anchored={lookupPlacement ? 'true' : 'false'}
                    className={lookupPlacement ? 'absolute z-30 rounded-2xl bg-surface shadow-xl' : 'mt-3'}
                    style={
                      lookupPlacement
                        ? { left: lookupPlacement.left, top: lookupPlacement.top, width: lookupPlacement.width }
                        : undefined
                    }
                  >
                    {lookupPlacement && (
                      <span
                        aria-hidden="true"
                        className="absolute z-10 -top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-primary/35 bg-surface"
                        style={{ left: lookupPlacement.caretLeft }}
                      />
                    )}
                  <InlineWordLookupPopover
                    word={lookupToken.token}
                    sentenceContext={lookupToken.sentenceContext}
                    slides={slides}
                    onAddSlides={onAddSlides}
                    onClose={() => {
                      const resume = lookupToken.wasPlayingBeforeLookup;
                      setLookupToken(null);
                      if (resume && (social || modelVoice || loopCurrentCue || learningMode === 'dictation')) {
                        playCueSegment(currentCue, learningMode === 'dictation');
                      } else if (resume) {
                        sendYouTubePlayerCommand('playVideo');
                        setIsVideoPlaying(true);
                      }
                    }}
                    onPracticeWriting={
                      onPracticeWriting
                        ? (hanzi) =>
                            onPracticeWriting(hanzi, {
                              itemId: activeLesson.videoId,
                              timestamp: Math.floor(currentPlayMsRef.current / 1000),
                              sentenceIndex: activeCueIdx,
                            })
                        : undefined
                    }
                    onOpenFullDictionary={
                      onLookupWordInDictionary
                        ? (word) =>
                            onLookupWordInDictionary(word, {
                              itemId: activeLesson.videoId,
                              timestamp: Math.floor(currentPlayMsRef.current / 1000),
                              sentenceIndex: activeCueIdx,
                            })
                        : undefined
                    }
                  />
                  </div>
                )}
                </div>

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
                  {!isRecording && <details className="video-tone" open={toneOpen}
                    onToggle={e => { setToneOpen(e.currentTarget.open); if (e.currentTarget.open) pauseVideoPlayback(); }}>
                    <summary>Đo thanh điệu từng chữ trong phụ đề</summary>
                    {toneOpen && <React.Suspense fallback={<span>Đang tải…</span>}>
                      <VideoTone key={activeLesson.videoId + activeCueIdx} hanzi={currentCue.text}
                        pinyin={currentCue.pinyin || getContextualPinyin(currentCue.text)} />
                    </React.Suspense>}
                  </details>}
                  <WaveformPitchCanvas
                    subscribeLevel={() => () => {}}
                    isListening={isRecording}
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
                            Thu âm nhại câu này (tối đa 58s)
                          </>
                        )}
                      </button>
                    </div>

                    {shadowNotice && (
                      <span role="status" className="text-xs text-ink-muted">
                        {shadowNotice}
                      </span>
                    )}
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
                        <PenLine className="h-4 w-4 text-primary" aria-hidden="true" /> Luyện nghe chép & Điền từ khuyết ({activeCueIdx + 1}/{activeLesson.cues.length})
                      </span>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Hệ thống tự phát câu ({formatMsTimestamp(currentCue.startMs)} →{' '}
                        {formatMsTimestamp(currentCue.endMs)}) rồi tạm dừng. Chọn từ còn khuyết hoặc gõ{' '}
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

                  {/* Thanh nhảy nhanh giữa toàn bộ các câu trong video */}
                  <div
                    data-testid="openquiz-dictation-cue-selector"
                    className="flex items-center gap-1.5 overflow-x-auto pb-1"
                  >
                    {activeLesson.cues.map((c, cIdx) => (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`openquiz-dictation-cue-btn-${cIdx}`}
                        onClick={() => goToCue(cIdx)}
                        className={`min-h-7 rounded-lg px-2.5 text-xs font-bold shrink-0 cursor-pointer transition ${
                          cIdx === activeCueIdx
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-2 text-ink-muted hover:text-ink'
                        }`}
                      >
                        Câu {cIdx + 1}
                      </button>
                    ))}
                  </div>

                  {/* Bài tập Điền từ khuyết nhanh (Cloze Fill-in-the-blank — chuẩn OpenQuiz & Trancy) */}
                  {currentCueCloze && (
                    <div
                      data-testid="openquiz-cloze-card"
                      className="rounded-2xl bg-surface-2/80 border border-primary/25 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-primary">
                          Điền từ khuyết theo câu đang phát:
                        </span>
                        <span className="text-ink-muted">
                          Gợi ý nghĩa: <strong>{currentCueCloze.targetMeaningVi}</strong> ({currentCueCloze.targetPinyin})
                        </span>
                      </div>
                      <div lang="zh-CN" className="font-hanzi text-base font-bold text-ink flex flex-wrap items-center gap-1">
                        {currentCueTokens.map((tok, tIdx) => {
                          if (tIdx === currentCueCloze.targetTokenIdx) {
                            const isCorrect = clozeSelectedWord === currentCueCloze.targetWord;
                            return (
                              <span
                                key={tIdx}
                                data-testid="openquiz-cloze-blank"
                                className={`inline-flex items-center justify-center min-w-14 px-2 py-0.5 rounded-lg border-2 border-dashed font-hanzi text-base font-bold ${
                                  clozeSelectedWord
                                    ? isCorrect
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'border-primary/60 bg-primary-soft/30 text-primary'
                                }`}
                              >
                                {clozeSelectedWord || '___'}
                              </span>
                            );
                          }
                          return (
                            <span key={tIdx}>
                              {scriptMode === 'traditional' ? tok.traditional : tok.hanzi}
                            </span>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {currentCueCloze.options.map((opt, oIdx) => {
                          const selected = clozeSelectedWord === opt;
                          const isCorrect = opt === currentCueCloze.targetWord;
                          return (
                            <button
                              key={opt}
                              type="button"
                              data-testid={`openquiz-cloze-option-${oIdx}`}
                              onClick={() => {
                                pauseVideoPlayback();
                                setClozeSelectedWord(opt);
                                void speakWordWithContext(opt, currentCue.text, 'normal');
                                if (opt === currentCueCloze.targetWord && !dictationInput) {
                                  setDictationInput(currentCue.text);
                                }
                              }}
                              className={`min-h-8 rounded-xl px-3 py-1 font-hanzi text-sm font-bold border transition cursor-pointer ${
                                selected
                                  ? isCorrect
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-surface border-border text-ink hover:border-primary'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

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
                      aria-label="Chép lại câu vừa nghe"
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
              {learningMode === 'wordset' && (
                <div
                  data-testid="openquiz-wordset-workspace"
                  className="rounded-3xl liquid-glass-card border border-border p-4 sm:p-5 space-y-4"
                >
                  {/* Extracted Video Word Set */}
                  <div className="space-y-2.5" data-testid="openquiz-video-wordset">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                          <Library className="h-4 w-4 text-primary" aria-hidden="true" /> Từ vựng trong video ({currentVideoWordSet.length}{' '}
                          từ)
                        </span>
                        <p className="text-xs text-ink-muted">Bấm một từ để lưu vào Flashcard.</p>
                      </div>
                      <button
                        type="button"
                        data-testid="openquiz-save-all-words-btn"
                        onClick={handleSaveAllVideoWordsToSrs}
                        className="inline-flex items-center gap-1.5 min-h-9 rounded-xl bg-primary-soft text-primary px-3 text-xs font-bold hover:opacity-90 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Lưu cả {currentVideoWordSet.length} từ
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
                          {w.meaningVi && w.meaningVi !== UNKNOWN_WORD_MEANING_VI && (
                        <span className="text-ink-muted">{w.meaningVi}</span>
                      )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Cột phải (desktop): bảng transcript đồng bộ, tự cuộn theo câu đang phát */}
            <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[calc(var(--app-topbar-height)+1rem)] space-y-3">
              {renderTranscriptPanel('openquiz')}
              {renderNotableVocabPanel('openquiz')}
            </aside>

            {/* Điện thoại: từ vựng đáng chú ý nằm cuối trang video */}
            <div className="lg:hidden">{renderNotableVocabPanel('openquiz-mobile')}</div>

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

const VideoTone = React.lazy(() => import('../lesson/ToneCoach'));
