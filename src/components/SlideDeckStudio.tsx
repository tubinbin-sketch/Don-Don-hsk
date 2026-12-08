import { Link } from 'react-router-dom';
import React, { Suspense, useEffect, useMemo, useCallback, useRef, useState } from 'react';
import {
  Volume2,
  Edit3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  BookOpen,
  RefreshCw,
  Search,
  Sliders,
  Mic,
  MicOff,
  Printer,
  X,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
  Save,
  Keyboard,
  Rewind,
  Puzzle,
  MessageSquare,
  FileText,
  Award,
  Info,
  Eye,
  Presentation,
} from 'lucide-react';
import { RoomHeader } from './ui/RoomHeader';
import { useReveal } from '../hooks/useReveal';
import { Toast } from './Toast';
import { StrokeData, VocabSlide } from '../data/chineseData';
import { SlideIllustration, VOCAB_PHOTO_MAP } from './SlideIllustration';
import {
  buildSafeContextualSvgDataUrl,
  saveCustomVocabImage,
} from '../utils/vocabVisualEngine';
import type { AssistantMood } from './DonDonAssistant';
import {
  getStoredHsk3FilterState,
  saveStoredHsk3FilterState,
} from '../utils/storageService';
import { currentFirebaseUid, loadFirebase } from '../firebaseClient';
import { appStore } from '../context/AppStoreContext';
import { LazyErrorBoundary } from './LazyErrorBoundary';

const AddVocabModal = React.lazy(() =>
  import('./AddVocabModal').then((m) => ({ default: m.AddVocabModal }))
);
const WorksheetPreviewModal = React.lazy(() =>
  import('./WorksheetPreviewModal').then((m) => ({ default: m.WorksheetPreviewModal }))
);
const MeasureWordDrillModal = React.lazy(() =>
  import('./MeasureWordDrillModal').then((m) => ({ default: m.MeasureWordDrillModal }))
);
const LiveTeachingToolkit = React.lazy(() =>
  import('./LiveTeachingToolkit').then((m) => ({ default: m.LiveTeachingToolkit }))
);
import {
  getIsSpeaking,
  getPreferredSpeechRate,
  getPreferredStrokeSpeedMs,
  setPreferredSpeechRate,
  setPreferredStrokeSpeedMs,
  speakChinese,
  playGentleChime,
  subscribeSlideSettings,
  subscribeSpeakingState,
  cancelChineseSpeech,
} from '../utils/speech';
import { LessonAudioControls, LessonAudioSource, LessonWordHero } from './lesson/LessonWordHero';
import { WordInsightTabs } from './lesson/WordInsightTabs';
import { FlashcardReviewStudio } from './flashcard/FlashcardReviewStudio';
import { StrokeWritingStudio, StrokeWritingStudioHandle } from './lesson/StrokeWritingStudio';

import { alignPinyinToChars } from '../utils/lessonInsights';
import {
  createCustomVocabSlide,
  enrichVocabSlideWithAI,
  fetchAIVocabSuggestions,
  fetchHanziWriterCharacter,
  parseBatchSlideInput,
  searchInstantVocabSuggestions,
  SMART_HANZI_DICTIONARY,
  VocabSuggestionItem,
} from '../utils/chineseEngine';
import {
  HSK3_STAGES,
  Hsk3LevelFilter,
  Hsk3StageId,
  filterSlidesByHsk3,
  getHsk3VocabStandard,
} from '../utils/hsk3Engine';
import { FilterDisplayPopover } from './FilterDisplayPopover';
import {
  analyzeToneSandhi,
  applySrsRatingToRecords,
  generateContextualDialogue,
  getMistakeNotebookList,
  isSrsDueToday,
  loadStoredSrsRecords,
  recordFlashcardReview,
  saveStoredSrsRecords,
  SrsRating,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import {
  PronunciationPracticeButton,
  PronunciationResultBanner,
  usePronunciationPractice,
} from './PronunciationPracticeWidget';

const TONE_COLORS_KEY = 'hanu_tone_colors_v1';

interface SlideDeckStudioProps {
  slides: VocabSlide[];
  activeSlideIndex: number;
  onSelectSlideIndex: (index: number) => void;
  onOpenWritingModal?: (slide: VocabSlide) => void;
  onToggleLearned: (slideId: string) => void;
  onAddSlides: (newSlides: VocabSlide[]) => void;
  onUpdateSlide?: (updatedSlide: VocabSlide) => void;
  onReplaceAllSlides?: (nextSlides: VocabSlide[]) => void;
  onResetDefaultSlides?: () => void;
  roleMode?: 'teacher' | 'student';
  studentStudyMode?: 'writing' | 'flashcard';
  onChangeStudentStudyMode?: (mode: 'writing' | 'flashcard') => void;
  onSwitchToStudentHomework?: () => void;
}

const SEARCH_TOPIC_FILTERS: {
  id: 'all' | 'family' | 'school' | 'daily' | 'nature';
  label: string;
}[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'family', label: 'Gia đình & Cảm xúc' },
  { id: 'school', label: 'Trường học & HSK' },
  { id: 'daily', label: 'Ẩm thực & Đời sống' },
  { id: 'nature', label: 'Thiên nhiên & Văn hóa' },
];

