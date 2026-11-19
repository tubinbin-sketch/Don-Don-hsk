import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import { playGentleChime, speakChinese } from '../utils/speech';
import { StudentLeaderboard } from './StudentLeaderboard';
import {
  EMPTY_ASSIGNMENT,
  getStoredAssignment,
  hasAssignmentQuestions,
  UploadedAssignmentPackage,
} from '../utils/assignmentParser';
import { getStoredStudentRoster, STORAGE_KEY_STUDENTS } from './ClassroomManager';
import { applyStudentSubmissionToRoster, SMART_HANZI_DICTIONARY } from '../utils/chineseEngine';
import {
  applySrsRatingToRecords,
  loadStoredSrsRecords,
  recordStudyActivity,
  saveStoredSrsRecords,
} from '../utils/hskStudyHelpers';
import {
  loadActiveClassroomSession,
  markAssignmentSubmitted,
  setActiveStudentStorageId,
} from '../utils/storageService';
import {
  auth,
  saveStudentSrsWordToFirestore,
  startStudentAssignmentOnServer,
  submitStudentAssignmentToFirestore,
} from '../firebase';
import { appStore, useAppStoreSelector } from '../context/AppStoreContext';
import { calculateArenaScoreBreakdown } from './arena/arenaDataAndHelpers';
import {
  ArenaAssignmentHeader,
  ArenaResultCard,
  type ArenaSubmissionResult,
} from './arena/ArenaAssignmentSummary';
import { ArenaHomeworkPartAB } from './arena/ArenaHomeworkPartAB';
import { ArenaHomeworkPartC } from './arena/ArenaHomeworkPartC';
import { ArenaProgressStepper, type ArenaStep } from './arena/ArenaProgressStepper';
import { SelfPracticeLauncher } from './arena/SelfPracticeLauncher';
import { isSelfPracticePackage, suggestedTestSeconds } from '../utils/selfPracticeTest';
import { loadShadowProgress } from '../utils/shadowing';

/** Average of the best Shadowing score per sentence, or null if never scored. */
function averageShadowingScore(): number | null {
  const best = Object.values(loadShadowProgress())
    .map((p) => p.best || 0)
    .filter((b) => b > 0);
  return best.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : null;
}

interface StudentAssignmentArenaProps {
  slides: VocabSlide[];
  studentName?: string;
  initialSection?: 'homework' | 'leaderboard';
  onSelectStudentName?: (name: string) => void;
  onSwitchToTeacherView?: () => void;
}

function initialTokenMaps(pkg: UploadedAssignmentPackage) {
  const selected: Record<string, string[]> = {};
  const available: Record<string, string[]> = {};
  pkg.sentenceOrderingList.forEach((q) => {
    selected[q.id] = [];
    available[q.id] = [...q.tokensShuffled];
  });
  return { selected, available };
}

