import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardList, PenLine } from 'lucide-react';
import { RoomHeader } from './ui/RoomHeader';
import { useReveal } from '../hooks/useReveal';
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
import {
  getStoredClassSubmissions,
  upsertLocalClassSubmission,
  type ClassSubmissionRecord,
} from './classroom/classroomRosterData';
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
  gradeAssignmentSubjectiveViaAi,
  saveStudentSrsWordToFirestore,
  startStudentAssignmentOnServer,
  submitStudentAssignmentToFirestore,
} from '../firebase';
import { appStore, useAppStoreSelector } from '../context/AppStoreContext';
import {
  combineAssignmentGradingResults,
  gradeObjectiveAssignmentLocally,
  MAX_AI_GRADE_QUESTIONS,
  type AiGradedQuestionResult,
  type AiGradeAssignmentItemInput,
} from '../utils/assignmentGrading';
import {
  ArenaAssignmentHeader,
  ArenaResultCard,
  type ArenaSubmissionResult,
} from './arena/ArenaAssignmentSummary';
import { ArenaHomeworkPartAB } from './arena/ArenaHomeworkPartAB';
import { ArenaHomeworkPartC } from './arena/ArenaHomeworkPartC';
import { ArenaProgressStepper, type ArenaStep } from './arena/ArenaProgressStepper';
import { GlassIcon } from './ui/GlassIcon';
import { isSelfPracticePackage, suggestedTestSeconds } from '../utils/selfPracticeTest';
import { loadShadowProgress } from '../utils/shadowing';

/** Average of the best Shadowing score per sentence, or null if never scored. */
function averageShadowingScore(): number | null {
  const best = Object.values(loadShadowProgress())
    .map((p) => p.best || 0)
    .filter((b) => b > 0);
  return best.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : null;
}