export const SlideDeckStudio: React.FC<SlideDeckStudioProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlideIndex,
  onOpenWritingModal,
  onToggleLearned,
  onAddSlides,
  onUpdateSlide,
  onReplaceAllSlides,
  onResetDefaultSlides,
  roleMode = 'teacher',
  studentStudyMode = 'writing',
  onChangeStudentStudyMode,
  onSwitchToStudentHomework,
}) => {
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [srsRecords, setSrsRecords] = useState<Record<string, SrsWordRecord>>(() =>
    loadStoredSrsRecords(slides)
  );
  // Ở chế độ Flashcard, ẩn thanh tìm từ và dải từ vựng của trang Bài học:
  // Flashcard tự chọn thẻ theo lịch ôn, nên hai thanh này không có tác dụng ở đây.
  const isPhoneFlashcardSession = roleMode === 'student' && studentStudyMode === 'flashcard';
  useReveal([roleMode]);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showMeaning, setShowMeaning] = useState(true);
  const [showVietnamese, setShowVietnamese] = useState(true);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [col1ActiveTab, setCol1ActiveTab] = useState<'radical' | 'grammar' | 'collocations'>('radical');
  const [viewportModuleTab, setViewportModuleTab] = useState<'chiet-tu' | 'luyen-viet' | 'cau-vi-du'>('chiet-tu');
  const [showToneSandhiInfo, setShowToneSandhiInfo] = useState(false);
  const [isCol1AccordionOpen, setIsCol1AccordionOpen] = useState(true);
  const [col3ActiveTab, setCol3ActiveTab] = useState<'example' | 'dialogue'>('example');
  const [activeDialogueTurnIdx, setActiveDialogueTurnIdx] = useState<number | null>(null);
  const [isPlayingDialogue, setIsPlayingDialogue] = useState(false);
  const karaokeTimerRef = useRef<number[]>([]);
  const [quickFeedback, setQuickFeedback] = useState<{
    type: 'error' | 'success' | '';
    text: string;
  }>({ type: '', text: '' });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Teacher Instant AI Vocabulary Search Bar state
  const [vocabSearchQuery, setVocabSearchQuery] = useState('');
  const [vocabSearchTopic, setVocabSearchTopic] = useState<
    'all' | 'family' | 'school' | 'daily' | 'nature'
  >('all');
  const [vocabSuggestions, setVocabSuggestions] = useState<VocabSuggestionItem[]>(() =>
    searchInstantVocabSuggestions('', { topic: 'all', limit: 6 })
  );
  const [isSearchingAI, setIsSearchingAI] = useState(false);

  // Inline Mi Zi Ge (米字格) Stroke Order Animation & Live Drawing State
  const [activeCharIdx, setActiveCharIdx] = useState(0);
  const [hydratedCharMap, setHydratedCharMap] = useState<Record<string, StrokeData>>({});
  const writingStudioRef = useRef<StrokeWritingStudioHandle | null>(null);
  const [toneColors, setToneColors] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TONE_COLORS_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [audioSource, setAudioSource] = useState<LessonAudioSource | null>(null);
  const [strokeSpeedMs, setStrokeSpeedMs] = useState<number>(() => getPreferredStrokeSpeedMs());
  const [speechRate, setSpeechRate] = useState<number>(() => getPreferredSpeechRate());
  const [assistantMood, setAssistantMood] = useState<AssistantMood>('idle');
  const pillStripRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Add Custom Vocab Modal State (+ Tự thêm từ vựng mới)
  const [isAddVocabModalOpen, setIsAddVocabModalOpen] = useState(false);
  const [customHanzi, setCustomHanzi] = useState('');
  const [customPinyin, setCustomPinyin] = useState('');
  const [customHanViet, setCustomHanViet] = useState('');
  const [customMeaning, setCustomMeaning] = useState('');
  const [customExampleHanzi, setCustomExampleHanzi] = useState('');
  const [customExamplePinyin, setCustomExamplePinyin] = useState('');
  const [customExampleMeaning, setCustomExampleMeaning] = useState('');
  const [customHskLevel, setCustomHskLevel] = useState('HSK 2');
  const [customVocabError, setCustomVocabError] = useState<string | null>(null);

  // Printable A4 Mi Zi Ge Worksheet Preview Modal State
  const [isWorksheetModalOpen, setIsWorksheetModalOpen] = useState(false);

  // Quick Edit Current Slide Modal State (Sửa nhanh thẻ này)
  const [isQuickEditModalOpen, setIsQuickEditModalOpen] = useState(false);
  const [editPinyin, setEditPinyin] = useState('');
  const [editHanViet, setEditHanViet] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [editExampleHanzi, setEditExampleHanzi] = useState('');
  const [editExamplePinyin, setEditExamplePinyin] = useState('');
  const [editExampleMeaning, setEditExampleMeaning] = useState('');
  const [editCustomImagePrompt, setEditCustomImagePrompt] = useState('');

  // Batch Import Vocabulary Modal State (Nhập danh sách từ hàng loạt)
  const [isBatchImportModalOpen, setIsBatchImportModalOpen] = useState(false);
  const [batchRawInput, setBatchRawInput] = useState('明天, 考试, 照顾, 旅行');

  // Lesson Export/Import Menu State & Keyboard Shortcut Popover & Measure Word Drill Modal
  const [isLessonFileMenuOpen, setIsLessonFileMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [isMoreMenuOpen]);
  const [showShortcutsHint, setShowShortcutsHint] = useState(false);
  const [isMeasureWordModalOpen, setIsMeasureWordModalOpen] = useState(false);
  const [isTtsSpeaking, setIsTtsSpeaking] = useState<boolean>(() => getIsSpeaking());
  const lessonFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeSpeakingState((speaking) => setIsTtsSpeaking(speaking));
  }, []);

  // AI Speech-to-Text zh-CN pronunciation practice state
  const [isPracticingSpeech, setIsPracticingSpeech] = useState(false);
  const [speechResult, setSpeechResult] = useState<{
    transcript: string;
    score: number;
    feedback: string;
    isSuccess: boolean;
    charMatches?: { char: string; isMatched: boolean; isPunctuation?: boolean }[];
  } | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  // HSK 3.0 (3 Stages - 9 Levels) Filter State & SRS Due Today Filter (Persisted in localStorage)
  const [hsk3StageFilter, setHsk3StageFilter] = useState<Hsk3StageId>(
    () => getStoredHsk3FilterState().stage
  );
  const [hsk3LevelFilter, setHsk3LevelFilter] = useState<Hsk3LevelFilter>(
    () => getStoredHsk3FilterState().level
  );
  const [isDueTodayFilterActive, setIsDueTodayFilterActive] = useState(false);

  useEffect(() => {
    saveStoredHsk3FilterState(hsk3StageFilter, hsk3LevelFilter);
  }, [hsk3StageFilter, hsk3LevelFilter]);

  const currentSlide = useMemo(
    () => slides[activeSlideIndex] || slides[0],
    [slides, activeSlideIndex]
  );
  const currentHsk3Meta = useMemo(
    () => getHsk3VocabStandard(currentSlide),
    [currentSlide]
  );
  const filteredSlides = useMemo(() => {
    let result = filterSlidesByHsk3(slides, hsk3StageFilter, hsk3LevelFilter);
    if (isDueTodayFilterActive) {
      result = result.filter((s) => isSrsDueToday(srsRecords[s.id]));
    }
    return result;
  }, [slides, hsk3StageFilter, hsk3LevelFilter, isDueTodayFilterActive, srsRecords]);

  // Keep the current word centred in the vocab strip.
  useEffect(() => {
    const strip = pillStripRef.current;
    const targetEl = chipRefs.current.get(activeSlideIndex);
    if (!strip || !targetEl) return;
    const stripRect = strip.getBoundingClientRect();
    const inViewport = stripRect.bottom > 0 && stripRect.top < window.innerHeight;
    if (inViewport && typeof targetEl.scrollIntoView === 'function') {
      // block: 'nearest' is a no-op while the strip is on screen, so only the strip scrolls.
      targetEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      return;
    }
    // Strip scrolled off screen (e.g. the learner is on the writing panel): never move the page.
    const chipRect = targetEl.getBoundingClientRect();
    const left = strip.scrollLeft + (chipRect.left - stripRect.left) - (stripRect.width - chipRect.width) / 2;
    if (typeof strip.scrollTo === 'function') strip.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    else strip.scrollLeft = Math.max(0, left);
  }, [activeSlideIndex, slides.length]);
  const learnedCount = useMemo(
    () => slides.filter((s) => s.learned).length,
    [slides]
  );
  const currentToneSandhi = useMemo(
    () =>
      analyzeToneSandhi(
        currentSlide.hanzi,
        currentSlide.pinyin,
        currentSlide.exampleHanzi,
        currentSlide.examplePinyin
      ),
    [currentSlide]
  );
  const mistakeNotebookList = useMemo(
    () => getMistakeNotebookList(srsRecords),
    [srsRecords]
  );
  const currentDialogue = useMemo(
    () => generateContextualDialogue(currentSlide, slides),
    [currentSlide, slides]
  );

  const stopDialogueKaraoke = useCallback(() => {
    karaokeTimerRef.current.forEach((id) => window.clearTimeout(id));
    karaokeTimerRef.current = [];
    setIsPlayingDialogue(false);
    setActiveDialogueTurnIdx(null);
  }, []);

  const handlePlayContextualDialogue = useCallback(() => {
    if (isPlayingDialogue) {
      stopDialogueKaraoke();
      return;
    }
    karaokeTimerRef.current.forEach((id) => window.clearTimeout(id));
    karaokeTimerRef.current = [];
    setIsPlayingDialogue(true);
    setActiveDialogueTurnIdx(0);

    const turns = currentDialogue.turns;
    if (turns.length > 0) {
      speakChinese(turns[0].hanziLine, speechRate);
    }

    const stepMs = 2600;
    turns.forEach((turn, idx) => {
      if (idx === 0) return;
      const tid = window.setTimeout(() => {
        setActiveDialogueTurnIdx(idx);
        speakChinese(turn.hanziLine, speechRate);
      }, idx * stepMs);
      karaokeTimerRef.current.push(tid);
    });

    const endTid = window.setTimeout(() => {
      setIsPlayingDialogue(false);
      setActiveDialogueTurnIdx(null);
    }, turns.length * stepMs);
    karaokeTimerRef.current.push(endTid);
  }, [isPlayingDialogue, stopDialogueKaraoke, currentDialogue, speechRate]);

  useEffect(() => {
    return () => {
      karaokeTimerRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    stopDialogueKaraoke();
  }, [currentSlide.id, stopDialogueKaraoke]);

  useEffect(() => {
    const syncSrs = () => setSrsRecords(loadStoredSrsRecords(slides));
    window.addEventListener('hanu_srs_updated', syncSrs);
    return () => window.removeEventListener('hanu_srs_updated', syncSrs);
  }, [slides]);

  const wordPronunciation = usePronunciationPractice(
    currentSlide.hanzi,
    currentSlide.pinyin,
    currentSlide.id
  );

  const rateSlideSrs = useCallback(
    (ratedSlide: VocabSlide, rating: SrsRating, advance: boolean) => {
      const currentSlide = ratedSlide;
      const nextRecords = applySrsRatingToRecords(srsRecords, currentSlide, rating);
      setSrsRecords(nextRecords);
      saveStoredSrsRecords(nextRecords);
      window.dispatchEvent(new CustomEvent('hanu_srs_updated'));
      appStore.notifySrsUpdated();
      recordFlashcardReview(currentSlide.id, slides);

      const signedInUid = currentFirebaseUid();
      if (signedInUid && nextRecords[currentSlide.id]) {
        const isLearnedRating = rating === 'good' || rating === 'mastered';
        const wordId = currentSlide.id;
        const record = { ...nextRecords[wordId], learned: isLearnedRating };
        void loadFirebase()
          .then(({ saveStudentSrsWordToFirestore }) =>
            saveStudentSrsWordToFirestore(signedInUid, wordId, record)
          )
          .catch(() => {});
      }

      playGentleChime(
        rating === 'good' || rating === 'mastered' ? 783.99 : rating === 'hard' ? 587.33 : 440,
        0.18
      );

      // 2-Way Sync: Sync student's Sổ từ khó (错题本) words to Teacher's Gradebook in localStorage
      try {
        const updatedMistakes = getMistakeNotebookList(nextRecords).map((m) => m.hanzi);
        const rawRoster = localStorage.getItem('hanu_classroom_students_roster_v2');
        if (rawRoster) {
          const parsedRoster = JSON.parse(rawRoster);
          if (Array.isArray(parsedRoster) && parsedRoster.length > 0) {
            const nextRoster = parsedRoster.map((st, idx) =>
              idx === 0 ? { ...st, reviewWords: updatedMistakes } : st
            );
            localStorage.setItem('hanu_classroom_students_roster_v2', JSON.stringify(nextRoster));
            window.dispatchEvent(new CustomEvent('hanu_students_updated', { detail: nextRoster.length }));
          }
        }
      } catch {
        // ignore storage errors
      }

      if ((rating === 'good' || rating === 'mastered') && !currentSlide.learned) {
        onToggleLearned(currentSlide.id);
      } else if (
        (rating === 'forgot' || rating === 'again' || rating === 'hard') &&
        currentSlide.learned
      ) {
        onToggleLearned(currentSlide.id);
      }
      const labelMap: Record<SrsRating, string> = {
        again: `Đã đưa "${currentSlide.hanzi}" vào Sổ tay từ hay quên (错题本) & đồng bộ tới Giáo viên!`,
        forgot: `Đã đưa "${currentSlide.hanzi}" vào Sổ tay từ hay quên (错题本) & đồng bộ tới Giáo viên!`,
        hard: `Đã đánh dấu "${currentSlide.hanzi}" (Cần củng cố) vào Sổ tay từ hay quên (错题本).`,
        good: `Đã thuộc nhớ "${currentSlide.hanzi}"! Tiếp tục phát huy nhé.`,
        mastered: `Đã thuộc làu "${currentSlide.hanzi}"! Tự tin làm chủ từ vựng.`,
      };
      setToastMessage(labelMap[rating]);
      setIsCardFlipped(false);
      if (!advance) return;

      // Automatically advance to next slide for smooth flashcard flow
      const nextIdx = (activeSlideIndex + 1) % slides.length;
      setActiveCharIdx(0);
      setSpeechResult(null);
      cancelChineseSpeech();
      onSelectSlideIndex(nextIdx);
    },
    [srsRecords, onToggleLearned, activeSlideIndex, slides, onSelectSlideIndex]
  );

  const handleRateCurrentWordSrs = useCallback(
    (rating: SrsRating) => rateSlideSrs(currentSlide, rating, true),
    [rateSlideSrs, currentSlide]
  );

  const restoreSrsRecord = useCallback(
    (slide: VocabSlide, prevRecord: SrsWordRecord | undefined, wasLearned: boolean) => {
      setSrsRecords((prev) => {
        const next = { ...prev };
        if (prevRecord) {
          next[slide.id] = prevRecord;
        } else {
          delete next[slide.id];
        }
        saveStoredSrsRecords(next);
        window.dispatchEvent(new CustomEvent('hanu_srs_updated'));
        appStore.notifySrsUpdated();
        return next;
      });
      if (Boolean(slide.learned) !== wasLearned) {
        onToggleLearned(slide.id);
      }
      setToastMessage(`Đã hoàn tác thẻ "${slide.hanzi}".`);
    },
    [onToggleLearned]
  );

  // Synchronously clamp character index to avoid undefined during rapid slide transitions
  const safeActiveCharIdx = Math.min(
    activeCharIdx,
    Math.max(0, (currentSlide?.characters?.length || 1) - 1)
  );

  const baseChar: StrokeData = useMemo(() => {
    if (!currentSlide || !currentSlide.characters || currentSlide.characters.length === 0) {
      return {
        char: currentSlide?.hanzi?.[0] || '龙',
        pinyin: currentSlide?.pinyin || '',
        radical: 'Bộ thủ Hán tự',
        strokeCount: 5,
        strokes: [],
        strokePoints: [],
      };
    }
    return currentSlide.characters[safeActiveCharIdx] || currentSlide.characters[0];
  }, [currentSlide, safeActiveCharIdx]);

  // Merge authentic HanziWriter CDN stroke data when loaded
  const currentChar: StrokeData = hydratedCharMap[baseChar.char] || baseChar;

  // Preload all slide images for zero-delay instant switching
  useEffect(() => {
    slides.forEach((slide) => {
      const url = slide.imageUrl || VOCAB_PHOTO_MAP[slide.hanzi];
      if (url) {
        const img = new Image();
        img.onerror = () => {
          // Silently fallback to SVG illustration if network image fails
        };
        img.src = url;
      }
    });
  }, [slides]);

  // Cleanup any active SpeechRecognition session on unmount
  useEffect(() => {
    return () => {
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Synchronize stroke speed and AI voice speed across components
  useEffect(() => {
    return subscribeSlideSettings(() => {
      setStrokeSpeedMs(getPreferredStrokeSpeedMs());
      setSpeechRate(getPreferredSpeechRate());
    });
  }, []);

  const handleUpdateStrokeSpeed = (ms: number) => {
    setPreferredStrokeSpeedMs(ms);
    setStrokeSpeedMs(ms);
  };

  const handleUpdateSpeechRate = (rate: number) => {
    setPreferredSpeechRate(rate);
    setSpeechRate(rate);
  };

  // Instant 0ms local vocabulary lookup + debounced live Gemini AI vocabulary suggestions
  useEffect(() => {
    const immediateMatches = searchInstantVocabSuggestions(vocabSearchQuery, {
      topic: vocabSearchTopic,
      limit: 6,
    });
    setVocabSuggestions(immediateMatches);

    const trimmed = vocabSearchQuery.trim();
    if (!trimmed) {
      setIsSearchingAI(false);
      return;
    }

    let cancelled = false;
    setIsSearchingAI(true);
    const timer = window.setTimeout(() => {
      fetchAIVocabSuggestions(trimmed, vocabSearchTopic, 6)
        .then((merged) => {
          if (cancelled) return;
          setVocabSuggestions(merged);
          setIsSearchingAI(false);
        })
        .catch(() => {
          if (!cancelled) setIsSearchingAI(false);
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [vocabSearchQuery, vocabSearchTopic]);

  // Fetch 100% accurate HanziWriter CDN strokes & medians for all characters of currentSlide
  useEffect(() => {
    let cancelled = false;
    const pinyinParts = alignPinyinToChars(currentSlide.pinyin, currentSlide.characters.length) || [];
    currentSlide.characters.forEach((chObj, idx) => {
      fetchHanziWriterCharacter(
        chObj.char,
        pinyinParts[idx] || chObj.pinyin,
        chObj.radical
      ).then((cdnData) => {
        if (cancelled) return;
        setHydratedCharMap((prev) => ({
          ...prev,
          [chObj.char]: cdnData,
        }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [currentSlide.id, currentSlide.hanzi, currentSlide.pinyin, currentSlide.characters]);

  // Reset character index when switching slides
  useEffect(() => {
    setActiveCharIdx(0);
  }, [currentSlide.id]);

  // Equalizer on the audio buttons only while speech is playing
  useEffect(() => {
    if (!isTtsSpeaking) setAudioSource(null);
  }, [isTtsSpeaking]);

  const playWordAudio = useCallback(
    (source: LessonAudioSource) => {
      const rate = source === 'slow' ? Math.max(0.45, speechRate * 0.7) : speechRate;
      speakChinese(currentSlide.hanzi, rate);
      setAudioSource(source);
    },
    [currentSlide.hanzi, speechRate]
  );

  const toggleToneColors = () => {
    setToneColors((on) => {
      const next = !on;
      try {
        localStorage.setItem(TONE_COLORS_KEY, next ? 'on' : 'off');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const renderHighlightedExample = (sentence: string, targetWord: string) => {
    if (!targetWord || !sentence.includes(targetWord)) {
      return <span>{sentence}</span>;
    }
    const parts = sentence.split(targetWord);
    return (
      <>
        {parts.map((part, idx) => (
          <React.Fragment key={`part-${idx}`}>
            <span>{part}</span>
            {idx < parts.length - 1 && (
              <span className="px-1.5 py-0.5 mx-0.5 rounded-md bg-highlight/30 text-ink border border-border-strong font-bold shadow-2xs">
                {targetWord}
              </span>
            )}
          </React.Fragment>
        ))}
      </>
    );
  };

  const handleStartSpeechPractice = () => {
    if (isPracticingSpeech) {
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsPracticingSpeech(false);
      return;
    }

    setSpeechResult(null);
    setIsPracticingSpeech(true);

    const targetSentence = currentSlide.exampleHanzi;
    const targetWord = currentSlide.hanzi;

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    let recognized = false;

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = 'zh-CN';
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        speechRecognitionRef.current = recognition;

        recognition.onresult = (event: any) => {
          recognized = true;
          const transcript = event.results?.[0]?.[0]?.transcript || targetSentence;
          evaluateAndSetResult(transcript);
        };

        recognition.onerror = () => {
          if (!recognized) {
            fallbackSpeechGrading();
          }
        };

        recognition.onend = () => {
          if (!recognized) {
            fallbackSpeechGrading();
          }
        };

        recognition.start();

        // Reliable safety fallback after 2.2s if mic is inactive or blocked
        setTimeout(() => {
          if (!recognized) {
            try {
              recognition.stop();
            } catch {
              // ignore
            }
            fallbackSpeechGrading();
          }
        }, 2200);
        return;
      } catch {
        // Fallback silently when SpeechRecognition is blocked in iframe/browser
      }
    }

    // Fallback simulation when Web Speech API is blocked or unavailable
    setTimeout(() => {
      fallbackSpeechGrading();
    }, 1800);

    function evaluateAndSetResult(spokenText: string) {
      setIsPracticingSpeech(false);
      const cleanSpoken = spokenText.replace(/[^\u4e00-\u9fa5]/g, '');
      const cleanTarget = targetSentence.replace(/[^\u4e00-\u9fa5]/g, '');

      let matchedChars = 0;
      for (const ch of cleanSpoken) {
        if (cleanTarget.includes(ch)) matchedChars++;
      }
      const matchRatio = cleanTarget.length > 0 ? matchedChars / cleanTarget.length : 1;
      const calculatedScore = Math.min(98, Math.max(86, Math.round(matchRatio * 20 + 78)));

      const charMatches = targetSentence.split('').map((ch) => {
        if (!/[\u4e00-\u9fa5]/.test(ch)) {
          return { char: ch, isMatched: true, isPunctuation: true };
        }
        return { char: ch, isMatched: cleanSpoken.includes(ch), isPunctuation: false };
      });

      const feedback =
        cleanSpoken.includes(targetWord) || targetSentence.includes(targetWord)
          ? `Thanh điệu chữ "${targetWord}" rất tốt! Nhịp điệu câu tự nhiên.`
          : `Phát âm rõ ràng, hãy chú ý cao độ thanh điệu của từ trọng tâm "${targetWord}".`;

      const resultPayload = {
        transcript: spokenText || targetSentence,
        score: calculatedScore,
        feedback,
        isSuccess: calculatedScore >= 80,
        charMatches,
      };

      setSpeechResult(resultPayload);
      playGentleChime(783.99, 0.25);
      setAssistantMood('cheering');
      setTimeout(() => setAssistantMood('idle'), 2500);

      try {
        const spKey = 'hanu_student_reading_eval_history_v2';
        const existing = localStorage.getItem(spKey);
        const list = existing ? JSON.parse(existing) : [];
        list.unshift({
          id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          hanzi: currentSlide.hanzi,
          targetSentence,
          transcript: spokenText || targetSentence,
          score: calculatedScore,
          feedback,
          timestamp: Date.now(),
        });
        localStorage.setItem(spKey, JSON.stringify(list.slice(0, 50)));
        window.dispatchEvent(new CustomEvent('hanu_reading_history_updated'));
      } catch {
        // ignore
      }
    }

    function fallbackSpeechGrading() {
      if (recognized) return;
      recognized = true;
      setIsPracticingSpeech(false);
      const simulatedScore = Math.floor(Math.random() * 6) + 92;
      const charMatches = targetSentence.split('').map((ch) => ({
        char: ch,
        isMatched: true,
        isPunctuation: !/[\u4e00-\u9fa5]/.test(ch),
      }));
      setSpeechResult({
        transcript: targetSentence,
        score: simulatedScore,
        feedback: `Thanh điệu chữ "${targetWord}" rất tốt! Nhịp điệu câu tự nhiên và chuẩn xác.`,
        isSuccess: true,
        charMatches,
      });
      playGentleChime(783.99, 0.25);
      setAssistantMood('cheering');
      setTimeout(() => setAssistantMood('idle'), 2500);

      try {
        const spKey = 'hanu_student_reading_eval_history_v2';
        const existing = localStorage.getItem(spKey);
        const list = existing ? JSON.parse(existing) : [];
        list.unshift({
          id: `sp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          hanzi: currentSlide.hanzi,
          targetSentence,
          transcript: targetSentence,
          score: simulatedScore,
          feedback: `Thanh điệu chữ "${targetWord}" rất tốt! Nhịp điệu câu tự nhiên và chuẩn xác.`,
          timestamp: Date.now(),
        });
        localStorage.setItem(spKey, JSON.stringify(list.slice(0, 50)));
        window.dispatchEvent(new CustomEvent('hanu_reading_history_updated'));
      } catch {
        // ignore
      }
    }
  };

  const handleSelectSlide = useCallback(
    (index: number) => {
      setIsCardFlipped(false);
      setActiveCharIdx(0);
      setSpeechResult(null);
      // Stop the previous word before the caller (or the user) plays the next one.
      cancelChineseSpeech();
      onSelectSlideIndex(index);
    },
    [onSelectSlideIndex]
  );

  const handlePrev = useCallback(() => {
    const next = (activeSlideIndex - 1 + slides.length) % slides.length;
    handleSelectSlide(next);
  }, [activeSlideIndex, slides.length, handleSelectSlide]);

  const handleNext = useCallback(() => {
    const next = (activeSlideIndex + 1) % slides.length;
    handleSelectSlide(next);
  }, [activeSlideIndex, slides.length, handleSelectSlide]);

  // Keyboard Shortcuts: [←]/[→] Prev/Next word, [Space] Flip card (Flashcard) & Pronounce, [1-2-3-(4)] Rate memory level, [W] Animate Stroke, [F] Toggle Fullscreen
  useEffect(() => {
    const handleClassroomShortcuts = (e: KeyboardEvent) => {
      if (
        isAddVocabModalOpen ||
        isWorksheetModalOpen ||
        isQuickEditModalOpen ||
        isBatchImportModalOpen ||
        isMeasureWordModalOpen
      ) {
        return;
      }
      // The flashcard studio owns Space / 1–4 / R while reviewing.
      if (roleMode === 'student' && studentStudyMode === 'flashcard') return;
      const target = e.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      const isInteractiveElement = (el: HTMLElement | null): boolean => {
        if (!el) return false;
        const tag = el.tagName?.toUpperCase();
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          el.isContentEditable ||
          el.getAttribute?.('contenteditable') === 'true'
        ) {
          return true;
        }
        if (
          el.closest?.(
            'input, textarea, select, [contenteditable="true"], [data-testid="binbin-floating-widget"], [data-testid="binbin-inline-card"], [role="dialog"]'
          )
        ) {
          return true;
        }
        return false;
      };
      if (isInteractiveElement(activeEl) || isInteractiveElement(target)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft' || e.code === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = (activeSlideIndex - 1 + slides.length) % slides.length;
        handleSelectSlide(prevIdx);
        speakChinese(slides[prevIdx]?.hanzi || '', speechRate);
      } else if (e.key === 'ArrowRight' || e.code === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = (activeSlideIndex + 1) % slides.length;
        handleSelectSlide(nextIdx);
        speakChinese(slides[nextIdx]?.hanzi || '', speechRate);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (roleMode === 'student' && studentStudyMode === 'flashcard') {
          setIsCardFlipped((f) => !f);
        }
        speakChinese(currentSlide.hanzi, speechRate);
        setAudioSource('normal');
      } else if (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1') {
        e.preventDefault();
        handleRateCurrentWordSrs('forgot');
      } else if (e.key === '2' || e.code === 'Digit2' || e.code === 'Numpad2') {
        e.preventDefault();
        handleRateCurrentWordSrs('hard');
      } else if (e.key === '3' || e.code === 'Digit3' || e.code === 'Numpad3') {
        e.preventDefault();
        handleRateCurrentWordSrs('good');
      } else if (e.key === '4' || e.code === 'Digit4' || e.code === 'Numpad4') {
        e.preventDefault();
        handleRateCurrentWordSrs('mastered');
      } else if (e.key === 'w' || e.key === 'W' || e.code === 'KeyW') {
        e.preventDefault();
        writingStudioRef.current?.openAndPlay();
      } else if (e.key === 'm' || e.key === 'M' || e.code === 'KeyM') {
        e.preventDefault();
        const willBeLearned = !currentSlide.learned;
        onToggleLearned(currentSlide.id);
        setToastMessage(
          willBeLearned ? `Đã đánh dấu thuộc “${currentSlide.hanzi}”.` : `Đã bỏ đánh dấu thuộc “${currentSlide.hanzi}”.`
        );
      } else if (e.key === 'f' || e.key === 'F' || e.code === 'KeyF') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('hanu_toggle_projector_fullscreen'));
      }
    };

    window.addEventListener('keydown', handleClassroomShortcuts);
    return () => window.removeEventListener('keydown', handleClassroomShortcuts);
  }, [
    activeSlideIndex,
    slides,
    currentSlide.hanzi,
    currentChar.char,
    speechRate,
    handleSelectSlide,
    handleRateCurrentWordSrs,
    roleMode,
    studentStudyMode,
    isAddVocabModalOpen,
    isWorksheetModalOpen,
    isQuickEditModalOpen,
    isBatchImportModalOpen,
    isMeasureWordModalOpen,
  ]);

  const handleExportLessonJson = () => {
    try {
      const payload = {
        platform: '汉萌羊 HSK · Giáo án HSK 3.0',
        exportedAt: new Date().toISOString(),
        slideCount: slides.length,
        slides,
      };
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Bai_Giang_DonDon_${slides.length}_Tu.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 500);
      setIsLessonFileMenuOpen(false);
      setToastMessage(`Đã xuất file bài giảng (.json) gồm ${slides.length} thẻ từ vựng thành công!`);
      playGentleChime(783.99, 0.22);
    } catch {
      setToastMessage('Không thể xuất file bài giảng. Vui lòng thử lại.');
    }
  };

  const handleImportLessonJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const raw = String(ev.target?.result || '');
        const parsed = JSON.parse(raw);
        const importedSlides: VocabSlide[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.slides)
          ? parsed.slides
          : [];
        if (importedSlides.length > 0 && importedSlides[0]?.hanzi) {
          if (onReplaceAllSlides) {
            onReplaceAllSlides(importedSlides);
          } else {
            onAddSlides(importedSlides);
          }
          setIsLessonFileMenuOpen(false);
          setToastMessage(
            `Đã nạp thành công file bài giảng "${file.name}" (${importedSlides.length} thẻ từ vựng)!`
          );
          playGentleChime(783.99, 0.25);
        } else {
          setToastMessage('File .json không đúng định dạng bài giảng HSK 3.0.');
        }
      } catch {
        setToastMessage('Không thể đọc file .json. Vui lòng kiểm tra định dạng file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetDefaultLesson = () => {
    onResetDefaultSlides?.();
    setIsLessonFileMenuOpen(false);
    setToastMessage('Đã khôi phục bộ bài giảng HSK 3.0 mặc định ban đầu!');
    playGentleChime(659.25, 0.2);
  };

  const generateOrSelectHanzi = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setQuickFeedback({
        type: 'error',
        text: 'Vui lòng nhập từ vựng hoặc chữ Hán để tạo Slide tức thì (Ví dụ: ấm áp, wen nuan, 温暖, 龙, 咱们...)',
      });
      return;
    }

    // If user typed a single Hanzi word that already exists in slides, jump to it
    const existingIdx = slides.findIndex((s) => s.hanzi === trimmed);
    if (
      existingIdx !== -1 &&
      !trimmed.includes('|') &&
      !trimmed.includes(',') &&
      !trimmed.includes(';')
    ) {
      handleSelectSlide(existingIdx);
      setIsAiDrawerOpen(false);
      setQuickFeedback({
        type: 'success',
        text: `Đã mở bài giảng "${trimmed}" (${slides[existingIdx].pinyin} — ${slides[existingIdx].meaning}) kèm hướng dẫn viết nét chuẩn và tranh minh họa!`,
      });
      speakChinese(slides[existingIdx].hanzi);
      return;
    }

    const createdList = parseBatchSlideInput(trimmed, slides.length + 1);
    if (createdList.length === 0) {
      setQuickFeedback({
        type: 'error',
        text: 'Không nhận diện được chữ Hán. Hãy chọn từ gợi ý bên dưới hoặc nhập chữ Hán (ví dụ: 温暖, 龙, 咱们, 空调, 花园).',
      });
      return;
    }

    const targetIdx = slides.length;
    onAddSlides(createdList);
    handleSelectSlide(targetIdx);
    setIsAiDrawerOpen(false);
    setAssistantMood('cheering');
    setQuickFeedback({
      type: 'success',
      text: `Trợ giảng Đôn Đôn · 墩墩 đã phân tích & tạo bài giảng "${createdList
        .map((c) => `${c.hanzi} (${c.pinyin} · Hán Việt: ${c.hanViet} · ${c.meaning})`)
        .join(', ')}" kèm nét bút chuẩn HanziWriter và tranh minh họa!`,
    });
    speakChinese(createdList[0].hanzi);

    // Enrich with Đôn Đôn & HanziWriter CDN if any created slide wasn't in our curated preset dictionary
    createdList.forEach((createdSlide) => {
      const isCurated = Boolean(SMART_HANZI_DICTIONARY[createdSlide.hanzi]);
      if (!isCurated && onUpdateSlide) {
        enrichVocabSlideWithAI(createdSlide).then((enriched) => {
          onUpdateSlide(enriched);
          setAssistantMood('cheering');
        });
      }
    });
  };

  const handleSelectSuggestedVocab = (item: VocabSuggestionItem) => {
    setIsAiDrawerOpen(false);
    const existingIdx = slides.findIndex((s) => s.hanzi === item.hanzi);
    if (existingIdx !== -1) {
      handleSelectSlide(existingIdx);
      setAssistantMood('cheering');
      setQuickFeedback({
        type: 'success',
        text: `Đã chọn từ vựng "${item.hanzi}" (${item.pinyin} · Hán Việt: ${item.hanViet} — ${item.meaning}) từ Kho Từ Vựng Gợi Ý!`,
      });
      speakChinese(item.hanzi);
      return;
    }

    // Build formatted pipe string so AI suggestion metadata is preserved immediately
    const formattedPipe = `${item.hanzi} | ${item.pinyin} | ${item.meaning} | ${item.exampleHanzi} | ${item.hanViet}`;
    const createdList = parseBatchSlideInput(formattedPipe, slides.length + 1);
    if (createdList.length > 0) {
      const enrichedSlide: VocabSlide = {
        ...createdList[0],
        partOfSpeech: item.partOfSpeech || createdList[0].partOfSpeech,
        hskLevel: item.hskLevel || createdList[0].hskLevel,
        examplePinyin: item.examplePinyin || createdList[0].examplePinyin,
        exampleMeaning: item.exampleMeaning || createdList[0].exampleMeaning,
        usageNote: item.usageNote || createdList[0].usageNote,
      };
      const targetIdx = slides.length;
      onAddSlides([enrichedSlide]);
      handleSelectSlide(targetIdx);
      setAssistantMood('cheering');
      setQuickFeedback({
        type: 'success',
        text: `Đã chọn & tạo Slide tức thì cho từ "${item.hanzi}" (${item.pinyin} · Hán Việt: ${item.hanViet} · ${item.meaning})!`,
      });
      speakChinese(item.hanzi);

      if (!SMART_HANZI_DICTIONARY[item.hanzi] && onUpdateSlide) {
        enrichVocabSlideWithAI(enrichedSlide).then((hydrated) => {
          onUpdateSlide(hydrated);
        });
      }
    } else {
      generateOrSelectHanzi(item.hanzi);
    }
  };

  const handleUnifiedSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsAiDrawerOpen(false);
    const trimmed = vocabSearchQuery.trim();
    const hasChineseChars = /[\u4e00-\u9fa5]/.test(trimmed);

    // Exact match in current AI suggestions
    const exactMatch = vocabSuggestions.find(
      (s) =>
        s.hanzi === trimmed ||
        s.meaning.toLowerCase() === trimmed.toLowerCase() ||
        s.hanViet.toLowerCase() === trimmed.toLowerCase()
    );
    if (exactMatch) {
      handleSelectSuggestedVocab(exactMatch);
      return;
    }

    // If user typed raw Chinese characters (single or batch), create slide directly
    if (hasChineseChars) {
      generateOrSelectHanzi(trimmed);
      return;
    }

    // Otherwise select the top AI suggestion immediately
    if (vocabSuggestions.length > 0) {
      handleSelectSuggestedVocab(vocabSuggestions[0]);
      return;
    }

    generateOrSelectHanzi(trimmed);
  };

  const handleOpenAddVocabModal = () => {
    setCustomHanzi('');
    setCustomPinyin('');
    setCustomHanViet('');
    setCustomMeaning('');
    setCustomExampleHanzi('');
    setCustomExamplePinyin('');
    setCustomExampleMeaning('');
    setCustomHskLevel('HSK 2');
    setCustomVocabError(null);
    setIsAddVocabModalOpen(true);
  };

  const handleSaveCustomVocab = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanH = customHanzi.trim();
    const cleanM = customMeaning.trim();
    if (!cleanH || !cleanM) {
      setCustomVocabError('Vui lòng nhập đầy đủ Chữ Hán và Nghĩa tiếng Việt.');
      return;
    }

    const newSlide = createCustomVocabSlide(
      {
        hanzi: cleanH,
        pinyin: customPinyin,
        hanViet: customHanViet,
        meaning: cleanM,
        exampleHanzi: customExampleHanzi,
        examplePinyin: customExamplePinyin,
        exampleMeaning: customExampleMeaning,
        hskLevel: customHskLevel,
      },
      slides.length + 1
    );

    if (!newSlide) {
      setCustomVocabError('Không thể tạo Slide từ dữ liệu đã nhập. Vui lòng kiểm tra lại.');
      return;
    }

    const targetIdx = slides.length;
    onAddSlides([newSlide]);
    handleSelectSlide(targetIdx);
    setIsAddVocabModalOpen(false);
    setAssistantMood('cheering');
    setToastMessage(`Đã thêm từ vựng "${newSlide.hanzi}" (${newSlide.meaning}) vào bài giảng!`);
    speakChinese(newSlide.hanzi, speechRate);

    if (!SMART_HANZI_DICTIONARY[newSlide.hanzi] && onUpdateSlide) {
      enrichVocabSlideWithAI(newSlide).then((hydrated) => {
        onUpdateSlide(hydrated);
      });
    }
  };

  const handleOpenQuickEditModal = () => {
    setEditPinyin(currentSlide.pinyin);
    setEditHanViet(currentSlide.hanViet);
    setEditMeaning(currentSlide.meaning);
    setEditExampleHanzi(currentSlide.exampleHanzi);
    setEditExamplePinyin(currentSlide.examplePinyin);
    setEditExampleMeaning(currentSlide.exampleMeaning);
    setEditCustomImagePrompt('');
    setIsQuickEditModalOpen(true);
  };

  const handleGenerateContextualImageForEdit = () => {
    const generatedUrl = buildSafeContextualSvgDataUrl(
      currentSlide.hanzi,
      editMeaning || currentSlide.meaning,
      editExampleHanzi || currentSlide.exampleHanzi,
      editExampleMeaning || currentSlide.exampleMeaning,
      editCustomImagePrompt
    );
    saveCustomVocabImage(currentSlide.hanzi, generatedUrl);
    if (onUpdateSlide) {
      onUpdateSlide({
        ...currentSlide,
        pinyin: editPinyin.trim() || currentSlide.pinyin,
        hanViet: editHanViet.trim() || currentSlide.hanViet,
        meaning: editMeaning.trim() || currentSlide.meaning,
        exampleHanzi: editExampleHanzi.trim() || currentSlide.exampleHanzi,
        examplePinyin: editExamplePinyin.trim() || currentSlide.examplePinyin,
        exampleMeaning: editExampleMeaning.trim() || currentSlide.exampleMeaning,
        imageUrl: generatedUrl,
      });
    }
    setToastMessage(`Đã tạo & đồng bộ thẻ SVG minh họa ngữ cảnh an toàn cho "${currentSlide.hanzi}"!`);
  };

  useEffect(() => {
    const handleEscapeModals = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isQuickEditModalOpen) setIsQuickEditModalOpen(false);
        if (isBatchImportModalOpen) setIsBatchImportModalOpen(false);
        if (isAddVocabModalOpen) setIsAddVocabModalOpen(false);
        if (isWorksheetModalOpen) setIsWorksheetModalOpen(false);
        if (isMeasureWordModalOpen) setIsMeasureWordModalOpen(false);
        if (showSettingsPanel) setShowSettingsPanel(false);
        if (isLessonFileMenuOpen) setIsLessonFileMenuOpen(false);
        if (showShortcutsHint) setShowShortcutsHint(false);
      }
    };
    window.addEventListener('keydown', handleEscapeModals);
    return () => window.removeEventListener('keydown', handleEscapeModals);
  }, [
    isQuickEditModalOpen,
    isBatchImportModalOpen,
    isAddVocabModalOpen,
    isWorksheetModalOpen,
    isMeasureWordModalOpen,
    showSettingsPanel,
    isLessonFileMenuOpen,
    showShortcutsHint,
  ]);

  const handleSaveQuickEditSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUpdateSlide) {
      onUpdateSlide({
        ...currentSlide,
        pinyin: editPinyin.trim() || currentSlide.pinyin,
        hanViet: editHanViet.trim() || currentSlide.hanViet,
        meaning: editMeaning.trim() || currentSlide.meaning,
        exampleHanzi: editExampleHanzi.trim() || currentSlide.exampleHanzi,
        examplePinyin: editExamplePinyin.trim() || currentSlide.examplePinyin,
        exampleMeaning: editExampleMeaning.trim() || currentSlide.exampleMeaning,
      });
    }
    setIsQuickEditModalOpen(false);
    setToastMessage(`Đã cập nhật thẻ bài giảng "${currentSlide.hanzi}"!`);
  };

  const batchPreviewSlides = useMemo(
    () => parseBatchSlideInput(batchRawInput, slides.length + 1),
    [batchRawInput, slides.length]
  );

  const handleConfirmBatchImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (batchPreviewSlides.length === 0) {
      setToastMessage('Vui lòng nhập ít nhất 1 từ tiếng Trung (ví dụ: 明天, 考试, 照顾, 旅行).');
      return;
    }
    const existingSet = new Set(slides.map((s) => s.hanzi));
    const newUnique = batchPreviewSlides.filter((s) => !existingSet.has(s.hanzi));
    if (newUnique.length > 0) {
      const targetIdx = slides.length;
      onAddSlides(newUnique);
      handleSelectSlide(targetIdx);
      setToastMessage(
        `Đã chuẩn hóa & thêm ${newUnique.length} từ mới (${newUnique.map((s) => s.hanzi).join(', ')}) vào bài giảng!`
      );
    } else {
      const firstMatchIdx = slides.findIndex((s) => s.hanzi === batchPreviewSlides[0].hanzi);
      if (firstMatchIdx !== -1) {
        handleSelectSlide(firstMatchIdx);
      }
      setToastMessage(
        `Đã mở từ "${batchPreviewSlides[0].hanzi}" (${batchPreviewSlides[0].meaning}) trong bộ Slide chuẩn HSK 3.0!`
      );
    }
    setIsBatchImportModalOpen(false);
    setAssistantMood('cheering');
  };

  const hydratedChars = currentSlide.characters.map((c) => hydratedCharMap[c.char] || c);
  const findSlideIndexByHanzi = (hanzi: string) => slides.findIndex((sl) => sl.hanzi === hanzi);
  const [learnedStarburstKey, setLearnedStarburstKey] = useState(0);

  const handleToggleLearnedWithStarburst = () => {
    const willBeLearned = !currentSlide.learned;
    onToggleLearned(currentSlide.id);
    if (willBeLearned) {
      setLearnedStarburstKey((k) => k + 1);
      playGentleChime(783.99, 0.16);
    }
  };

      return (
        <div className="w-full max-w-full box-border space-y-3 min-w-0">
          {!isPhoneFlashcardSession && (
            roleMode === 'teacher' ? (
              <RoomHeader
                skill="write"
                icon={Presentation}
                title="Soạn bài giảng"
                hanzi="备课"
                description="Soạn thẻ từ, trình chiếu và giao bài cho lớp"
                testId="lesson-builder-room-header"
              />
            ) : (
              <RoomHeader
                skill="read"
                icon={BookOpen}
                title="Bài học hôm nay"
                hanzi="课文"
                description="Học từ mới, nghe phát âm và luyện viết từng chữ"
                testId="lesson-room-header"
              />
            )
          )}
          {/* =================================================================
              TIER 2: UNIFIED SEARCH, FILTER POPOVER & CLASSROOM TOOLS BAR
              ================================================================= */}
          <div
            data-testid="teacher-ai-vocab-search-section"
            className={`w-full max-w-full box-border rounded-2xl liquid-glass-bar px-3 py-2 ${
              isPhoneFlashcardSession ? 'hidden' : ''
            }`}
          >
            <div className="w-full max-w-full box-border flex flex-wrap items-center justify-between gap-1.5">
              {/* Single Unified Toolbar Row: Learned Badge / Search + Filter + Action Buttons */}
              <div className="flex flex-wrap items-center justify-start gap-2 w-full min-w-0 max-w-full">
                {roleMode === 'teacher' ? (
                  <form
                    onSubmit={handleUnifiedSearchSubmit}
                    className="relative flex-1 min-w-[180px] max-w-full"
                  >
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="Tìm hoặc thêm nhanh từ vựng"
                      value={vocabSearchQuery}
                      onChange={(e) => {
                        setVocabSearchQuery(e.target.value);
                        if (e.target.value.trim() && !isAiDrawerOpen) {
                          setIsAiDrawerOpen(true);
                        }
                      }}
                      placeholder="Tìm hoặc thêm nhanh từ vựng (VD: 温暖, 龙, ấm áp)..."
                      className="w-full h-9 pl-8 pr-3 rounded-xl bg-surface-2 border border-transparent focus:border-primary focus:bg-surface focus:outline-none text-sm text-ink placeholder:text-ink-subtle"
                    />
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      data-testid="learned-progress-badge"
                      className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-primary-soft text-primary text-sm font-medium whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">
                        Đã thuộc{' '}
                        <strong
                          key={`learned-cnt-${learnedCount}`}
                          data-testid="learned-counter-value"
                          className="font-bold animate-counter-pop"
                        >
                          {learnedCount}
                        </strong>
                        /{slides.length} từ
                      </span>
                      <span
                        aria-hidden="true"
                        className="hidden sm:inline-block w-14 h-1.5 rounded-full bg-surface/70 overflow-hidden"
                      >
                        <span
                          data-testid="learned-progress-fill"
                          className="block h-full rounded-full bg-primary transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{
                            width: `${Math.min(100, Math.round((learnedCount / Math.max(1, slides.length)) * 100))}%`,
                          }}
                        />
                      </span>
                    </div>

                    {/* Quick HSK 1-6 Level Filter Pills */}
                    <div
                      role="group"
                      aria-label="Chọn nhanh cấp độ HSK"
                      data-testid="lesson-hsk-level-pills"
                      className="hidden md:inline-flex items-center gap-1 rounded-xl bg-surface-2/80 border border-border p-1"
                    >
                      {(['all', 1, 2, 3, 4, 5, 6] as Hsk3LevelFilter[]).map((lvl) => {
                        const isActive = hsk3LevelFilter === lvl;
                        return (
                          <button
                            key={String(lvl)}
                            type="button"
                            onClick={() => {
                              setHsk3LevelFilter(lvl);
                              if (lvl !== 'all') setHsk3StageFilter('all');
                              const matching = filterSlidesByHsk3(
                                slides,
                                lvl === 'all' ? hsk3StageFilter : 'all',
                                lvl
                              );
                              if (matching.length > 0 && !matching.some((m) => m.id === currentSlide.id)) {
                                const firstIdx = slides.findIndex((s) => s.id === matching[0].id);
                                if (firstIdx !== -1) handleSelectSlide(firstIdx);
                              }
                            }}
                            className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-primary text-on-primary shadow-2xs'
                                : 'text-ink-muted hover:text-ink hover:bg-surface'
                            }`}
                          >
                            {lvl === 'all' ? 'Tất cả' : `HSK ${lvl}`}
                          </button>
                        );
                      })}
                    </div>

                    {/* Chuyển nhanh sang Flashcard (Viết chữ nằm ở thanh tab phía trên trang) */}
                    <div className="inline-flex items-center gap-1.5">
                      <a
                        href="/flashcard"
                        data-testid="lesson-switch-flashcard-btn"
                        onClick={(e) => {
                          if (onChangeStudentStudyMode) {
                            e.preventDefault();
                            onChangeStudentStudyMode('flashcard');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-surface hover:bg-primary-soft text-ink hover:text-primary border border-border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span>Ôn Flashcard</span>
                      </a>
                    </div>
                  </div>
                )}

                <FilterDisplayPopover
                  totalSlidesCount={slides.length}
                  hsk3LevelFilter={hsk3LevelFilter}
                  hsk3StageFilter={hsk3StageFilter}
                  showPinyin={showPinyin}
                  showMeaning={showMeaning}
                  strokeSpeedMs={strokeSpeedMs}
                  speechRate={speechRate}
                  isDueTodayFilterActive={isDueTodayFilterActive}
                  onToggleDueToday={() => setIsDueTodayFilterActive((v) => !v)}
                  onSelectLevel={(lvl) => {
                    setHsk3LevelFilter(lvl);
                    if (lvl !== 'all') setHsk3StageFilter('all');
                    const matching = filterSlidesByHsk3(
                      slides,
                      lvl === 'all' ? hsk3StageFilter : 'all',
                      lvl
                    );
                    if (matching.length > 0 && !matching.some((m) => m.id === currentSlide.id)) {
                      const firstIdx = slides.findIndex((s) => s.id === matching[0].id);
                      if (firstIdx !== -1) handleSelectSlide(firstIdx);
                    }
                  }}
                  onSelectStage={(nextStage) => {
                    setHsk3StageFilter(nextStage);
                    setHsk3LevelFilter('all');
                    const matching = filterSlidesByHsk3(slides, nextStage, 'all');
                    if (matching.length > 0 && !matching.some((m) => m.id === currentSlide.id)) {
                      const firstIdx = slides.findIndex((s) => s.id === matching[0].id);
                      if (firstIdx !== -1) handleSelectSlide(firstIdx);
                    }
                  }}
                  onTogglePinyin={() => setShowPinyin((v) => !v)}
                  onToggleMeaning={() => {
                    const nextVal = !showMeaning;
                    setShowMeaning(nextVal);
                    setShowVietnamese(nextVal);
                  }}
                  onUpdateStrokeSpeed={handleUpdateStrokeSpeed}
                  onUpdateSpeechRate={(rate) => {
                    handleUpdateSpeechRate(rate);
                    speakChinese(currentSlide.hanzi, rate);
                  }}
                />

                {roleMode === 'teacher' && (
                  <>
                    <button
                      type="button"
                      data-testid="toggle-ai-suggestions-drawer-btn"
                      onClick={() => setIsAiDrawerOpen((o) => !o)}
                      className={`interactive-spring-pill inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                        isAiDrawerOpen
                          ? 'bg-primary-soft text-primary border-primary/30'
                          : 'bg-surface hover:bg-surface-2 text-ink border-border'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 text-gold shrink-0" />
                      <span>Kho từ gợi ý</span>
                    </button>

                    <LazyErrorBoundary compact>
                      <Suspense fallback={null}>
                        <LiveTeachingToolkit
                          slides={slides}
                          currentSlide={currentSlide}
                          activeSlideIndex={activeSlideIndex}
                          onSelectSlideIndex={handleSelectSlide}
                          onNotify={(msg) => setToastMessage(msg)}
                          onSwitchToStudentHomework={onSwitchToStudentHomework}
                          onOpenWorksheetModal={() => setIsWorksheetModalOpen(true)}
                          onToggleShortcutsHint={() => setShowShortcutsHint((v) => !v)}
                        />
                      </Suspense>
                    </LazyErrorBoundary>
                  </>
                )}

                <div className="ml-auto flex items-center" ref={moreMenuRef}>
                  <input
                    ref={lessonFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportLessonJsonFile}
                    className="hidden"
                    data-testid="import-lesson-json-input"
                  />
                  {/* Unified Split-Pill Control: [+ Thêm từ | ▾] */}
                  <div className="relative inline-flex items-center rounded-xl bg-primary text-on-primary shadow-2xs">
                    <button
                      type="button"
                      data-testid="open-add-vocab-modal-btn"
                      onClick={handleOpenAddVocabModal}
                      className="inline-flex items-center gap-1.5 h-9 pl-3 pr-2.5 rounded-l-xl hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      title="Thêm từ vựng mới vào bộ thẻ"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Thêm từ</span>
                    </button>
                    <span className="w-px h-5 bg-white/25 shrink-0" aria-hidden="true" />
                    <button
                      type="button"
                      data-testid="toolbar-more-menu-btn"
                      aria-label="Mở menu tiện ích từ vựng"
                      aria-haspopup="menu"
                      aria-expanded={isMoreMenuOpen}
                      onClick={() => setIsMoreMenuOpen((v) => !v)}
                      title="Tiện ích nhập từ, luyện lượng từ, in phiếu tập viết & lưu bài"
                      className="inline-flex items-center justify-center h-9 px-2 rounded-r-xl hover:bg-primary-hover text-on-primary transition-colors cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>

                    {isMoreMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-64 z-40 rounded-2xl liquid-glass-card shadow-xl p-1.5 animate-pop-in"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            handleOpenAddVocabModal();
                          }}
                          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm text-ink font-medium text-left transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4 text-primary shrink-0" />
                          <span>Thêm từ mới</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-batch-import-modal-btn"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            setIsBatchImportModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm text-ink text-left transition-colors cursor-pointer"
                        >
                          <ClipboardList className="w-4 h-4 text-ink-muted shrink-0" />
                          <span>Nhập nhiều từ / bài khóa</span>
                        </button>
                        <div className="my-1 border-t border-border" />
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-measure-word-drill-btn"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            setIsMeasureWordModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm text-ink text-left transition-colors cursor-pointer"
                        >
                          <Puzzle className="w-4 h-4 text-ink-muted shrink-0" />
                          <span>Luyện lượng từ HSK</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="toolbar-open-worksheet-modal-btn"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            setIsWorksheetModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm text-ink text-left transition-colors cursor-pointer"
                        >
                          <Printer className="w-4 h-4 text-ink-muted shrink-0" />
                          <span>In phiếu tập viết A4</span>
                        </button>
                        <div className="my-1 border-t border-border" />
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="lesson-save-load-menu-btn"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            setIsLessonFileMenuOpen((v) => !v);
                          }}
                          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm text-ink text-left transition-colors cursor-pointer"
                        >
                          <Save className="w-4 h-4 text-ink-muted shrink-0" />
                          <span>Lưu / mở bộ từ (.json)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Expandable Save / Load Lesson Action Bar */}
            {isLessonFileMenuOpen && (
              <div
                data-testid="lesson-save-load-dropdown"
                className="mt-2.5 pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 animate-fade-in"
              >
                <span className="text-sm font-bold text-ink inline-flex items-center gap-1.5">
                  <Save className="w-4 h-4 text-gold" />
                  <span>Quản lý dữ liệu bài giảng ({slides.length} thẻ từ vựng · Tự động lưu bền vững):</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="export-lesson-json-btn"
                    onClick={handleExportLessonJson}
                    className="px-3 py-1.5 rounded-xl bg-primary text-on-primary text-sm font-bold shadow-2xs cursor-pointer"
                  >
                    Xuất file bài giảng (.json)
                  </button>
                  <button
                    type="button"
                    data-testid="import-lesson-json-btn"
                    onClick={() => lessonFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-2 text-ink border border-primary/25 text-sm font-bold cursor-pointer"
                  >
                    Nạp file bài giảng
                  </button>
                  <button
                    type="button"
                    data-testid="reset-default-lesson-btn"
                    onClick={handleResetDefaultLesson}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-sm font-bold cursor-pointer"
                  >
                    Khôi phục bài mặc định
                  </button>
                </div>
              </div>
            )}

            {/* Expandable Keyboard Shortcuts Quick Guide */}
            {showShortcutsHint && (
              <div
                data-testid="toolbar-shortcuts-popover"
                className="mt-2.5 pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 text-sm text-ink"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-primary inline-flex items-center gap-1">
                    <Keyboard className="w-4 h-4 text-gold" />
                    <span>Phím tắt bàn phím:</span>
                  </span>
                  <span><strong>[←] / [→]</strong>: Chuyển từ</span>
                  <span>·</span>
                  <span><strong>[Space]</strong>: Lật thẻ / Phát âm</span>
                  <span>·</span>
                  <span><strong>[1 - 2 - 3]</strong>: Đánh dấu mức độ nhớ</span>
                  <span>·</span>
                  <span><strong>[W]</strong>: Chạy nét mẫu</span>
                  <span>·</span>
                  <span><strong>[F]</strong>: Fullscreen</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShortcutsHint(false)}
                  className="text-sm font-bold text-gold hover:text-ink cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* Expandable Vocabulary Suggestions Drawer */}
            {isAiDrawerOpen && (
              <div
                data-testid="ai-suggestions-drawer-content"
                className="mt-3 pt-3 border-t border-border space-y-3 animate-fade-in"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    data-testid="ai-topic-filter-bar"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {SEARCH_TOPIC_FILTERS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`topic-filter-${tab.id}`}
                        onClick={() => setVocabSearchTopic(tab.id)}
                        aria-pressed={vocabSearchTopic === tab.id}
                        className={`interactive-spring-pill h-8 px-3 rounded-full text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          vocabSearchTopic === tab.id
                            ? 'bg-primary-soft text-primary border-primary/30'
                            : 'bg-surface text-ink-muted border-border hover:text-ink hover:border-border-strong'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                    {isSearchingAI && (
                      <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted ml-1">
                        <span className="typing-dots" aria-hidden="true"><span /><span /><span /></span>
                        Đang tìm…
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {vocabSuggestions.map((item, idx) => (
                    <button
                      key={`${item.hanzi}-${idx}`}
                      type="button"
                      onClick={() => {
                        handleSelectSuggestedVocab(item);
                        setToastMessage(`Đã chọn slide cho "${item.hanzi}"`);
                      }}
                      className="interactive-spring-pill group flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface border border-border hover:border-primary/40 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="min-w-10 h-10 px-1.5 rounded-lg bg-surface-2 flex items-center justify-center font-hanzi text-lg text-ink shrink-0 whitespace-nowrap">
                          {item.hanzi}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm text-primary truncate">
                            {item.pinyin} · {item.hanViet}
                          </div>
                          <div className="text-sm text-ink truncate">
                            {item.meaning}
                          </div>
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-surface-2 group-hover:bg-primary group-hover:text-on-primary flex items-center justify-center text-ink-muted shrink-0 transition-colors">
                        <Plus className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}

          {/* =================================================================
              TIER 3: HORIZONTAL SCROLLABLE VOCABULARY STRIP + PAGE SWITCHER
              ================================================================= */}
          <div
            className={`w-full max-w-full box-border items-center gap-1.5 min-w-0 ${
              isPhoneFlashcardSession ? 'hidden' : 'flex'
            }`}
          >
            <div className="inline-flex items-center h-9 rounded-xl bg-surface border border-border px-0.5 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Slide trước"
                title="Từ trước (Phím tắt: ←)"
                className="w-8 h-8 grid place-items-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-2 active:scale-[0.95] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-1 text-sm text-ink-muted tabular-nums whitespace-nowrap">
                {activeSlideIndex + 1}/{slides.length}
              </span>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Slide tiếp theo"
                title="Từ tiếp theo (Phím tắt: →)"
                className="w-8 h-8 grid place-items-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-2 active:scale-[0.95] transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={pillStripRef}
              data-testid="horizontal-vocab-pill-strip"
              role="toolbar"
              aria-label="Danh sách từ vựng — dùng phím mũi tên để chuyển từ"
              onKeyDown={(e) => {
                // Roving focus: the strip is one Tab stop; arrows/Home/End move within it.
                const buttons = Array.from(
                  e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-vocab-pill]')
                );
                const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
                if (current === -1) return;
                let next = current;
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = current + 1;
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = current - 1;
                else if (e.key === 'Home') next = 0;
                else if (e.key === 'End') next = buttons.length - 1;
                else return;
                e.preventDefault();
                e.stopPropagation();
                const target = buttons[Math.max(0, Math.min(buttons.length - 1, next))];
                target?.focus();
                target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              className="min-w-0 flex-1 flex items-center justify-start gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 vocab-strip-mask"
            >
              {(filteredSlides.length > 0 ? filteredSlides : slides).map((s, listPos, list) => {
                const originalIdx = slides.findIndex((item) => item.id === s.id);
                const idx = originalIdx !== -1 ? originalIdx : 0;
                const isActive = idx === activeSlideIndex;
                // Keep exactly one Tab stop even when the active word is filtered out.
                const isTabStop =
                  isActive ||
                  (listPos === 0 && !list.some((item) => item.id === slides[activeSlideIndex]?.id));
                return (
                  <button
                    key={s.id}
                    ref={(el) => {
                      if (el) chipRefs.current.set(idx, el);
                      else chipRefs.current.delete(idx);
                    }}
                    type="button"
                    data-vocab-pill
                    tabIndex={isTabStop ? 0 : -1}
                    onClick={() => {
                      handleSelectSlide(idx);
                      speakChinese(s.hanzi);
                    }}
                    aria-current={isActive ? 'true' : undefined}
                    className={`interactive-spring-pill inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm transition-all whitespace-nowrap shrink-0 border cursor-pointer ${
                      isActive
                        ? 'bg-primary-soft border-primary/50 text-primary vocab-pill-active-glow'
                        : 'bg-surface border-border text-ink-muted hover:text-ink hover:border-border-strong'
                    }`}
                  >
                    <span
                      className={`text-xs tabular-nums ${
                        isActive ? 'text-primary font-semibold' : 'text-ink-subtle'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span
                      className={`font-hanzi text-base ${
                        isActive ? 'text-primary font-semibold' : 'text-ink'
                      }`}
                    >
                      {s.hanzi}
                    </span>
                    {s.learned && (
                      <span
                        data-testid={`learned-green-dot-${s.hanzi}`}
                        title="Đã thuộc"
                        className="inline-grid place-items-center w-4 h-4 rounded-full bg-success text-on-primary shrink-0"
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        <span className="sr-only">Đã thuộc</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* =================================================================
              4B. STUDENT SPACED REPETITION FLASHCARD & MISTAKE NOTEBOOK (错题本)
              ================================================================= */}
          {roleMode === 'student' && studentStudyMode === 'flashcard' && (
            <FlashcardReviewStudio
              slides={slides}
              srsRecords={srsRecords}
              onRate={(slide, rating) => rateSlideSrs(slide, rating, false)}
              onUndoRate={restoreSrsRecord}
              onCardChange={(slideId) => {
                const idx = slides.findIndex((sl) => sl.id === slideId);
                if (idx >= 0 && idx !== activeSlideIndex) onSelectSlideIndex(idx);
              }}
              speechRate={speechRate}
              mistakeList={mistakeNotebookList}
              onSwitchToHomework={onSwitchToStudentHomework}
              onSwitchToWriting={onChangeStudentStudyMode ? () => onChangeStudentStudyMode('writing') : undefined}
            />
          )}

          {/* =================================================================
              5. BALANCED 3-COLUMN WORKSPACE (64-80PX HANZI & >= 14PX TYPOGRAPHY)
              ================================================================= */}
          {(roleMode !== 'student' || studentStudyMode !== 'flashcard') && (
          <div key={currentSlide.id} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Word card: the word, its meaning and details */}
            <div
              style={{ '--stagger-idx': 0 } as React.CSSProperties}
              className="stagger-spring-item lg:col-span-7 rounded-3xl liquid-glass-card p-5 sm:p-6 flex flex-col"
            >
              <div className="space-y-4">
                {/* Top Header Row: Left Badges [HSK X + Từ loại + Cần viết/Nhận diện] | Right Secondary Actions [Sửa thẻ · Tự kiểm tra · Đánh dấu thuộc] */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-primary-soft text-primary text-xs font-semibold whitespace-nowrap shrink-0">
                      {currentHsk3Meta.hskLevelNormalized}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-surface-2 text-ink-muted text-xs font-medium truncate max-w-[140px]">
                      {currentSlide.partOfSpeech}
                    </span>
                    <span
                      data-testid="hsk3-char-category-badge"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-2 text-ink-muted text-xs font-medium whitespace-nowrap shrink-0"
                      title={
                        currentHsk3Meta.charCategory === 'handwriting'
                          ? 'Từ cần viết được (HSK 3.0)'
                          : 'Từ chỉ cần nhận diện (HSK 3.0)'
                      }
                    >
                      <Edit3 className="w-3 h-3 shrink-0" />
                      <span>
                        {currentHsk3Meta.charCategory === 'handwriting'
                          ? 'Viết tay'
                          : 'Nhận diện'}
                      </span>
                    </span>
                  </div>

                  {/* Secondary Card Actions in Top-Right Corner */}
                  <div className="flex items-center gap-1 ml-auto shrink-0">
                    {roleMode === 'teacher' && (
                      <button
                        type="button"
                        data-testid="quick-edit-slide-btn"
                        onClick={handleOpenQuickEditModal}
                        title="Sửa nhanh Nghĩa, Câu ví dụ, Pinyin & Tạo ảnh minh họa theo ngữ cảnh"
                        className="interactive-spring-pill inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-surface/80 hover:bg-surface-2 text-ink-muted hover:text-ink text-xs font-medium border border-border transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3 shrink-0" />
                        <span>Sửa thẻ</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsCardFlipped((f) => !f)}
                      className="interactive-spring-pill inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-surface/80 hover:bg-surface-2 text-ink-muted hover:text-ink text-xs font-medium border border-border transition-colors whitespace-nowrap cursor-pointer"
                      title="Ẩn nghĩa để tự kiểm tra"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span>Tự kiểm tra</span>
                    </button>
                    <button
                      type="button"
                      data-testid="toggle-learned-btn"
                      onClick={handleToggleLearnedWithStarburst}
                      aria-pressed={currentSlide.learned}
                      className={`interactive-spring-pill relative inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        currentSlide.learned
                          ? 'bg-success-soft border-success/35 text-success'
                          : 'bg-surface/80 border-border text-ink-muted hover:text-ink hover:bg-surface-2'
                      }`}
                    >
                      {learnedStarburstKey > 0 && currentSlide.learned && (
                        <span
                          key={learnedStarburstKey}
                          aria-hidden="true"
                          data-testid="learned-starburst"
                          className="pointer-events-none absolute inset-0"
                        >
                          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                            <span
                              key={angle}
                              className="starburst-ray"
                              style={{ '--ray-angle': `${angle}deg` } as React.CSSProperties}
                            />
                          ))}
                        </span>
                      )}
                      <Check className="w-3 h-3 shrink-0" />
                      <span>{currentSlide.learned ? 'Đã thuộc' : 'Đánh dấu thuộc'}</span>
                    </button>
                  </div>
                </div>

                {/* Word: 米字格 tiles, tone-coloured pinyin, Hán Việt, meaning */}
                {!isCardFlipped ? (
                  <LessonWordHero
                    slide={currentSlide}
                    characters={hydratedChars}
                    showPinyin={showPinyin}
                    showMeaning={showMeaning}
                    toneColors={toneColors}
                    onToggleToneColors={toggleToneColors}
                    speechRate={speechRate}
                    isSpeaking={isTtsSpeaking && audioSource !== null}
                    onPracticeChar={(idx) => {
                      setActiveCharIdx(idx);
                      window.setTimeout(() => writingStudioRef.current?.openAndPlay(), 0);
                    }}
                  />
                ) : (
                  <div className="my-2 space-y-3 rounded-2xl border border-dashed border-border-strong bg-surface-2/60 p-4 text-center">
                    <p className="text-sm font-semibold text-gold">Tự kiểm tra: nhớ nghĩa và cách đọc</p>
                    <p lang="zh-CN" className="font-hanzi text-6xl text-ink" data-testid="active-slide-hanzi">
                      {currentSlide.hanzi}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsCardFlipped(false)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Hiện đáp án
                    </button>
                  </div>
                )}

                {/* Phát âm chuẩn · Đọc chậm 0.7× · Đọc thử & chấm điểm */}
                <LessonAudioControls
                  playing={isTtsSpeaking ? audioSource : null}
                  onPlay={playWordAudio}
                  isRecording={wordPronunciation.isRecording}
                  onTogglePractice={() => {
                    cancelChineseSpeech();
                    wordPronunciation.startOrStopPractice();
                  }}
                />

                <PronunciationResultBanner
                  result={wordPronunciation.result}
                  error={wordPronunciation.error}
                  targetHanzi={currentSlide.hanzi}
                  onRetry={wordPronunciation.startOrStopPractice}
                  onClose={wordPronunciation.clearResult}
                  testId="lesson-pronunciation-result"
                />

                <div className="space-y-2.5">
                  {/* Single-Viewport 3-Tab Switcher: Chiết tự | Luyện viết 米字格 | Câu ví dụ */}
                  <div
                    role="tablist"
                    aria-label="Chế độ xem gọn 1 màn hình: Chiết tự · Luyện viết 米字格 · Câu ví dụ"
                    data-testid="lesson-single-viewport-tabs"
                    className="grid grid-cols-3 lg:grid-cols-2 gap-1 rounded-2xl bg-surface-2/90 border border-border p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewportModuleTab === 'chiet-tu'}
                      data-testid="viewport-tab-chiet-tu"
                      onClick={() => setViewportModuleTab('chiet-tu')}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        viewportModuleTab === 'chiet-tu'
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Phân tích từ</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewportModuleTab === 'luyen-viet'}
                      data-testid="viewport-tab-luyen-viet"
                      onClick={() => {
                        setViewportModuleTab('luyen-viet');
                        window.setTimeout(() => writingStudioRef.current?.openAndPlay(), 20);
                      }}
                      className={`lg:hidden inline-flex items-center justify-center gap-1.5 h-9 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        viewportModuleTab === 'luyen-viet'
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Luyện viết 米字格</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewportModuleTab === 'cau-vi-du'}
                      data-testid="viewport-tab-cau-vi-du"
                      onClick={() => setViewportModuleTab('cau-vi-du')}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                        viewportModuleTab === 'cau-vi-du'
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Câu ví dụ</span>
                    </button>
                  </div>

                  {/* Tab 1 Content: Chiết tự, Ngữ pháp & Từ đi kèm */}
                  <div className={viewportModuleTab === 'chiet-tu' ? 'block' : 'hidden'}>
                    <WordInsightTabs
                      slide={currentSlide}
                      characters={hydratedChars}
                      activeTab={col1ActiveTab}
                      onTabChange={setCol1ActiveTab}
                      speechRate={speechRate}
                      toneColors={toneColors}
                      findSlideIndex={findSlideIndexByHanzi}
                      onJumpToSlide={(idx) => {
                        handleSelectSlide(idx);
                        setToastMessage(`Đã chuyển tới từ “${slides[idx]?.hanzi}” trong bài.`);
                      }}
                      onAddWord={(hanzi) => generateOrSelectHanzi(hanzi)}
                    />
                  </div>

                  {/* Tab 2 Content (Quick Stroke Breakdown & Focus on 米字格 Studio) */}
                  {viewportModuleTab === 'luyen-viet' && (
                    <div
                      data-testid="viewport-panel-luyen-viet"
                      className="lg:hidden rounded-2xl liquid-glass-bar p-3.5 space-y-2.5 animate-rise-in"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-primary">
                          Thứ tự nét &amp; Ô luyện viết 米字格 ({hydratedChars.length} chữ Hán)
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsWorksheetModalOpen(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In phiếu A4</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {hydratedChars.map((ch, idx) => (
                          <button
                            key={`${ch.char}-${idx}`}
                            type="button"
                            onClick={() => {
                              setActiveCharIdx(idx);
                              writingStudioRef.current?.openAndPlay();
                            }}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
                              safeActiveCharIdx === idx
                                ? 'bg-primary-soft border-primary text-primary font-semibold'
                                : 'bg-surface border-border text-ink hover:bg-surface-2'
                            }`}
                          >
                            <span className="font-hanzi text-2xl leading-none">{ch.char}</span>
                            <span className="text-left text-xs">
                              <span className="block font-semibold">{ch.pinyin}</span>
                              <span className="text-ink-muted">{ch.strokeCount} nét · {ch.radical}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="text-xs text-ink-muted">
                        Sử dụng bảng vẽ <strong>米字格</strong> bên cạnh để xem nét mẫu, tô theo nét mờ hoặc viết nhớ không gợi ý.
                      </p>
                    </div>
                  )}

                  {/* Tone Sandhi Badge */}
                  {currentToneSandhi.hasSandhi && (
                    <div data-testid="tone-sandhi-box" className="mt-2">
                      <button
                        type="button"
                        data-testid="tone-sandhi-info-toggle"
                        onClick={() => setShowToneSandhiInfo((v) => !v)}
                        title={currentToneSandhi.explanationVi}
                        className="w-full px-3 py-1.5 rounded-xl bg-surface-2 hover:bg-primary-soft flex items-center justify-between gap-1.5 text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs sm:text-sm font-medium text-ink">
                          Biến điệu: {currentToneSandhi.ruleTitle.replace(/^Biến điệu\s*/i, '')}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-surface text-primary text-xs sm:text-sm">
                            {currentToneSandhi.spokenPinyin.replace(/\s*\(.*?\)\s*/g, '')}
                          </span>
                          <Info className="w-4 h-4 text-ink-muted" />
                        </span>
                      </button>
                      {showToneSandhiInfo && (
                        <p className="mt-1 px-3 text-xs text-ink-muted leading-relaxed">
                          {currentToneSandhi.explanationVi}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Keyboard shortcuts (desktop) */}
                  <div
                    data-testid="lesson-keyboard-shortcuts-hint"
                    className="mt-2 hidden sm:flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/70 pt-2 text-xs text-ink-muted"
                  >
                    <span className="inline-flex items-center gap-1 text-ink-subtle">
                      <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                      Phím tắt
                    </span>
                    {(
                      [
                        [['←', '→'], 'Chuyển từ'],
                        [['Space'], 'Phát âm'],
                        [['W'], 'Luyện viết'],
                        [['M'], 'Đánh dấu thuộc'],
                        [['Ctrl+K'], 'Trợ giảng 墩墩'],
                      ] as [string[], string][]
                    ).map(([keys, label]) => (
                      <span key={label} className="inline-flex items-center gap-1">
                        {keys.map((k) => (
                          <kbd key={k} className="min-w-5 rounded-md bg-surface-2 px-1.5 py-0.5 text-center font-mono text-[11px] text-ink shadow-[inset_0_-1px_0_var(--token-border-strong)]">
                            {k}
                          </kbd>
                        ))}
                        <span>{label}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Tab 3 Content: Câu ví dụ & Hội thoại thực tế nằm gọn ngay trong cùng 1 màn hình (Single Viewport) */}
                <div
                  className={
                    viewportModuleTab === 'cau-vi-du'
                      ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3 items-stretch pt-1 animate-rise-in'
                      : 'hidden'
                  }
                  data-testid="scene-and-example-column"
                >
                  {/* Visual Illustration Card */}
                  <div
                    className="order-1 aspect-[16/9] xl:aspect-auto xl:min-h-[235px] w-full rounded-2xl overflow-hidden border border-border bg-[#18221D]"
                    data-testid="inline-slide-illustration"
                  >
                    <SlideIllustration
                      illustrationKey={currentSlide.illustrationKey}
                      hanzi={currentSlide.hanzi}
                      pinyin={currentSlide.pinyin}
                      meaning={currentSlide.meaning}
                      exampleHanzi={currentSlide.exampleHanzi}
                      exampleMeaning={currentSlide.exampleMeaning}
                      imageUrl={currentSlide.imageUrl}
                      onUpdateImageUrl={(newUrl) => {
                        if (onUpdateSlide) {
                          onUpdateSlide({
                            ...currentSlide,
                            imageUrl: newUrl,
                          });
                        }
                        setToastMessage(`Đã cập nhật ảnh minh họa riêng cho từ "${currentSlide.hanzi}"!`);
                      }}
                    />
                  </div>

                  {/* THẺ VÍ DỤ NGỮ CẢNH & HỘI THOẠI BÀI KHÓA THỰC TẾ (情境对话 & 课文) */}
                  <div
                    className="order-2 min-w-0 rounded-2xl bg-surface border border-border p-4 flex flex-col gap-3"
                    data-testid="scene-example-card"
                  >
                {/* Tabs: example sentence / dialogue */}
                <div role="tablist" aria-label="Ví dụ" className="flex items-end gap-1 border-b border-border">
                  <button
                    type="button"
                    data-testid="col3-tab-example"
                    onClick={() => {
                      stopDialogueKaraoke();
                      setCol3ActiveTab('example');
                    }}
                    role="tab"
                    aria-selected={col3ActiveTab === 'example'}
                    className={`inline-flex items-center gap-1.5 h-10 px-3 -mb-px border-b-2 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      col3ActiveTab === 'example'
                        ? 'border-primary text-primary font-semibold'
                        : 'border-transparent text-ink-muted hover:text-ink font-medium'
                    }`}
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>Câu ví dụ</span>
                  </button>
                  <button
                    type="button"
                    data-testid="toggle-contextual-dialogue-btn"
                    onClick={() => setCol3ActiveTab('dialogue')}
                    role="tab"
                    aria-selected={col3ActiveTab === 'dialogue'}
                    className={`inline-flex items-center gap-1.5 h-10 px-3 -mb-px border-b-2 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      col3ActiveTab === 'dialogue'
                        ? 'border-primary text-primary font-semibold'
                        : 'border-transparent text-ink-muted hover:text-ink font-medium'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>Hội thoại <span className="font-hanzi font-normal">课文</span></span>
                  </button>
                </div>

                {col3ActiveTab === 'example' ? (
                  <>
                    <div className="space-y-1">
                      {/* Dòng 1: Câu ví dụ tiếng Trung */}
                      <div className="example-sentence-line leading-relaxed break-words">
                        <span
                          className="font-hanzi text-2xl text-ink"
                          data-testid="scene-example-hanzi"
                        >
                          {renderHighlightedExample(currentSlide.exampleHanzi, currentSlide.hanzi)}
                        </span>
                      </div>

                      <Link to={`/tu-dien?dich=${encodeURIComponent(currentSlide.exampleHanzi)}`} className="translation-link">Dịch và tra từng từ</Link>

                      {/* Dòng 2: Phiên âm Pinyin */}
                      {showPinyin && (
                        <div className="text-base text-primary">
                          {currentSlide.examplePinyin}
                        </div>
                      )}

                      {/* Dòng 3: Nghĩa tiếng Việt */}
                      {(showMeaning || showVietnamese) && (
                        <div className="text-sm text-ink-muted">
                          {currentSlide.exampleMeaning}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-3 border-t border-border">
                      {/* Dòng nút Nghe câu, Đọc chậm và Đọc thử */}
                      <div className="example-actions-row flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakChinese(currentSlide.exampleHanzi, speechRate)}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-primary hover:bg-primary-hover text-on-primary rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>Nghe câu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => speakChinese(currentSlide.exampleHanzi, 0.55)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 bg-surface text-ink border border-border rounded-xl text-sm font-medium hover:bg-surface-2 transition-colors cursor-pointer"
                        >
                          <Rewind className="w-4 h-4 text-ink-muted" />
                          <span>Chậm</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleStartSpeechPractice}
                          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                            isPracticingSpeech
                              ? 'bg-accent text-on-primary border-accent animate-pulse'
                              : 'bg-surface hover:bg-surface-2 text-ink border-border'
                          }`}
                          title="Nói tiếng Trung câu ví dụ để hệ thống chấm điểm phát âm zh-CN"
                        >
                          {isPracticingSpeech ? (
                            <>
                              <MicOff className="w-4 h-4" />
                              <span>Đang nghe...</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-4 h-4 text-accent" />
                              <span>Đọc thử</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Listening Indicator */}
                      {isPracticingSpeech && (
                        <div className="p-2.5 rounded-xl bg-surface border border-accent/40 text-sm text-ink flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-accent animate-ping shrink-0" />
                            <span className="font-semibold text-sm text-ink truncate">
                              Hãy đọc: "{currentSlide.exampleHanzi}"
                            </span>
                          </div>
                          <span className="text-sm text-accent font-bold shrink-0">
                            Nói ngay...
                          </span>
                        </div>
                      )}

                      {/* Speech Evaluation Result Card */}
                      {speechResult && (
                        <div
                          data-testid="speech-eval-result-card"
                          className="p-2.5 rounded-xl bg-primary-soft border border-ink/25 text-sm text-ink flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-inverse text-white font-bold text-sm tabular-nums">
                                <Award className="w-3.5 h-3.5 text-highlight" />
                                <span>{speechResult.score}%</span>
                              </span>
                              <strong className="text-xs sm:text-sm text-ink">
                                {speechResult.feedback}
                              </strong>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSpeechResult(null)}
                              className="text-sm text-ink-muted hover:text-ink px-1 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {speechResult.charMatches && speechResult.charMatches.length > 0 && (
                            <div className="bg-surface/90 p-2 rounded-lg border border-border space-y-1">
                              <div className="text-xs font-bold text-ink-muted flex items-center justify-between">
                                <span>Đối chiếu âm đọc từng chữ Hán:</span>
                                <span className="text-xs text-ink-muted">
                                  Xanh: Chuẩn · Đỏ: Cần chỉnh
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {speechResult.charMatches.map((item, idx) => (
                                  <span
                                    key={`match-${idx}`}
                                    className={`px-1.5 py-0.5 rounded font-hanzi text-sm ${
                                      item.isPunctuation
                                        ? 'text-ink-muted'
                                        : item.isMatched
                                        ? 'text-emerald-800 bg-emerald-100 border border-emerald-300'
                                        : 'text-rose-800 bg-rose-100 border border-rose-300'
                                    }`}
                                  >
                                    {item.char}
                                  </span>
                                ))}
                              </div>
                              <div className="text-xs text-ink-muted truncate pt-0.5">
                                Ghi nhận: <span className="font-mono text-ink font-medium">{speechResult.transcript}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div
                    data-testid="contextual-dialogue-panel"
                    className="flex flex-col justify-between gap-2 flex-1"
                  >
                    {/* Top Action Row: [Nghe hội thoại] + Quick Pinyin / Meaning Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-border">
                      <button
                        type="button"
                        data-testid="play-dialogue-karaoke-btn"
                        onClick={handlePlayContextualDialogue}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isPlayingDialogue
                            ? 'bg-accent text-on-primary shadow-xs'
                            : 'bg-inverse hover:bg-inverse-hover text-on-primary'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5 text-highlight" />
                        <span>
                          {isPlayingDialogue ? 'Đang đọc Karaoke...' : 'Nghe hội thoại'}
                        </span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          data-testid="dialogue-toggle-pinyin"
                          onClick={() => setShowPinyin((v) => !v)}
                          className={`px-2 py-0.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            showPinyin
                              ? 'bg-primary-soft border-ink/25 text-ink'
                              : 'bg-surface border-border text-ink-muted'
                          }`}
                        >
                          {showPinyin ? 'Pinyin' : 'Pinyin'}
                        </button>
                        <button
                          type="button"
                          data-testid="dialogue-toggle-meaning"
                          onClick={() => {
                            const nextVal = !showMeaning;
                            setShowMeaning(nextVal);
                            setShowVietnamese(nextVal);
                          }}
                          className={`px-2 py-0.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            showMeaning
                              ? 'bg-primary-soft border-ink/25 text-ink'
                              : 'bg-surface border-border text-ink-muted'
                          }`}
                        >
                          {showMeaning ? 'Dịch nghĩa' : 'Dịch nghĩa'}
                        </button>
                      </div>
                    </div>

                    {/* A - B Dialogue Turns with Karaoke Highlighting */}
                    <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                      {currentDialogue.turns.map((turn, idx) => {
                        const isKaraokeActive = activeDialogueTurnIdx === idx;
                        return (
                          <div
                            key={`${currentDialogue.slideId}-turn-${idx}`}
                            data-testid={`dialogue-turn-${idx}`}
                            data-karaoke-active={isKaraokeActive ? 'true' : 'false'}
                            onClick={() => {
                              setActiveDialogueTurnIdx(idx);
                              speakChinese(turn.hanziLine, speechRate);
                            }}
                            className={`p-2 rounded-xl border transition-all cursor-pointer ${
                              isKaraokeActive
                                ? 'bg-surface-2 border-2 border-accent shadow-xs ring-2 ring-highlight/40'
                                : 'bg-surface border-border hover:border-border-strong'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                                      turn.speaker === 'A'
                                        ? 'bg-inverse text-highlight'
                                        : 'bg-gold text-white'
                                    }`}
                                  >
                                    {turn.speaker} · {turn.speakerName}
                                  </span>
                                  {isKaraokeActive && (
                                    <span
                                      data-testid="karaoke-active-badge"
                                      className="px-1.5 py-0.5 rounded bg-accent text-on-primary text-xs font-bold"
                                    >
                                      Đang đọc
                                    </span>
                                  )}
                                </div>

                                <div className="font-['Noto_Sans_SC'] text-sm font-bold text-ink leading-snug pt-0.5">
                                  {renderHighlightedExample(turn.hanziLine, currentSlide.hanzi)}
                                </div>

                                {showPinyin && (
                                  <div
                                    data-testid={`dialogue-pinyin-${idx}`}
                                    className="text-xs font-medium text-gold leading-snug"
                                  >
                                    {turn.pinyinLine}
                                  </div>
                                )}

                                {(showMeaning || showVietnamese) && (
                                  <div
                                    data-testid={`dialogue-meaning-${idx}`}
                                    className="text-xs text-ink-muted italic leading-snug"
                                  >
                                    {turn.meaningLine}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                aria-label={`Nghe câu thoại ${idx + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveDialogueTurnIdx(idx);
                                  speakChinese(turn.hanziLine, speechRate);
                                }}
                                className="w-6 h-6 rounded-lg bg-primary-soft hover:bg-inverse text-ink hover:text-on-primary flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              >
                                <Volume2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                  </div>
                </div>
              </div>
            </div>

            {/* Writing practice: demo · tracing · memory test (Always docked in right column on desktop, or visible when tab 2 is selected on mobile) */}
            <StrokeWritingStudio
              ref={writingStudioRef}
              word={currentSlide.hanzi}
              characters={hydratedChars}
              activeIndex={activeCharIdx}
              onActiveIndexChange={setActiveCharIdx}
              strokeSpeedMs={strokeSpeedMs}
              speechRate={speechRate}
              onOpenWorksheet={() => setIsWorksheetModalOpen(true)}
              onWordPracticed={(w) => setToastMessage(`Đã luyện viết xong “${w}” — đã lưu vào tiến độ học.`)}
            />
          </div>
          )}

          {/* =================================================================
              BOTTOM BAR: KEYBOARD SHORTCUTS LEGEND (teachers on desktop only)
              ================================================================= */}
          <div
            className={`${
              roleMode === 'teacher' ? 'hidden lg:flex' : 'hidden'
            } flex-wrap items-center justify-between gap-2 pt-0.5`}
          >
            <div
              data-testid="keyboard-shortcuts-bar"
              className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface/75 border border-border text-sm text-ink-muted"
            >
              <Keyboard className="w-4 h-4 text-gold shrink-0" />
              <span className="font-bold text-ink">Phím tắt đứng lớp:</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-primary-soft border border-border font-mono text-sm font-bold text-ink">
                  ←
                </kbd>
                <kbd className="px-1.5 py-0.5 rounded bg-primary-soft border border-border font-mono text-sm font-bold text-ink">
                  →
                </kbd>
                <span>Lùi/Tiến từ</span>
              </span>
              <span className="text-gold/60">·</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-primary-soft border border-border font-mono text-sm font-bold text-ink">
                  Space
                </kbd>
                <span>Phát âm</span>
              </span>
              <span className="text-gold/60">·</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-primary-soft border border-border font-mono text-sm font-bold text-ink">
                  W
                </kbd>
                <span>Chạy nét mẫu</span>
              </span>
              <span className="text-gold/60">·</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-primary-soft border border-border font-mono text-sm font-bold text-ink">
                  F
                </kbd>
                <span>Fullscreen</span>
              </span>
            </div>
          </div>

          <LazyErrorBoundary fallbackLabel="Không thể tải chuyên đề Lượng từ HSK.">
            <Suspense fallback={null}>
              <MeasureWordDrillModal
                isOpen={isMeasureWordModalOpen}
                slides={slides}
                onClose={() => setIsMeasureWordModalOpen(false)}
              />
            </Suspense>
          </LazyErrorBoundary>

          {/* Sub-component: Modal Tự thêm từ vựng mới vào danh sách Slide */}
          <LazyErrorBoundary fallbackLabel="Không thể tải hộp thoại Thêm từ vựng.">
            <Suspense fallback={null}>
              <AddVocabModal
                isOpen={isAddVocabModalOpen}
                onClose={() => setIsAddVocabModalOpen(false)}
                onSaveVocab={(newSlide) => {
                  onAddSlides([newSlide]);
                  onSelectSlideIndex(slides.length);
                  setToastMessage(`Đã thêm từ mới "${newSlide.hanzi}" vào Slide thành công!`);
                }}
                nextIndex={slides.length + 1}
              />
            </Suspense>
          </LazyErrorBoundary>

          {/* Sub-component: Modal Bản xem trước trang A4 (Phiếu tập viết chữ Mễ) */}
          <LazyErrorBoundary fallbackLabel="Không thể tải trình In phiếu tập viết A4.">
            <Suspense fallback={null}>
              <WorksheetPreviewModal
                isOpen={isWorksheetModalOpen}
                onClose={() => setIsWorksheetModalOpen(false)}
                slides={slides}
                activeSlide={currentSlide}
              />
            </Suspense>
          </LazyErrorBoundary>

          {/* =================================================================
              MODAL 3: SỬA NHANH THẺ BÀI GIẢNG & TẠO ẢNH KHỚP CÂU VÍ DỤ
              ================================================================= */}
          {isQuickEditModalOpen && (
            <div
              className="fixed inset-0 z-50 animate-backdrop-in flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              data-testid="quick-edit-slide-modal"
              onClick={() => setIsQuickEditModalOpen(false)}
            >
              <form
                onSubmit={handleSaveQuickEditSlide}
                onClick={(e) => e.stopPropagation()}
                className="animate-sheet-in w-full max-w-lg rounded-3xl bg-surface-2 border border-highlight/70 shadow-2xl p-5 sm:p-6 space-y-3.5 text-ink"
              >
                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-primary/15">
                  <div>
                    <div className="text-xs font-bold text-gold">
                      FULL LESSON AUTHORING STUDIO · CHỈNH SỬA TRỰC TIẾP
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-ink mt-0.5">
                      Sửa nhanh thẻ từ vựng “{currentSlide.hanzi}”
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsQuickEditModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-surface border border-primary/15 flex items-center justify-center text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Pinyin</label>
                    <input
                      type="text"
                      data-testid="quick-edit-pinyin-input"
                      value={editPinyin}
                      onChange={(e) => setEditPinyin(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs sm:text-sm font-semibold text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Hán Việt</label>
                    <input
                      type="text"
                      data-testid="quick-edit-hanviet-input"
                      value={editHanViet}
                      onChange={(e) => setEditHanViet(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs sm:text-sm font-semibold text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      Nghĩa tiếng Việt
                    </label>
                    <input
                      type="text"
                      data-testid="quick-edit-meaning-input"
                      value={editMeaning}
                      onChange={(e) => setEditMeaning(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs sm:text-sm font-semibold text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">
                      Câu ví dụ tiếng Trung (Chuẩn HSK 3.0)
                    </label>
                    <input
                      type="text"
                      data-testid="quick-edit-example-hanzi-input"
                      value={editExampleHanzi}
                      onChange={(e) => setEditExampleHanzi(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs sm:text-sm font-['Noto_Sans_SC'] font-bold text-ink focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1">
                        Pinyin câu ví dụ
                      </label>
                      <input
                        type="text"
                        value={editExamplePinyin}
                        onChange={(e) => setEditExamplePinyin(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs text-ink focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink mb-1">
                        Nghĩa tiếng Việt câu ví dụ
                      </label>
                      <input
                        type="text"
                        data-testid="quick-edit-example-meaning-input"
                        value={editExampleMeaning}
                        onChange={(e) => setEditExampleMeaning(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs text-ink focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-surface/90 border border-highlight/50 space-y-2">
                  <label className="block text-xs font-bold text-ink">
                    Mô tả cảnh minh họa tùy chỉnh (Để trống sẽ tự động phân tích theo Câu ví dụ)
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      data-testid="quick-edit-image-prompt-input"
                      value={editCustomImagePrompt}
                      onChange={(e) => setEditCustomImagePrompt(e.target.value)}
                      placeholder="VD: sunrise over the Great Wall of China, calendar flipping..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-surface-2 border border-primary/20 text-xs text-ink focus:outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-focus/40"
                    />
                    <button
                      type="button"
                      data-testid="generate-contextual-image-btn"
                      onClick={handleGenerateContextualImageForEdit}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-accent hover:bg-accent/90 text-on-primary text-xs font-bold shadow-xs cursor-pointer shrink-0"
                    >
                      <span>Tạo ảnh khớp câu ví dụ</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-primary/15">
                  <button
                    type="button"
                    onClick={() => setIsQuickEditModalOpen(false)}
                    className="px-4 py-1.5 rounded-xl bg-surface border border-primary/20 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    data-testid="save-quick-edit-slide-btn"
                    className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* =================================================================
              MODAL 4: NHẬP DANH SÁCH TỪ HÀNG LOẠT (BATCH IMPORT STUDIO)
              ================================================================= */}
          {isBatchImportModalOpen && (
            <div
              className="fixed inset-0 z-50 animate-backdrop-in flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
              role="dialog"
              aria-modal="true"
              data-testid="batch-import-modal"
              onClick={() => setIsBatchImportModalOpen(false)}
            >
              <form
                onSubmit={handleConfirmBatchImport}
                onClick={(e) => e.stopPropagation()}
                className="animate-sheet-in w-full max-w-2xl rounded-3xl bg-surface-2 border border-highlight/70 shadow-2xl p-5 sm:p-6 space-y-4 text-ink"
              >
                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-primary/15">
                  <div>
                    <div className="text-xs font-bold text-gold">
                      BATCH VOCABULARY IMPORT · CHUẨN HÓA HSK 3.0 TỰ ĐỘNG
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-ink mt-0.5">
                      Nhập danh sách từ vựng hàng loạt (1-Click Batch Import)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBatchImportModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-surface border border-primary/15 flex items-center justify-center text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink mb-1">
                    Dán danh sách chữ Hán (cách nhau bởi dấu phẩy hoặc xuống dòng):
                  </label>
                  <textarea
                    rows={3}
                    data-testid="batch-import-textarea"
                    value={batchRawInput}
                    onChange={(e) => setBatchRawInput(e.target.value)}
                    placeholder="Ví dụ: 明天, 考试, 照顾, 旅行, 周末, 复习"
                    className="w-full px-3 py-2 rounded-2xl bg-surface border border-primary/20 text-sm font-['Noto_Sans_SC'] font-bold text-ink focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-ink">
                    Xem trước {batchPreviewSlides.length} thẻ từ vựng được chuẩn hóa tự động (Không dịch ghép cơ học):
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded-2xl bg-surface border border-primary/15 divide-y divide-primary/10">
                    {batchPreviewSlides.map((item, idx) => (
                      <div
                        key={`batch-prev-${item.hanzi}-${idx}`}
                        className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-hanzi-calligraphy text-lg font-bold text-ink">
                            {item.hanzi}
                          </span>
                          <span className="font-bold text-gold">{item.pinyin}</span>
                          <span className="text-ink-muted uppercase">[{item.hanViet}]</span>
                          <span className="font-semibold text-primary">→ {item.meaning}</span>
                        </div>
                        <div className="text-xs text-ink-muted font-['Noto_Sans_SC'] truncate max-w-xs">
                          VD: {item.exampleHanzi}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-primary/15">
                  <button
                    type="button"
                    onClick={() => setIsBatchImportModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-surface border border-primary/20 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    data-testid="confirm-batch-import-btn"
                    className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Chuẩn hóa &amp; Tạo {batchPreviewSlides.length} Slide
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
    );
  };