export const StudentAssignmentArena: React.FC<StudentAssignmentArenaProps> = ({
  slides,
  studentName = 'Học viên',
  initialSection,
}) => {
  const navigate = useNavigate();
  const latestAssignment = useAppStoreSelector((s) => s.latestAssignment);

  const [teacherPackage, setTeacherPackage] = useState<UploadedAssignmentPackage>(() =>
    getStoredAssignment()
  );
  useEffect(() => {
    if (latestAssignment) {
      setTeacherPackage(hasAssignmentQuestions(latestAssignment) ? latestAssignment : EMPTY_ASSIGNMENT);
    }
  }, [latestAssignment]);
  // A self-built practice test (only when the teacher has not assigned anything).
  const [selfPackage, setSelfPackage] = useState<UploadedAssignmentPackage | null>(null);
  const hasTeacherWork = hasAssignmentQuestions(teacherPackage);
  const assignmentPackage = hasTeacherWork ? teacherPackage : selfPackage || teacherPackage;
  const isSelfPractice = !hasTeacherWork && Boolean(selfPackage);
  const [mistakesSaved, setMistakesSaved] = useState(false);
  const srsRecords = useMemo(() => loadStoredSrsRecords(slides, studentName), [slides, studentName]);

  const [mcAnswers, setMcAnswers] = useState<Record<string, string>>({});
  const [selectedTokensMap, setSelectedTokensMap] = useState<Record<string, string[]>>({});
  const [availableTokensMap, setAvailableTokensMap] = useState<Record<string, string[]>>({});
  const [revealedPinyinHints, setRevealedPinyinHints] = useState<Record<string, boolean>>({});
  const [essayAnswers, setEssayAnswers] = useState<Record<string, string>>({});
  const [uploadedHomeworkFile, setUploadedHomeworkFile] = useState<File | null>(null);
  const [homeworkImagePreview, setHomeworkImagePreview] = useState<string | null>(null);
  const [isListeningExamMode, setIsListeningExamMode] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [result, setResult] = useState<ArenaSubmissionResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(Date.now());
  const [startedAt, setStartedAt] = useState(() => Date.now());

  useEffect(() => {
    setActiveStudentStorageId(studentName);
  }, [studentName]);

  const resetAnswers = (pkg: UploadedAssignmentPackage) => {
    const { selected, available } = initialTokenMaps(pkg);
    setSelectedTokensMap(selected);
    setAvailableTokensMap(available);
    setMcAnswers({});
    setEssayAnswers({});
    setRevealedPinyinHints({});
    setUploadedHomeworkFile(null);
    setHomeworkImagePreview(null);
    setIsSubmitted(false);
    setResult(null);
    setMistakesSaved(false);
    startTimeRef.current = Date.now();
    setStartedAt(Date.now());
  };

  useEffect(() => {
    resetAnswers(assignmentPackage);
    const session = loadActiveClassroomSession();
    if (
      session?.classId &&
      assignmentPackage.id &&
      hasAssignmentQuestions(assignmentPackage) &&
      !isSelfPracticePackage(assignmentPackage)
    ) {
      void startStudentAssignmentOnServer({
        classId: session.classId,
        assignmentId: assignmentPackage.id,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentPackage.id]);

  const breakdown = useMemo(
    () =>
      calculateArenaScoreBreakdown({
        assignmentPackage,
        mcAnswers,
        selectedTokensMap,
        essayAnswers,
      }),
    [assignmentPackage, mcAnswers, selectedTokensMap, essayAnswers]
  );

  const addWordsToMistakeBook = (words: string[]) => {
    const clean = Array.from(new Set(words.map((w) => w.trim()).filter(Boolean)));
    if (clean.length === 0) return;
    let records = loadStoredSrsRecords(slides, studentName);
    clean.forEach((word) => {
      const matched = slides.find((s) => s.hanzi === word);
      const dict = SMART_HANZI_DICTIONARY[word];
      const slide: VocabSlide = matched || {
        id: `mistake-${word}`,
        index: slides.length + 1,
        hanzi: word,
        pinyin: dict?.pinyin || '',
        hanViet: dict?.hanViet || '',
        meaning: dict?.meaning || '',
        partOfSpeech: dict?.partOfSpeech || '',
        hskLevel: dict?.hskLevel || '',
        usageNote: '',
        exampleHanzi: dict?.exampleHanzi || '',
        examplePinyin: dict?.examplePinyin || '',
        exampleMeaning: dict?.exampleMeaning || '',
        illustrationKey: 'school',
        learned: false,
        characters: [],
      };
      records = applySrsRatingToRecords(records, slide, 'hard');
    });
    saveStoredSrsRecords(records, studentName);
    const uid = auth.currentUser?.uid;
    if (uid) {
      Object.values(records).forEach((rec) => {
        void saveStudentSrsWordToFirestore(uid, rec.slideId, { ...rec, learned: false }).catch(() => {});
      });
    }
    appStore.notifySrsUpdated();
  };

  const saveToLocalRoster = (score: number, correct: number, total: number, reviewWords: string[], seconds: number) => {
    const roster = applyStudentSubmissionToRoster(getStoredStudentRoster(), {
      studentName,
      totalScore: score,
      learnedVocabCount: slides.filter((s) => s.learned).length,
      totalVocabCount: slides.length,
      writingAccuracy: 0,
      quizCorrectCount: correct,
      quizTotalCount: total,
      reviewWords,
      timeSeconds: seconds,
      streakDelta: 0,
      pronunciationScore: averageShadowingScore(),
    });
    try {
      localStorage.setItem(STORAGE_KEY_STUDENTS, JSON.stringify(roster));
    } catch {
      // storage full: the server copy is still authoritative
    }
    appStore.notifyStudentsUpdated(roster.length);
  };

  const handleSubmitAssignment = () => {
    if (isGrading) return;
    setIsGrading(true);
    const seconds = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    const session = loadActiveClassroomSession();
    const answersPayload = { mcAnswers, selectedTokensMap, essayAnswers };
    const local: ArenaSubmissionResult = breakdown.canGradeLocally
      ? {
          score: breakdown.totalScore,
          correctCount: breakdown.correctCount,
          totalQuestions: breakdown.questionCount,
          reviewWords: breakdown.reviewWords,
          source: 'local',
        }
      : {
          score: null,
          correctCount: null,
          totalQuestions: breakdown.questionCount,
          reviewWords: [],
          source: 'pending',
        };

    setIsSubmitted(true);
    setResult(local);
    const selfPractice = isSelfPracticePackage(assignmentPackage);
    if (!selfPractice) markAssignmentSubmitted(assignmentPackage.id);
    if (local.source === 'local' && !selfPractice) {
      saveToLocalRoster(local.score ?? 0, local.correctCount ?? 0, local.totalQuestions, local.reviewWords, seconds);
    }
    recordStudyActivity(slides, new Date(), {
      id: `assignment:${assignmentPackage.id}`,
      type: 'assignment',
    });
    playGentleChime(659.25, 0.2);
    setTimeout(() => resultRef.current?.focus({ preventScroll: false }), 60);

    if (!session?.classId || selfPractice) {
      setIsGrading(false);
      return;
    }
    const roster = getStoredStudentRoster();
    const me = roster.find((s) => s.name.trim().toLowerCase() === studentName.trim().toLowerCase());
    submitStudentAssignmentToFirestore({
      classId: session.classId,
      studentUid: auth.currentUser?.uid || session.uid,
      studentCode: session.studentCode || me?.studentCode || '',
      studentName,
      hskLevel: me?.hskLevel || '',
      assignmentId: assignmentPackage.id,
      score: breakdown.totalScore,
      answers: answersPayload,
      quizCorrectCount: breakdown.correctCount,
      quizTotalCount: breakdown.questionCount,
      reviewWords: breakdown.reviewWords,
    })
      .then((res) => {
        const reviewWords = res.reviewWords.length > 0 ? res.reviewWords : local.reviewWords;
        setResult({
          score: res.score,
          correctCount: res.correctCount ?? null,
          totalQuestions: res.totalQuestions || breakdown.questionCount,
          reviewWords,
          source: 'server',
        });
        saveToLocalRoster(
          res.score,
          res.correctCount ?? 0,
          res.totalQuestions || breakdown.questionCount,
          reviewWords,
          res.timeSeconds || seconds
        );
      })
      .catch((err: unknown) => {
        setResult((prev) => ({
          ...(prev || local),
          error:
            err instanceof Error && err.message
              ? `${err.message} Bài làm vẫn được giữ, bấm "Gửi lại bài" khi có mạng.`
              : 'Chưa gửi được bài lên máy chủ. Kiểm tra mạng rồi bấm "Gửi lại bài".',
        }));
      })
      .finally(() => setIsGrading(false));
  };

  const handleAskBinBinAboutQuestion = (targetWord: string, questionText: string, explanationText = '') => {
    const target = (targetWord || '').trim();
    appStore.askBinBinQuestion({
      questionPrompt: `Giải thích câu hỏi bài tập${target ? ` về từ “${target}”` : ''}: ${questionText}${
        explanationText ? ` (${explanationText})` : ''
      }`,
      explanation: explanationText || undefined,
    });
  };

  if (initialSection === 'leaderboard') {
    return (
      <StudentLeaderboard
        currentStudentName={studentName}
        currentStudentScore={result?.score ?? 0}
        hasSubmitted={isSubmitted && result?.score !== null}
      />
    );
  }

  if (!hasAssignmentQuestions(assignmentPackage)) {
    return (
      <SelfPracticeLauncher
        slides={slides}
        records={srsRecords}
        onStart={(pkg) => {
          setSelfPackage(pkg);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenShadowing={() => navigate('/shadowing')}
        onOpenFlashcard={() => navigate('/flashcard')}
      />
    );
  }

  const steps: ArenaStep[] = [
    {
      id: 'a',
      letter: 'A',
      label: 'Trắc nghiệm',
      answered: assignmentPackage.multipleChoiceList.filter((q) => mcAnswers[q.id]).length,
      total: assignmentPackage.multipleChoiceList.length,
      targetId: 'part-a-heading',
    },
    {
      id: 'b',
      letter: 'B',
      label: 'Sắp xếp câu',
      answered: assignmentPackage.sentenceOrderingList.filter((q) => (selectedTokensMap[q.id] || []).length > 0)
        .length,
      total: assignmentPackage.sentenceOrderingList.length,
      targetId: 'part-b-heading',
    },
    {
      id: 'c',
      letter: 'C',
      label: isSelfPractice ? 'Luyện dịch' : 'Đặt câu',
      answered: assignmentPackage.essayList.filter((q) => (essayAnswers[q.id] || '').trim()).length,
      total: assignmentPackage.essayList.length,
      targetId: 'part-c-heading',
    },
  ]
    .filter((st) => st.total > 0)
    .map((st, i) => ({ ...st, letter: String.fromCharCode(65 + i) }));

  const answeredCount = steps.reduce((sum, st) => sum + st.answered, 0);
  const isGraded = isSubmitted && result?.score !== null;
  const activeStatusKey: 'todo' | 'doing' | 'submitted' | 'graded' = isGraded
    ? 'graded'
    : isSubmitted
    ? 'submitted'
    : answeredCount > 0
    ? 'doing'
    : 'todo';

  const statusSteps: { id: 'todo' | 'doing' | 'submitted' | 'graded'; label: string }[] = [
    { id: 'todo', label: 'Chưa làm' },
    { id: 'doing', label: 'Đang làm' },
    { id: 'submitted', label: 'Đã nộp' },
    { id: 'graded', label: 'Đã chấm' },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Assignment Center Status Bar */}
      <div
        data-testid="assignment-center-status-bar"
        className="rounded-2xl bg-surface border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Trung tâm bài tập
          </span>
          <span className="text-xs text-ink-muted hidden sm:inline">
            · Câu trả lời được tự động lưu trên máy trong lúc làm bài
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="list" aria-label="Trạng thái bài tập">
          {statusSteps.map((st) => {
            const isActive = activeStatusKey === st.id;
            const count = isActive ? 1 : 0;
            return (
              <span
                key={st.id}
                role="listitem"
                data-testid={`assignment-status-pill-${st.id}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'bg-surface-2 text-ink-muted'
                }`}
              >
                <span>{st.label}</span>
                <span
                  className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                    isActive ? 'bg-white/20 text-on-primary' : 'bg-surface text-ink-subtle'
                  }`}
                >
                  {count}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {isSelfPractice && (
        <div
          className="flex items-center justify-between gap-2 rounded-2xl bg-primary-soft px-4 py-2.5 text-sm text-primary"
          data-testid="self-practice-banner"
        >
          <span className="font-medium">Đề tự luyện — không gửi cho giáo viên, chấm ngay trên máy.</span>
          <button
            type="button"
            onClick={() => setSelfPackage(null)}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 font-semibold hover:bg-primary/10 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Đổi đề
          </button>
        </div>
      )}
      <ArenaProgressStepper
        steps={steps}
        limitSeconds={suggestedTestSeconds(assignmentPackage)}
        startedAt={startedAt}
        stopped={isSubmitted}
      />
      <ArenaAssignmentHeader
        assignmentPackage={assignmentPackage}
        isListeningExamMode={isListeningExamMode}
        onToggleListeningExamMode={() => setIsListeningExamMode((v) => !v)}
        answeredCount={answeredCount}
        isSubmitted={isSubmitted}
        isGraded={isGraded}
        onStartOrContinue={() => {
          const firstSection = document.getElementById(steps[0]?.targetId || 'part-a-heading');
          firstSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {result && (
        <ArenaResultCard
          result={result}
          resultRef={resultRef}
          onRetry={() => resetAnswers(assignmentPackage)}
          mistakesSaved={mistakesSaved}
          onSaveMistakes={() => {
            addWordsToMistakeBook(result.reviewWords);
            setMistakesSaved(true);
          }}
          onResubmit={handleSubmitAssignment}
          onOpenLeaderboard={() => navigate('/bai-tap/leaderboard')}
          onAskBinBin={() =>
            appStore.askBinBinQuestion({
              questionPrompt: `Mình vừa làm bài "${assignmentPackage.sessionTitle}"${
                result.score !== null ? ` được ${result.score}/100 điểm` : ''
              }.${
                result.reviewWords.length ? ` Các từ còn sai: ${result.reviewWords.join(', ')}.` : ''
              } Bạn giúp mình ôn lại nhé.`,
            })
          }
        />
      )}

      <ArenaHomeworkPartAB
        assignmentPackage={assignmentPackage}
        mcAnswers={mcAnswers}
        onSelectMcAnswer={(qId, optKey, spoken) => {
          if (isSubmitted) return;
          // Only read Chinese options aloud (pinyin / Vietnamese options stay silent).
          const chinese = spoken.replace(/\(.*?\)/g, '').trim();
          if (/[一-鿿]/.test(chinese)) speakChinese(chinese);
          setMcAnswers((prev) => ({ ...prev, [qId]: optKey }));
        }}
        selectedTokensMap={selectedTokensMap}
        availableTokensMap={availableTokensMap}
        onPickToken={(qId, token, index) => {
          if (isSubmitted) return;
          speakChinese(token);
          setSelectedTokensMap((prev) => ({ ...prev, [qId]: [...(prev[qId] || []), token] }));
          setAvailableTokensMap((prev) => ({
            ...prev,
            [qId]: (prev[qId] || []).filter((_, i) => i !== index),
          }));
        }}
        onReturnToken={(qId, token, index) => {
          if (isSubmitted) return;
          setAvailableTokensMap((prev) => ({ ...prev, [qId]: [...(prev[qId] || []), token] }));
          setSelectedTokensMap((prev) => ({
            ...prev,
            [qId]: (prev[qId] || []).filter((_, i) => i !== index),
          }));
        }}
        revealedPinyinHints={revealedPinyinHints}
        onTogglePinyinHint={(qId) => setRevealedPinyinHints((prev) => ({ ...prev, [qId]: !prev[qId] }))}
        isListeningExamMode={isListeningExamMode}
        isSubmitted={isSubmitted}
        onAskBinBinAboutQuestion={handleAskBinBinAboutQuestion}
      />

      <ArenaHomeworkPartC
        assignmentPackage={assignmentPackage}
        essayAnswers={essayAnswers}
        onChangeEssayAnswer={(qId, val) => setEssayAnswers((prev) => ({ ...prev, [qId]: val }))}
        uploadedHomeworkFile={uploadedHomeworkFile}
        homeworkImagePreview={homeworkImagePreview}
        fileInputRef={fileInputRef}
        onPhotoUpload={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setUploadedHomeworkFile(file);
          const reader = new FileReader();
          reader.onload = (ev) => setHomeworkImagePreview(String(ev.target?.result || ''));
          reader.readAsDataURL(file);
        }}
        answeredCount={breakdown.answeredCount}
        totalCount={breakdown.questionCount}
        isSubmitted={isSubmitted}
        isGrading={isGrading}
        onSubmitAssignment={handleSubmitAssignment}
        vocabSlides={slides}
        hidePhotoUpload={isSelfPractice}
      />
    </div>
  );
};
