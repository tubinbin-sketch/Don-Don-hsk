import './lesson/lesson.css';
import { saveStep } from '../utils/guidedStudy';
import { Link, useSearchParams } from 'react-router-dom';
import React, { Suspense, useEffect, useMemo, useCallback, useRef, useState } from 'react';
import {
  Ellipsis,
  Edit3,
  ChevronDown,
  Check,
  Plus,
  Search,
  Printer,
  X,
  Sparkles,
  ClipboardList,
  Save,
  Keyboard,
  Puzzle,
  Info,
  Eye,
  Presentation,
} from 'lucide-react';
import { RoomHeader } from './ui/RoomHeader';
import { useReveal } from '../hooks/useReveal';
import { Toast } from './Toast';
import { StrokeData, VocabSlide } from '../data/chineseData';
import {
  buildSafeContextualSvgDataUrl,
  saveCustomVocabImage,
} from '../utils/vocabVisualEngine';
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
  subscribeSpeechUnavailable,
  getSpeechGeneration,
} from '../utils/speech';
import { LessonAudioControls, LessonAudioSource, LessonWordHero } from './lesson/LessonWordHero';
import { LessonPanels, WordInsightContent, type LessonPanel } from './lesson/WordInsightTabs';
import { LessonVoicePicker } from './lesson/LessonVoicePicker';
import { LessonExample } from './lesson/LessonExample';
import { LessonPager } from './lesson/LessonPager';
import { FlashcardReviewStudio } from './flashcard/FlashcardReviewStudio';
import { StrokeWritingStudio, StrokeWritingStudioHandle } from './lesson/StrokeWritingStudio';

import { alignPinyinToChars } from '../utils/lessonInsights';
import {
  enrichVocabSlideWithAI,
  fetchAIVocabSuggestions,
  fetchHanziWriterCharacter,
  parseBatchSlideInput,
  searchInstantVocabSuggestions,
  SMART_HANZI_DICTIONARY,
  VocabSuggestionItem,
} from '../utils/chineseEngine';
import {
  Hsk3LevelFilter,
  Hsk3StageId,
  filterSlidesByHsk3,
  getHsk3VocabStandard,
} from '../utils/hsk3Engine';
import { FilterDisplayPopover } from './FilterDisplayPopover';
import {
  analyzeToneSandhi,
  applySrsRatingToRecords,
  getMistakeNotebookList,
  isSrsDueToday,
  loadStoredSrsRecords,
  recordFlashcardReview,
  saveStoredSrsRecords,
  SrsRating,
  SrsWordRecord,
} from '../utils/hskStudyHelpers';
import {
  PronunciationResultBanner,
  usePronunciationPractice,
} from './PronunciationPracticeWidget';

const TONE_COLORS_KEY = 'hanu_tone_colors_v1';

const GuidedStudy = React.lazy(() => import('./lesson/GuidedStudy'));