/** Only teacher-assigned packages are allowed on the "Bài tập được giao" page. */
function onlyTeacherAssignment(pkg: UploadedAssignmentPackage | null | undefined): UploadedAssignmentPackage {
  if (!pkg || !hasAssignmentQuestions(pkg) || isSelfPracticePackage(pkg)) {
    return EMPTY_ASSIGNMENT;
  }
  return pkg;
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
  useReveal();
  const navigate = useNavigate();
  const latestAssignment = useAppStoreSelector((s) => s.latestAssignment);
  const submissionsVersion = useAppStoreSelector((s) => s.submissionsVersion);

  const [assignmentPackage, setAssignmentPackage] = useState<UploadedAssignmentPackage>(() =>
    onlyTeacherAssignment(getStoredAssignment())
  );

  useEffect(() => {
    if (latestAssignment) {
      setAssignmentPackage(onlyTeacherAssignment(latestAssignment));
    }
  }, [latestAssignment]);

  const matchedReviewedSubmission = useMemo<ClassSubmissionRecord | undefined>(() => {
    const subs = getStoredClassSubmissions();
    const session = loadActiveClassroomSession();
    const cleanName = studentName.trim().toLowerCase();
    const cleanCode = (session?.studentCode || '').trim().toUpperCase();
    const uid = auth.currentUser?.uid || session?.uid || '';
    return subs.find((sub) => {
      if (assignmentPackage.id && sub.assignmentId && sub.assignmentId !== assignmentPackage.id) {
        return false;
      }
      if (!sub.teacherReviewedAt && sub.status !== 'reviewed') return false;
      if (uid && sub.studentUid && sub.studentUid === uid) return true;
      if (cleanCode && sub.studentCode && sub.studentCode.trim().toUpperCase() === cleanCode) return true;
      if (cleanName && sub.studentName && sub.studentName.trim().toLowerCase() === cleanName) return true;
      return false;
    });
  }, [assignmentPackage.id, studentName, submissionsVersion]);

  const [mistakesSaved, setMistakesSaved] = useState(false);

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
  const [aiGradingStatus, setAiGradingStatus] = useState<'idle' | 'grading' | 'done' | 'failed'>('idle');
  const [aiResultsById, setAiResultsById] = useState<Record<string, AiGradedQuestionResult>>({});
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
    setAiGradingStatus('idle');
    setAiResultsById({});
    setResult(null);
    setMistakesSaved(false);
    startTimeRef.current = Date.now();
    setStartedAt(Date.now());
  };

  useEffect(() => {
    resetAnswers(assignmentPackage);
    const session = loadActiveClassroomSession();
    if (session?.classId && assignmentPackage.id && hasAssignmentQuestions(assignmentPackage)) {
      void startStudentAssignmentOnServer({
        classId: session.classId,
        assignmentId: assignmentPackage.id,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentPackage.id]);

  const objectiveGrading = useMemo(
    () =>
      gradeObjectiveAssignmentLocally({
        assignmentPackage,
        mcAnswers,
        selectedTokensMap,
      }),
    [assignmentPackage, mcAnswers, selectedTokensMap]
  );

  const combinedBreakdown = useMemo(
    () =>
      combineAssignmentGradingResults({
        objective: objectiveGrading,
        essayList: assignmentPackage.essayList || [],
        essayAnswers,
        aiResultsById,
        aiStatus: aiGradingStatus,
      }),
    [objectiveGrading, assignmentPackage.essayList, essayAnswers, aiResultsById, aiGradingStatus]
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

  const saveToLocalRoster = (
    score: number,
    correct: number,
    total: number,
    reviewWords: string[],
    seconds: number
  ) => {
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

  const handleSubmitAssignment = async () => {
    if (isGrading) return;
    setIsGrading(true);

    const seconds = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    const session = loadActiveClassroomSession();
    const answersPayload = { mcAnswers, selectedTokensMap, essayAnswers };
    const essays = assignmentPackage.essayList || [];
    const hasEssays = essays.length > 0;

    // 1. Immediately grade objective questions on-device (no AI needed).
    const initialCombined = combineAssignmentGradingResults({
      objective: objectiveGrading,
      essayList: essays,
      essayAnswers,
      aiResultsById: {},
      aiStatus: hasEssays ? 'grading' : 'idle',
    });

    const initialResult: ArenaSubmissionResult = initialCombined.canGradeLocally
      ? {
          score: initialCombined.totalScore,
          correctCount: initialCombined.correctCount,
          totalQuestions: initialCombined.totalQuestions,
          gradedQuestionCount: hasEssays
            ? initialCombined.objectiveTotal
            : initialCombined.totalQuestions,
          reviewWords: initialCombined.reviewWords,
          source: 'local',
          aiGradingStatus: hasEssays ? 'grading' : 'idle',
        }
      : {
          score: null,
          correctCount: null,
          totalQuestions: initialCombined.totalQuestions,
          reviewWords: initialCombined.reviewWords,
          source: 'pending',
          aiGradingStatus: hasEssays ? 'grading' : 'idle',
        };

    setIsSubmitted(true);
    setResult(initialResult);
    markAssignmentSubmitted(assignmentPackage.id);
    if (initialResult.source === 'local') {
      saveToLocalRoster(
        initialResult.score ?? 0,
        initialResult.correctCount ?? 0,
        initialResult.totalQuestions,
        initialResult.reviewWords,
        seconds
      );
    }
    recordStudyActivity(slides, new Date(), {
      id: `assignment:${assignmentPackage.id}`,
      type: 'assignment',
    });
    playGentleChime(659.25, 0.2);
    setTimeout(() => resultRef.current?.focus({ preventScroll: false }), 60);

    // 2. Grade subjective / writing / translation questions with AI (max 20 questions, with timeout).
    let nextAiStatus: 'idle' | 'done' | 'failed' = 'idle';
    let nextAiResultsMap: Record<string, AiGradedQuestionResult> = {};
    let gradingTokenForServer: string | undefined;
    let aiNote: string | undefined;

    if (hasEssays) {
      setAiGradingStatus('grading');
      const itemsToGrade: AiGradeAssignmentItemInput[] = essays
        .slice(0, MAX_AI_GRADE_QUESTIONS)
        .map((q) => ({
          questionId: q.id,
          prompt:
            q.suggestedPrompt ||
            (q.targetWord ? `Đặt câu với từ "${q.targetWord}"` : 'Viết câu tiếng Trung'),
          targetWord: q.targetWord || undefined,
          meaning: q.meaning || undefined,
          sampleSentence: q.sampleSentence || undefined,
          studentAnswer: (essayAnswers[q.id] || '').trim(),
        }));

      const aiRes = await gradeAssignmentSubjectiveViaAi(itemsToGrade, {
        classId: session?.classId,
        assignmentId: assignmentPackage.id,
      });
      if (aiRes.ok) {
        nextAiStatus = 'done';
        const map: Record<string, AiGradedQuestionResult> = {};
        for (const item of aiRes.data.results) {
          map[item.questionId] = item;
        }
        nextAiResultsMap = map;
        setAiResultsById(map);
        setAiGradingStatus('done');
        gradingTokenForServer = aiRes.gradingToken || aiRes.data.gradingToken;
        aiNote =
          essays.length > MAX_AI_GRADE_QUESTIONS
            ? `Đã kiểm tra tự động ${MAX_AI_GRADE_QUESTIONS}/${essays.length} câu tự luận đầu tiên. Mở "Xem giải thích" ở từng câu để xem nhận xét.`
            : undefined;
      } else {
        nextAiStatus = 'failed';
        setAiGradingStatus('failed');
        aiNote =
          'Bài làm của bạn vẫn đã được lưu. Các câu trắc nghiệm và sắp xếp câu đã chấm ngay trên máy.';
      }
    }

    const postAiCombined = combineAssignmentGradingResults({
      objective: objectiveGrading,
      essayList: essays,
      essayAnswers,
      aiResultsById: nextAiResultsMap,
      aiStatus: nextAiStatus,
    });

    const postAiGradedCount =
      nextAiStatus === 'done' || !hasEssays
        ? postAiCombined.totalQuestions
        : postAiCombined.objectiveTotal;

    const postAiResult: ArenaSubmissionResult = postAiCombined.canGradeLocally
      ? {
          score: postAiCombined.totalScore,
          correctCount: postAiCombined.correctCount,
          totalQuestions: postAiCombined.totalQuestions,
          gradedQuestionCount: postAiGradedCount,
          reviewWords: postAiCombined.reviewWords,
          source: 'local',
          aiGradingStatus: nextAiStatus,
          aiGradingNote: aiNote,
        }
      : {
          score: postAiCombined.totalScore,
          correctCount: postAiCombined.correctCount,
          totalQuestions: postAiCombined.totalQuestions,
          gradedQuestionCount: postAiGradedCount,
          reviewWords: postAiCombined.reviewWords,
          source: postAiCombined.totalScore !== null ? 'local' : 'pending',
          aiGradingStatus: nextAiStatus,
          aiGradingNote: aiNote,
        };

    setResult(postAiResult);
    const rosterSnapshot = getStoredStudentRoster();
    const matchedMe = rosterSnapshot.find(
      (s) => s.name.trim().toLowerCase() === studentName.trim().toLowerCase()
    );
    const aiMetadataForStorage =
      hasEssays && nextAiStatus === 'done'
        ? {
            status: 'graded' as const,
            results: Object.values(nextAiResultsMap),
            averageScore:
              Object.values(nextAiResultsMap).length > 0
                ? Math.round(
                    Object.values(nextAiResultsMap).reduce((sum, r) => sum + r.score, 0) /
                      Object.values(nextAiResultsMap).length
                  )
                : 0,
            correctCount: Object.values(nextAiResultsMap).filter((r) => r.isCorrect).length,
            totalCount: Object.values(nextAiResultsMap).length,
            gradedAt: new Date().toISOString(),
          }
        : undefined;

    if (postAiResult.score !== null) {
      saveToLocalRoster(
        postAiResult.score,
        postAiResult.correctCount ?? 0,
        postAiResult.totalQuestions,
        postAiResult.reviewWords,
        seconds
      );
      upsertLocalClassSubmission({
        id: `${assignmentPackage.id}_${matchedMe?.id || auth.currentUser?.uid || session?.uid || 'student'}`,
        studentUid: matchedMe?.id || auth.currentUser?.uid || session?.uid || '',
        studentCode: session?.studentCode || matchedMe?.studentCode || '',
        studentName,
        assignmentId: assignmentPackage.id,
        score: postAiResult.score,
        answers: answersPayload,
        aiGrading: aiMetadataForStorage,
        submittedAt: new Date().toISOString(),
        reviewWords: postAiResult.reviewWords,
      });
      appStore.notifySubmissionsUpdated();
    }

    // 3. Persist submission (and AI grading metadata if available) to classroom server.
    if (!session?.classId || session.classId.startsWith('local-')) {
      setIsGrading(false);
      return;
    }

    const me = matchedMe;
    try {
      const res = await submitStudentAssignmentToFirestore({
        classId: session.classId,
        studentUid: auth.currentUser?.uid || session.uid,
        studentCode: session.studentCode || me?.studentCode || '',
        studentName,
        hskLevel: me?.hskLevel || '',
        assignmentId: assignmentPackage.id,
        score: postAiCombined.totalScore ?? 0,
        answers: answersPayload,
        gradingToken: gradingTokenForServer,
        quizCorrectCount: postAiCombined.correctCount ?? 0,
        quizTotalCount: postAiCombined.totalQuestions,
        reviewWords: postAiCombined.reviewWords,
      });

      const reviewWords =
        res.reviewWords.length > 0 ? res.reviewWords : postAiCombined.reviewWords;
      setResult({
        score: res.score,
        correctCount: res.correctCount ?? null,
        totalQuestions: res.totalQuestions || postAiCombined.totalQuestions,
        reviewWords,
        source: 'server',
        aiGradingStatus: nextAiStatus,
        aiGradingNote: aiNote,
      });
      saveToLocalRoster(
        res.score,
        res.correctCount ?? 0,
        res.totalQuestions || postAiCombined.totalQuestions,
        reviewWords,
        res.timeSeconds || seconds
      );
      upsertLocalClassSubmission({
        id: res.submissionId || `${assignmentPackage.id}_${auth.currentUser?.uid || session.uid}`,
        studentUid: auth.currentUser?.uid || session.uid,
        studentCode: session.studentCode || me?.studentCode || '',
        studentName,
        assignmentId: assignmentPackage.id,
        score: res.score,
        answers: answersPayload,
        aiGrading: aiMetadataForStorage,
        submittedAt: new Date().toISOString(),
        reviewWords,
      });
      appStore.notifySubmissionsUpdated();
    } catch (err: unknown) {
      setResult((prev) => ({
        ...(prev || postAiResult),
        error:
          err instanceof Error && err.message
            ? `${err.message} Bài làm vẫn được giữ, bấm "Gửi lại bài" khi có mạng.`
            : 'Chưa gửi được bài lên máy chủ. Kiểm tra mạng rồi bấm "Gửi lại bài".',
      }));
    } finally {
      setIsGrading(false);
    }
  };

  const handleAskBinBinAboutQuestion = (
    targetWord: string,
    questionText: string,
    explanationText = ''
  ) => {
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
      <div className="space-y-6">
        <RoomHeader
          skill="write"
          icon={PenLine}
          title="Bài tập"
          hanzi="作业"
          description="Làm bài giáo viên giao; câu trả lời tự lưu trên máy trong lúc làm."
          testId="assignment-room-header"
        />
        <section
          data-testid="empty-teacher-assignment-state"
          className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 sm:p-8 text-center space-y-5 shadow-xs"
        >
          <div className="flex justify-center">
            <GlassIcon icon={ClipboardList} size="lg" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg sm:text-xl font-bold text-ink">
              Chưa có bài tập nào được giao
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Khi giáo viên giao bài mới cho lớp, bài tập sẽ hiển thị tại đây. Trong lúc chờ, bạn có
              thể sang trang Luyện tập để tự ôn HSK.
            </p>
          </div>
          <div className="flex justify-center pt-1">
            <button
              type="button"
              data-testid="empty-assignment-practice-btn"
              onClick={() => navigate('/luyen-tap')}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover cursor-pointer"
            >
              <span>Sang trang Luyện tập</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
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
      answered: assignmentPackage.sentenceOrderingList.filter(
        (q) => (selectedTokensMap[q.id] || []).length > 0
      ).length,
      total: assignmentPackage.sentenceOrderingList.length,
      targetId: 'part-b-heading',
    },
    {
      id: 'c',
      letter: 'C',
      label: 'Tự luận & Đặt câu',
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
      <RoomHeader
        skill="write"
        icon={PenLine}
        title="Bài tập"
        hanzi="作业"
        description="Làm bài giáo viên giao; câu trả lời tự lưu trên máy trong lúc làm."
        testId="assignment-room-header"
      />
      {/* Từ 1280px: cột trái là câu hỏi, cột phải là trạng thái + kết quả (như lưới Tổng quan). */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start" data-layout="two-col" data-testid="assignment-two-col">
      <aside className="min-w-0 space-y-6 xl:col-start-2 xl:row-start-1 xl:sticky xl:top-24" aria-label="Trạng thái bài tập">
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

      <ArenaProgressStepper
        steps={steps}
        limitSeconds={suggestedTestSeconds(assignmentPackage)}
        startedAt={startedAt}
        stopped={isSubmitted}
      />
      </aside>

      <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-start-1">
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

      {(result || matchedReviewedSubmission) && (
        <ArenaResultCard
          result={
            result
              ? {
                  ...result,
                  ...(matchedReviewedSubmission
                    ? {
                        teacherReview: {
                          finalPoints: matchedReviewedSubmission.score,
                          teacherComment: matchedReviewedSubmission.teacherComment || '',
                          teacherReviewedAt: matchedReviewedSubmission.teacherReviewedAt,
                        },
                      }
                    : {}),
                }
              : {
                  score: matchedReviewedSubmission!.score,
                  correctCount: null,
                  totalQuestions:
                    assignmentPackage.multipleChoiceList.length +
                    assignmentPackage.sentenceOrderingList.length +
                    assignmentPackage.essayList.length,
                  reviewWords: matchedReviewedSubmission!.reviewWords || [],
                  source: 'server',
                  teacherReview: {
                    finalPoints: matchedReviewedSubmission!.score,
                    teacherComment: matchedReviewedSubmission!.teacherComment || '',
                    teacherReviewedAt: matchedReviewedSubmission!.teacherReviewedAt,
                  },
                }
          }
          resultRef={resultRef}
          onRetry={() => resetAnswers(assignmentPackage)}
          mistakesSaved={mistakesSaved}
          onSaveMistakes={() => {
            const wordsToSave =
              result?.reviewWords || matchedReviewedSubmission?.reviewWords || [];
            addWordsToMistakeBook(wordsToSave);
            setMistakesSaved(true);
          }}
          onResubmit={() => {
            void handleSubmitAssignment();
          }}
          onOpenLeaderboard={() => navigate('/bai-tap/leaderboard')}
          onAskBinBin={() => {
            const displayScore =
              matchedReviewedSubmission?.score ?? result?.score ?? null;
            const words = result?.reviewWords || matchedReviewedSubmission?.reviewWords || [];
            appStore.askBinBinQuestion({
              questionPrompt: `Mình vừa làm bài "${assignmentPackage.sessionTitle}"${
                displayScore !== null ? ` được ${displayScore}/100 điểm` : ''
              }.${
                words.length ? ` Các từ còn sai: ${words.join(', ')}.` : ''
              } Bạn giúp mình ôn lại nhé.`,
            });
          }}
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
        onTogglePinyinHint={(qId) =>
          setRevealedPinyinHints((prev) => ({ ...prev, [qId]: !prev[qId] }))
        }
        isListeningExamMode={isListeningExamMode}
        isSubmitted={isSubmitted}
        objectiveGrading={objectiveGrading}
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
        answeredCount={answeredCount}
        totalCount={combinedBreakdown.totalQuestions}
        isSubmitted={isSubmitted}
        isGrading={isGrading}
        aiGradingStatus={aiGradingStatus}
        aiResultsById={aiResultsById}
        onSubmitAssignment={() => {
          void handleSubmitAssignment();
        }}
        vocabSlides={slides}
      />
      </div>
      </div>
    </div>
  );
};