interface SlideDeckStudioProps {
  sectionTabs?: React.ReactNode;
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
  sectionTabs,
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
  // Flashcard review owns its queue and keyboard shortcuts.
  const isPhoneFlashcardSession = roleMode === 'student' && studentStudyMode === 'flashcard';
  const [params, setParams] = useSearchParams();
  const guided = roleMode === 'student' && !isPhoneFlashcardSession && params.get('luyen') === '5';
  function changeGuide(start: boolean) {
    const next = new URLSearchParams(params);
    if (start) next.set('luyen', '5');
    else next.delete('luyen');
    setParams(next, { replace: true });
  }
  useReveal([roleMode]);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showMeaning, setShowMeaning] = useState(true);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [panel, setPanel] = useState<LessonPanel>('example');
  const [showToneSandhiInfo, setShowToneSandhiInfo] = useState(false);
  const wordAudioGeneration = useRef<number | null>(null);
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
  // Add Custom Vocab Modal State (+ Tự thêm từ vựng mới)
  const [isAddVocabModalOpen, setIsAddVocabModalOpen] = useState(false);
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
    return subscribeSpeakingState(setIsTtsSpeaking);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeSpeechUnavailable(() => {
      setToastMessage('Không phát được âm thanh. Kiểm tra mạng hoặc cài giọng tiếng Trung trên thiết bị.');
    });
    return () => { unsubscribe(); cancelChineseSpeech(); };
  }, []);

  const [wideLesson, setWideLesson] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  // The desktop writing pane is always visible. Returning to desktop restores the example.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    const sync = () => {
      setWideLesson(wide.matches);
      if (wide.matches) setPanel((v) => v === 'writing' ? 'example' : v);
    };
    wide.addEventListener('change', sync);
    return () => wide.removeEventListener('change', sync);
  }, []);
  const practiceWriting = useCallback(() => {
    setIsCardFlipped(false);
    if (!wideLesson) setPanel('writing');
    window.requestAnimationFrame(() => writingStudioRef.current?.openAndPlay());
  }, [wideLesson]);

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

  const position = filteredSlides.indexOf(currentSlide);
  useEffect(() => {
    if (!guided && !isPhoneFlashcardSession && position < 0 && filteredSlides.length) {
      cancelChineseSpeech();
      setActiveCharIdx(0);
      onSelectSlideIndex(slides.indexOf(filteredSlides[0]));
      setIsCardFlipped(false);
    }
  }, [position, filteredSlides, slides, onSelectSlideIndex, isPhoneFlashcardSession, guided]);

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
        again: `Đã lưu “${currentSlide.hanzi}” vào nhóm Hay quên.`,
        forgot: `Đã lưu “${currentSlide.hanzi}” vào nhóm Hay quên.`,
        hard: `Đã đánh dấu "${currentSlide.hanzi}" (Cần củng cố) vào Sổ tay từ hay quên (错题本).`,
        good: `Đã nhớ "${currentSlide.hanzi}"! Tiếp tục phát huy nhé.`,
        mastered: `Đã thuộc làu "${currentSlide.hanzi}"! Tự tin làm chủ từ vựng.`,
      };
      if (!guided) setToastMessage(labelMap[rating]);
      setIsCardFlipped(false);
      if (!advance) return;

      // Automatically advance to next slide for smooth flashcard flow
      const nextIdx = slides.indexOf(filteredSlides[(position + 1) % filteredSlides.length]);
      setActiveCharIdx(0);
      cancelChineseSpeech();
      onSelectSlideIndex(nextIdx);
    },
    [guided, srsRecords, onToggleLearned, position, filteredSlides, slides, onSelectSlideIndex]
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
    setShowToneSandhiInfo(false);
  }, [currentSlide.id]);

  // Equalizer on the audio buttons only while speech is playing
  useEffect(() => {
    if (!isTtsSpeaking) setAudioSource(null);
  }, [isTtsSpeaking]);

  const playWordAudio = useCallback(
    (source: LessonAudioSource) => {
      if (isTtsSpeaking && audioSource === source && wordAudioGeneration.current === getSpeechGeneration()) {
        cancelChineseSpeech();
        return;
      }
      const rate = source === 'slow' ? Math.max(0.45, speechRate * 0.7) : speechRate;
      speakChinese(currentSlide.hanzi, rate);
      wordAudioGeneration.current = getSpeechGeneration();
      setAudioSource(source);
    },
    [currentSlide.hanzi, speechRate, isTtsSpeaking, audioSource]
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

  const resetFilters = useCallback(() => {
    setHsk3LevelFilter('all');
    setHsk3StageFilter('all');
    setIsDueTodayFilterActive(false);
  }, []);

  const handleSelectSlide = useCallback(
    (index: number) => {
      setIsCardFlipped(false);
      setActiveCharIdx(0);
      if (!filteredSlides.includes(slides[index])) resetFilters();
      // Stop the previous word before the caller (or the user) plays the next one.
      cancelChineseSpeech();
      onSelectSlideIndex(index);
    },
    [onSelectSlideIndex, slides, filteredSlides, resetFilters]
  );

  const chooseWord = useCallback((word: VocabSlide, read = false) => {
    handleSelectSlide(slides.indexOf(word));
    if (read) speakChinese(word.hanzi, speechRate);
  }, [handleSelectSlide, slides, speechRate]);

  const move = useCallback((delta: number, read = false) => {
    if (!filteredSlides.length) return;
    chooseWord(filteredSlides[(position + delta + filteredSlides.length) % filteredSlides.length], read);
  }, [position, filteredSlides, chooseWord]);

  // Lesson shortcuts skip editable fields and input-method composition.
  useEffect(() => {
    const handleClassroomShortcuts = (e: KeyboardEvent) => {
      if (guided || document.querySelector("dialog[open]")) return;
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
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.keyCode === 229 || !filteredSlides.length) return;

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -1 : 1, true);
      } else if (e.code === 'Space') {
        if (target?.closest('button, a, summary')) return;
        e.preventDefault();
        playWordAudio('normal');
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
        practiceWriting();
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
    guided, activeSlideIndex,
    slides,
    currentSlide.hanzi,
    currentSlide.id, currentSlide.learned, onToggleLearned,
    move, filteredSlides.length, playWordAudio, practiceWriting,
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
      setToastMessage('Vui lòng nhập từ vựng hoặc chữ Hán để tạo Slide tức thì (Ví dụ: ấm áp, wen nuan, 温暖, 龙, 咱们...)');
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
      speakChinese(slides[existingIdx].hanzi);
      return;
    }

    const createdList = parseBatchSlideInput(trimmed, slides.length + 1);
    if (createdList.length === 0) {
      setToastMessage('Không nhận diện được chữ Hán. Hãy chọn từ gợi ý bên dưới hoặc nhập chữ Hán (ví dụ: 温暖, 龙, 咱们, 空调, 花园).');
      return;
    }

    const targetIdx = slides.length;
    onAddSlides(createdList);
    handleSelectSlide(targetIdx);
    setIsAiDrawerOpen(false);
    speakChinese(createdList[0].hanzi);

    // Enrich with Đôn Đôn & HanziWriter CDN if any created slide wasn't in our curated preset dictionary
    createdList.forEach((createdSlide) => {
      const isCurated = Boolean(SMART_HANZI_DICTIONARY[createdSlide.hanzi]);
      if (!isCurated && onUpdateSlide) {
        enrichVocabSlideWithAI(createdSlide).then((enriched) => {
          onUpdateSlide(enriched);
        });
      }
    });
  };

  const handleSelectSuggestedVocab = (item: VocabSuggestionItem) => {
    setIsAiDrawerOpen(false);
    const existingIdx = slides.findIndex((s) => s.hanzi === item.hanzi);
    if (existingIdx !== -1) {
      handleSelectSlide(existingIdx);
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

  const handleOpenAddVocabModal = () => setIsAddVocabModalOpen(true);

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
  };

  const hydratedChars = currentSlide.characters.map((c) => hydratedCharMap[c.char] || c);
  const findSlideIndexByHanzi = (hanzi: string) => slides.findIndex((sl) => sl.hanzi === hanzi);
  const playingWord = isTtsSpeaking && wordAudioGeneration.current === getSpeechGeneration();
  const lesson = roleMode === 'student' && !isPhoneFlashcardSession;

  const handleToggleLearned = () => {
    const willBeLearned = !currentSlide.learned;
    onToggleLearned(currentSlide.id);
    if (willBeLearned) playGentleChime(783.99, 0.16);
  };

  return (
        <div className={lesson ? 'lesson-room' : 'w-full max-w-full min-w-0 space-y-3'}>
          {!guided && !isPhoneFlashcardSession && (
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
              <header data-skill="read" data-testid="lesson-room-header" className="lesson-heading">
                {sectionTabs}
                <div className="lesson-progress" data-testid="learned-progress-badge">
                  <span>Đã thuộc <strong data-testid="learned-counter-value">{learnedCount}</strong>/{slides.length}</span>
                  <progress data-testid="learned-progress-fill" value={learnedCount} max={slides.length} aria-label="Số từ đã thuộc" />
                </div>
              </header>
            )
          )}
          {/* =================================================================
              TIER 2: UNIFIED SEARCH, FILTER POPOVER & CLASSROOM TOOLS BAR
              ================================================================= */}
          <div data-testid="teacher-ai-vocab-search-section"
            className={isPhoneFlashcardSession || guided ? 'hidden' : lesson ? 'lesson-tools' : 'w-full rounded-2xl liquid-glass-bar px-3 py-2'}>
            <div className="flex flex-wrap items-center gap-2">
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
              ) : null}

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
                    setHsk3StageFilter('all');
                  }}
                  onSelectStage={(nextStage) => {
                    setHsk3StageFilter(nextStage);
                    setHsk3LevelFilter('all');
                  }}
                  onTogglePinyin={() => setShowPinyin((v) => !v)}
                  onToggleMeaning={() => setShowMeaning((v) => !v)}
                  toneColors={toneColors}
                  onToggleToneColors={toggleToneColors}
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
                  <div className={lesson ? "lesson-more" : "relative inline-flex items-center rounded-xl bg-primary text-on-primary shadow-2xs"}>
                    {!lesson && <>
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
                    </>}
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
                      {lesson ? <Ellipsis size={20} /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    {isMoreMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-64 z-40 rounded-2xl liquid-glass-card shadow-xl p-1.5 animate-pop-in"
                      >
                        {lesson && (
                          <Link to="/flashcard" role="menuitem" data-testid="lesson-switch-flashcard-btn"
                            className="flex items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm">
                            <Sparkles size={16} /> Ôn bằng thẻ
                          </Link>
                        )}
                        {lesson && (
                          <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 h-10 px-3 rounded-xl hover:bg-surface-2 text-sm"
                            onClick={() => { setIsMoreMenuOpen(false); setShowShortcutsHint((open) => !open); }}>
                            <Keyboard size={16} /> Phím tắt
                          </button>
                        )}
                        <button data-testid={lesson ? 'open-add-vocab-modal-btn' : undefined}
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
                    <span>Phím tắt</span>
                  </span>
                  <span><strong>[←] / [→]</strong>: Chuyển từ</span>
                  <span>·</span>
                  <span><strong>[Space]</strong>: Nghe từ</span>
                  <span>·</span>
                  <span><strong>[1 – 4]</strong>: Đánh dấu mức độ nhớ</span>
                  <span>·</span>
                  <span><strong>[W]</strong>: Chạy nét mẫu</span>
                  <span>·</span>
                  <span><strong>[F]</strong>: Toàn màn hình</span>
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

          {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}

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

          {guided && <Suspense fallback={<p role="status">Đang mở bài luyện…</p>}>
            <GuidedStudy key={currentSlide.id} word={currentSlide} words={slides}
              exit={() => { if (position < 0) resetFilters(); changeGuide(false); }}
              rate={ok => rateSlideSrs(currentSlide, ok ? 'good' : 'forgot', false)}
              next={slides.length > 1 ? () => {
                const index = (slides.indexOf(currentSlide) + 1) % slides.length;
                saveStep(slides[index], 0);
                handleSelectSlide(index);
              } : undefined}>
              <StrokeWritingStudio word={currentSlide.hanzi} characters={hydratedChars}
                activeIndex={activeCharIdx} onActiveIndexChange={setActiveCharIdx}
                strokeSpeedMs={strokeSpeedMs} speechRate={speechRate}
                onOpenWorksheet={() => setIsWorksheetModalOpen(true)} />
            </GuidedStudy>
          </Suspense>}
          {!guided && !isPhoneFlashcardSession && (position < 0 ? (
            <div className="lesson-sheet py-8 text-center" role="status">
              <p>Không có từ nào phù hợp với bộ lọc hiện tại.</p>
              <button type="button" className="mt-3 rounded-xl bg-primary px-4 py-3 text-on-primary" onClick={resetFilters}>Xem tất cả từ</button>
            </div>
          ) : (
            <div className="lesson-workspace" data-panel={panel}>
              <section className="lesson-sheet" aria-label="Học từ vựng">
                <div className="lesson-wordbar">
                  <LessonPager words={filteredSlides} position={position} onSelect={(word) => chooseWord(word, true)} onMove={move} />
                  {roleMode === 'teacher' && (
                    <button type="button" data-testid="quick-edit-slide-btn" aria-label="Sửa thẻ" onClick={handleOpenQuickEditModal}>
                      <Edit3 size={17} />
                    </button>
                  )}
                  <button type="button" data-testid="toggle-learned-btn" onClick={handleToggleLearned}
                    aria-pressed={!!currentSlide.learned} className="lesson-mark">
                    <Check size={16} /> {currentSlide.learned ? 'Đã thuộc' : 'Thuộc rồi'}
                  </button>
                </div>

                {isCardFlipped ? (
                  <div className="lesson-recall">
                    <p data-testid="active-slide-hanzi" className="font-hanzi" lang="zh-Hans">{currentSlide.hanzi}</p>
                    <button type="button" onClick={() => setIsCardFlipped(false)}>Hiện đáp án</button>
                  </div>
                ) : (
                  <>
                    <LessonWordHero slide={currentSlide} characters={hydratedChars} level={currentHsk3Meta.hskLevelNormalized}
                      showPinyin={showPinyin} showMeaning={showMeaning} toneColors={toneColors} speechRate={speechRate}
                      isSpeaking={playingWord}
                      onPracticeChar={(idx) => { setActiveCharIdx(idx); practiceWriting(); }} />
                    <LessonAudioControls playing={playingWord ? audioSource : null} onPlay={playWordAudio}
                      isRecording={wordPronunciation.isRecording}
                      onTogglePractice={() => { cancelChineseSpeech(); wordPronunciation.startOrStopPractice(); }} />
                    <PronunciationResultBanner result={wordPronunciation.result} error={wordPronunciation.error}
                      targetHanzi={currentSlide.hanzi} onRetry={wordPronunciation.startOrStopPractice}
                      onClose={wordPronunciation.clearResult} testId="lesson-pronunciation-result" />
                    <div className="lesson-secondary">
                      {lesson && <button type="button" onClick={() => changeGuide(true)}>Luyện 5 bước</button>}
                      <LessonVoicePicker word={currentSlide.hanzi} />
                      <button type="button" onClick={() => { cancelChineseSpeech(); setIsCardFlipped(true); }}>
                        <Eye size={16} /> Tự kiểm tra
                      </button>
                    </div>

                    <LessonPanels active={panel} onSelect={(next) => {
                      if (next === 'writing') practiceWriting();
                      else setPanel(next);
                    }} />
                    {panel === 'example' ? (
                      <LessonExample key={currentSlide.id} slide={currentSlide} showPinyin={showPinyin}
                        showMeaning={showMeaning} rate={speechRate} onUpdateImage={(imageUrl) => {
                          onUpdateSlide?.({ ...currentSlide, imageUrl });
                          setToastMessage('Đã cập nhật ảnh minh họa.');
                        }} />
                    ) : panel !== 'writing' && (
                      <WordInsightContent key={currentSlide.id} slide={currentSlide} characters={hydratedChars}
                        activeTab={panel} speechRate={speechRate} toneColors={toneColors} findSlideIndex={findSlideIndexByHanzi}
                        onJumpToSlide={handleSelectSlide} onAddWord={(hanzi) => generateOrSelectHanzi(hanzi)} />
                    )}
                    {/* Tone Sandhi Badge */}
                    {panel === 'radical' && showPinyin && currentToneSandhi.hasSandhi && (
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
                            <span className="font-dondon px-1.5 py-0.5 rounded-md bg-surface text-primary text-sm">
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
                  </>
                )}
              </section>
              {!isCardFlipped && (wideLesson || panel === 'writing') && (
                <StrokeWritingStudio
                  key={currentSlide.id}
                  ref={writingStudioRef}
                  word={currentSlide.hanzi}
                  characters={hydratedChars}
                  activeIndex={activeCharIdx}
                  onActiveIndexChange={setActiveCharIdx}
                  strokeSpeedMs={strokeSpeedMs}
                  speechRate={speechRate}
                  onOpenWorksheet={() => setIsWorksheetModalOpen(true)}
                  onWordPracticed={(w) => setToastMessage(`Đã lưu tiến độ luyện viết “${w}”.`)}
                />
              )}
            </div>
          ))}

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
                <span>Toàn màn hình</span>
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
                  handleSelectSlide(slides.length);
                  setToastMessage(`Đã thêm “${newSlide.hanzi}” vào bài học.`);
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

