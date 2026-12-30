import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Dices,
  Download,
  Loader2,
  BarChart3,
  ClipboardList,
  ClipboardCheck,
  Plus,
  Sparkles,
  Users,
  Printer,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import { RoomHeader } from './ui/RoomHeader';
import { useReveal } from '../hooks/useReveal';
import { INITIAL_VOCAB_SLIDES, VocabSlide } from '../data/chineseData';
import {
  awardStudentBonusPoints,
  isStudentNeedsSupport,
  filterClassroomStudents,
  generateRandomJoinCode,
  generateRandomStudentCode,
  generateStudentsCsvContent,
  StudentStatusFilter,
} from '../utils/chineseEngine';
import { playGentleChime } from '../utils/speech';
import {
  countAssignmentQuestions,
  EMPTY_ASSIGNMENT,
  getStoredAssignment,
  parseAssignmentContent,
  readAssignmentFileText,
  saveStoredAssignment,
  UploadedAssignmentPackage,
} from '../utils/assignmentParser';
import { buildPresetAssignmentPackage } from '../utils/presetClassAssignments';
import { ClassroomAddStudentModal } from './ClassroomAddStudentModal';
import { ClassroomLuckyWheelModal } from './ClassroomLuckyWheelModal';
import { WorksheetPreviewModal } from './WorksheetPreviewModal';
import {
  ActiveClassroomSession,
  loadActiveClassroomSession,
  saveActiveClassroomSession,
} from '../utils/storageService';
import {
  auth,
  createNewTeacherClass,
  deleteAllTeacherAssignmentsFromFirestore,
  deleteTeacherStudentSlotFromFirestore,
  importLegacyBackupToFirestore,
  resetTeacherStudentSlotInFirestore,
  reviewStudentSubmissionOnServer,
  saveTeacherAssignmentToFirestore,
  saveTeacherStudentSlotToFirestore,
} from '../firebase';
import { appStore, useAppStoreSelector } from '../context/AppStoreContext';
import {
  type ClassStudent,
  type ClassSubmissionRecord,
  getStoredClassSubmissions,
  getStoredStudentRoster,
  STORAGE_KEY_STUDENTS,
  upsertLocalClassSubmission,
} from './classroom/classroomRosterData';
import { TeacherControlOverview } from './classroom/TeacherControlOverview';
import { ClassroomGradingGrid } from './classroom/ClassroomGradingGrid';
import { ClassSkillReport } from './classroom/ClassSkillReport';
import { ClassroomAnalyticsPanel, loadDevicePractice } from './classroom/ClassroomAnalyticsPanel';
import { StudentProgressTable } from './classroom/StudentProgressTable';
import { SubmissionReviewModal } from './classroom/SubmissionReviewModal';

export { type ClassStudent, getStoredStudentRoster, STORAGE_KEY_STUDENTS };

interface ClassroomManagerProps {
  onSwitchToStudentView?: () => void;
  onStudentCountChange?: (count: number) => void;
  slides?: VocabSlide[];
}

type TeacherSection = 'lop' | 'giao-bai' | 'cham-bai' | 'bao-cao';
type SubmissionFilter = 'all' | 'unsubmitted' | 'pending' | 'graded';

const TEACHER_SECTIONS: { id: TeacherSection; label: string; icon: typeof Users }[] = [
  { id: 'lop', label: 'Quản lý lớp', icon: Users },
  { id: 'giao-bai', label: 'Giao bài tập', icon: ClipboardList },
  { id: 'cham-bai', label: 'Chấm bài', icon: ClipboardCheck },
  { id: 'bao-cao', label: 'Báo cáo', icon: BarChart3 },
];

const getSubmissionState = (status?: string): Exclude<SubmissionFilter, 'all'> => {
  if (!status || status === 'Chưa nộp') return 'unsubmitted';
  if (status === 'Đang nộp bài' || status === 'Đã chấm AI') return 'pending';
  return 'graded';
};

export const ClassroomManager: React.FC<ClassroomManagerProps> = ({
  onSwitchToStudentView,
  onStudentCountChange,
  slides,
}) => {
  const { classId: routeClassId } = useParams<{ classId?: string }>();
  const [studentsList, setStudentsList] = useState<ClassStudent[]>(() => getStoredStudentRoster());
  const [submissionsList, setSubmissionsList] = useState<ClassSubmissionRecord[]>(() =>
    getStoredClassSubmissions()
  );
  const studentCount = studentsList.length;

  const [{ readingHistory, handwritingHistory }, setDevicePractice] = useState(loadDevicePractice);

  const [isWorksheetModalOpen, setIsWorksheetModalOpen] = useState(false);
  const [activeClassMeta, setActiveClassMeta] = useState<ActiveClassroomSession | null>(() =>
    loadActiveClassroomSession()
  );
  const legacyBackupInputRef = useRef<HTMLInputElement>(null);

  const resolvedClassMeta = useMemo<ActiveClassroomSession>(() => {
    if (activeClassMeta) return activeClassMeta;
    return {
      classId: '',
      className: '',
      joinCode: '',
      role: 'teacher',
      uid: '',
      displayName: '',
    };
  }, [activeClassMeta, routeClassId]);

  const storeRevisions = useAppStoreSelector((s) => ({
    students: s.studentsRosterVersion,
    submissions: s.submissionsVersion,
    srs: s.srsVersion,
    remote: s.syncStatus,
    reading: s.readingHistoryVersion,
    handwriting: s.handwritingHistoryVersion,
  }));

  useEffect(() => {
    setStudentsList(getStoredStudentRoster());
    setSubmissionsList(getStoredClassSubmissions());
    setActiveClassMeta(loadActiveClassroomSession());
    setDevicePractice(loadDevicePractice());
  }, [
    storeRevisions.students,
    storeRevisions.submissions,
    storeRevisions.srs,
    storeRevisions.remote,
    storeRevisions.reading,
    storeRevisions.handwriting,
  ]);

  useEffect(() => {
    onStudentCountChange?.(studentCount);
  }, [studentCount, onStudentCountChange]);

  const [activeTab, setActiveTab] = useState<TeacherSection>('lop');
  useReveal([activeTab]);
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>('all');
  const [actionBanner, setActionBanner] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isCreatingClass, setIsCreatingClass] = useState(false);
  const [copiedJoinCode, setCopiedJoinCode] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<ClassStudent | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    student: ClassStudent;
    submission?: ClassSubmissionRecord;
  } | null>(null);
  const [isSavingReview, setIsSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<StudentStatusFilter>('all');
  const [isLuckyWheelOpen, setIsLuckyWheelOpen] = useState(false);

  const filteredStudents = useMemo(
    () => filterClassroomStudents(studentsList, studentSearchQuery, studentStatusFilter),
    [studentsList, studentSearchQuery, studentStatusFilter]
  );
  const submissionCounts = useMemo(() => {
    const counts = { unsubmitted: 0, pending: 0, graded: 0 };
    studentsList.forEach((st) => {
      counts[getSubmissionState(st.status)] += 1;
    });
    return counts;
  }, [studentsList]);
  const pendingCount = submissionCounts.pending;
  const gradingStudents = useMemo(
    () =>
      submissionFilter === 'all'
        ? studentsList
        : studentsList.filter((st) => getSubmissionState(st.status) === submissionFilter),
    [studentsList, submissionFilter]
  );
  const completedStudentsCount = useMemo(
    () => filterClassroomStudents(studentsList, '', 'completed').length,
    [studentsList]
  );
  const needsSupportStudentsCount = useMemo(
    () => filterClassroomStudents(studentsList, '', 'needs_support').length,
    [studentsList]
  );

  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDueDate, setAssignmentDueDate] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customPastedText, setCustomPastedText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [activePackage, setActivePackage] = useState<UploadedAssignmentPackage>(() => getStoredAssignment());
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const assignedQuestionCount = countAssignmentQuestions(activePackage);
  const submittedCount = studentsList.filter((s) => s.status !== 'Chưa nộp').length;
  const needsSupportCount = studentsList.filter(
    (s) => s.status !== 'Chưa nộp' && isStudentNeedsSupport(s)
  ).length;

  const persistRosterAndSync = (updated: ClassStudent[]) => {
    setStudentsList(updated);
    try {
      localStorage.setItem(STORAGE_KEY_STUDENTS, JSON.stringify(updated));
    } catch {
      // ignore
    }
    const nextTotal = updated.length;
    onStudentCountChange?.(nextTotal);
    const session = loadActiveClassroomSession();
    if (session?.classId) {
      updated.forEach((student) => {
        void saveTeacherStudentSlotToFirestore(session.classId, student).catch(() => {});
      });
    }
    appStore.notifyStudentsUpdated(nextTotal);
  };

  const handleAssignPreset = async (presetId: string) => {
    setAssignError(null);
    setSuccessBanner(null);
    setActionError(null);
    const pkg = buildPresetAssignmentPackage(presetId, {
      teacherName: resolvedClassMeta.displayName || resolvedClassMeta.teacherName || 'Giáo viên HSK',
      dueDate: assignmentDueDate,
      customTitle: assignmentTitle,
    });
    if (!pkg) {
      setAssignError('Không tìm thấy bộ đề HSK mẫu đã chọn.');
      return;
    }
    await publishPrepared(pkg, false);
  };

  const publishPrepared = async (pkg: UploadedAssignmentPackage, review: boolean) => {
    if (isExtracting) return;
    const session = loadActiveClassroomSession();
    if (review) {
      setSuccessBanner(null);
      setAssignError(null);
      setActiveTab('giao-bai');
      if ((session?.classId ?? '') !== (activeClassMeta?.classId ?? '') || getStoredAssignment().id !== activePackage.id) {
        setAssignError('Lớp hoặc đề đang giao đã thay đổi. Mở lại báo cáo trước khi giao bài bổ trợ.');
        return;
      }
    }
    setIsExtracting(true);
    try {
      const total = countAssignmentQuestions(pkg);
      saveStoredAssignment(pkg);
      setActivePackage(pkg);
      let cloudSyncNote = '';
      if (session?.classId && auth.currentUser && !auth.currentUser.isAnonymous) {
        try {
          await saveTeacherAssignmentToFirestore(session.classId, pkg);
        } catch {
          cloudSyncNote = ' (Đã lưu trên máy này, chưa đồng bộ lên Firestore — kiểm tra mạng rồi thử lại.)';
        }
      }
      if (!review) {
        setAssignmentTitle('');
        setAssignmentDueDate('');
      }
      setSuccessBanner(`Đã giao ${review ? 'bài bổ trợ' : 'đề mẫu'} "${pkg.sessionTitle}" (${total} câu).${cloudSyncNote}`);
      playGentleChime(783.99, 0.3);
    } catch {
      setAssignError('Chưa lưu được bài tập. Vui lòng kiểm tra lại và thử lại.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleAssignUploadedFile = async () => {
    setAssignError(null);
    setSuccessBanner(null);
    setActionError(null);
    const pasted = customPastedText.trim();
    if (!selectedFile && !pasted) {
      setAssignError('Chọn đề HSK có sẵn, tải file đề (.txt, .docx) hoặc dán nội dung câu hỏi trước khi giao bài.');
      return;
    }
    setIsExtracting(true);
    try {
      const text = selectedFile ? await readAssignmentFileText(selectedFile) : pasted;
      const fileName = selectedFile ? selectedFile.name : 'Noi_dung_dan.txt';
      const { pkg, warnings } = parseAssignmentContent(text, fileName, assignmentTitle, {
        teacherName: resolvedClassMeta.displayName || resolvedClassMeta.teacherName || '',
        dueDate: assignmentDueDate,
      });
      const total = countAssignmentQuestions(pkg);
      if (total === 0) {
        setAssignError(
          `Không tìm thấy câu hỏi nào đúng mẫu.${warnings.length ? ` ${warnings[0]}` : ''} Xem mẫu định dạng trong mục "Dán văn bản".`
        );
        return;
      }
      saveStoredAssignment(pkg);
      setActivePackage(pkg);
      const session = loadActiveClassroomSession();
      let cloudSyncNote = '';
      if (session?.classId && auth.currentUser && !auth.currentUser.isAnonymous) {
        try {
          await saveTeacherAssignmentToFirestore(session.classId, pkg);
        } catch {
          cloudSyncNote = ' (Đã lưu trên máy này, chưa đồng bộ lên Firestore.)';
        }
      }
      setSelectedFile(null);
      setCustomPastedText('');
      setAssignmentTitle('');
      setAssignmentDueDate('');
      setSuccessBanner(
        `Đã giao "${pkg.sessionTitle}" (${total} câu).${
          warnings.length ? ` Bỏ qua ${warnings.length} mục chưa đúng mẫu.` : ''
        }${cloudSyncNote}`
      );
      playGentleChime(783.99, 0.3);
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Không đọc được file đề.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleClearAssignment = () => {
    saveStoredAssignment(EMPTY_ASSIGNMENT);
    setActivePackage(EMPTY_ASSIGNMENT);
    setSuccessBanner(null);
    setActionError(null);
    setActionBanner('Đã gỡ bài tập đang giao. Học viên sẽ thấy trang bài tập trống.');
    const session = loadActiveClassroomSession();
    if (session?.classId && auth.currentUser && !auth.currentUser.isAnonymous) {
      void deleteAllTeacherAssignmentsFromFirestore(session.classId).catch(() => {
        setActionError('Đã gỡ bài trên máy này nhưng chưa xóa được trên máy chủ. Kiểm tra mạng rồi thử lại.');
      });
    }
  };

  const handleCopyJoinCode = async () => {
    const code = (resolvedClassMeta.joinCode || '').trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedJoinCode(true);
      setTimeout(() => setCopiedJoinCode(false), 1800);
    } catch {
      setActionBanner(`Mã lớp của bạn là: ${code}`);
    }
  };

  const handleCreateNewClassroom = async () => {
    if (isCreatingClass) return;
    setIsCreatingClass(true);
    setActionError(null);
    setActiveTab('lop');
    try {
      const created = await createNewTeacherClass('Lớp HSK 1–3 Thực Tế', 'HSK 1–3');
      persistRosterAndSync([]);
      const nextSession = {
        role: 'teacher' as const,
        uid: created.teacherUid,
        displayName: resolvedClassMeta.displayName || 'Giáo viên',
        email: resolvedClassMeta.email,
        classId: created.id,
        className: created.name,
        joinCode: created.joinCode,
        isDemo: false,
      };
      saveActiveClassroomSession(nextSession);
      setActiveClassMeta(nextSession);
      setActionBanner(`Đã tạo lớp học mới trên Firestore (Mã lớp: ${created.joinCode}).`);
    } catch (err) {
      const localJoinCode = generateRandomJoinCode('HSK');
      const localClassId = `local-class-${Date.now()}`;
      persistRosterAndSync([]);
      const nextSession = {
        role: 'teacher' as const,
        uid: resolvedClassMeta.uid || 'local-teacher',
        displayName: resolvedClassMeta.displayName || 'Giáo viên HSK',
        email: resolvedClassMeta.email,
        classId: localClassId,
        className: 'Lớp HSK 1–3 Thực Tế',
        joinCode: localJoinCode,
        isDemo: false,
      };
      saveActiveClassroomSession(nextSession);
      setActiveClassMeta(nextSession);
      const errDetail = err instanceof Error && err.message ? err.message : '';
      if (auth.currentUser && !auth.currentUser.isAnonymous && errDetail) {
        setActionError(`Chưa tạo được lớp trên Firestore (${errDetail}). Đã tạo lớp tạm trên máy với mã ${localJoinCode}.`);
      } else {
        setActionBanner(`Đã tạo lớp mới trên máy (Mã lớp: ${localJoinCode}). Đăng nhập Google Giáo viên để đồng bộ Firestore.`);
      }
    } finally {
      setIsCreatingClass(false);
    }
    playGentleChime(587.33, 0.2);
  };

  const handleSaveSubmissionReview = async (payload: {
    student: ClassStudent;
    submission?: ClassSubmissionRecord;
    finalPoints: number;
    teacherComment: string;
  }) => {
    setIsSavingReview(true);
    setReviewError(null);
    setActionError(null);
    const nowIso = new Date().toISOString();
    const { student, submission, finalPoints, teacherComment } = payload;

    try {
      const session = loadActiveClassroomSession();
      const canCallServerReview =
        Boolean(session?.classId && !session.classId.startsWith('local-')) &&
        Boolean(submission?.id) &&
        Boolean(auth.currentUser && !auth.currentUser.isAnonymous);

      if (canCallServerReview && session?.classId && submission?.id) {
        await reviewStudentSubmissionOnServer({
          classId: session.classId,
          submissionId: submission.id,
          finalPoints,
          teacherComment,
        });
      }

      const nextStatus: ClassStudent['status'] =
        finalPoints < 60 ? 'Cần kèm thêm' : 'Đã duyệt';
      const updatedRoster = studentsList.map((st) =>
        st.id === student.id
          ? {
              ...st,
              totalPoints: finalPoints,
              status: nextStatus,
              feedback:
                teacherComment ||
                `Giáo viên đã duyệt bài (${finalPoints}/100 điểm).`,
              teacherComment,
              teacherReviewedAt: nowIso,
            }
          : st
      );
      persistRosterAndSync(updatedRoster);

      const nextSubmission: ClassSubmissionRecord = {
        id: submission?.id || `${activePackage.id || 'default-assignment'}_${student.id}`,
        studentUid: submission?.studentUid || student.id,
        studentCode: submission?.studentCode || student.studentCode,
        studentName: submission?.studentName || student.name,
        assignmentId: submission?.assignmentId || activePackage.id || 'default-assignment',
        score: finalPoints,
        answers: submission?.answers || {},
        aiGrading: submission?.aiGrading,
        submittedAt: submission?.submittedAt || nowIso,
        status: 'reviewed',
        teacherComment,
        teacherReviewedAt: nowIso,
        reviewWords: submission?.reviewWords || student.reviewWords,
      };
      const updatedSubs = upsertLocalClassSubmission(nextSubmission);
      setSubmissionsList(updatedSubs);
      appStore.notifySubmissionsUpdated();
      setReviewTarget(null);
      setActionBanner(
        `Đã duyệt bài của "${student.name}" (${finalPoints}/100 điểm)${
          teacherComment ? ' kèm nhận xét giáo viên.' : '.'
        }`
      );
      playGentleChime(783.99, 0.2);
    } catch (err) {
      setReviewError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu kết quả duyệt bài lúc này. Vui lòng thử lại.'
      );
    } finally {
      setIsSavingReview(false);
    }
  };

  const handleLegacyJsonBackupImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedJson = JSON.parse(await file.text());
      setActionBanner('Đang di chuyển dữ liệu JSON cũ lên Cloud Firestore...');
      const result = await importLegacyBackupToFirestore(
        parsedJson,
        resolvedClassMeta.className || 'HSK 1–3 — Lớp Di Chuyển Từ JSON'
      );
      const nextSession = {
        role: 'teacher' as const,
        uid: resolvedClassMeta.uid || 'teacher',
        displayName: resolvedClassMeta.displayName || 'Giáo viên',
        email: resolvedClassMeta.email,
        classId: result.classDoc.id,
        className: result.classDoc.name,
        joinCode: result.classDoc.joinCode,
        isDemo: false,
      };
      saveActiveClassroomSession(nextSession);
      setActiveClassMeta(nextSession);
      setActionBanner(`Đã di chuyển ${result.importedStudents} học viên lên Firestore (Mã lớp: ${result.classDoc.joinCode})!`);
    } catch (err: any) {
      setActionBanner(`Không thể nhập JSON: ${err?.message || 'Vui lòng đăng nhập Giáo viên Google trước.'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleExportCsv = () => {
    const csvContent = generateStudentsCsvContent(studentsList);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Bang_Diem_Lop_HSK_${studentsList.length}HV.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 500);
    setActionBanner(`Đã xuất file CSV bảng điểm (${studentsList.length} học viên) thành công!`);
  };

  const handleConfirmDelete = () => {
    if (!studentToDelete) return;
    const updated = studentsList.filter((s) => s.id !== studentToDelete.id);
    if (resolvedClassMeta.classId) {
      void deleteTeacherStudentSlotFromFirestore(
        resolvedClassMeta.classId,
        studentToDelete.id,
        studentToDelete.studentCode
      ).catch(() => {});
    }
    persistRosterAndSync(updated);
    setActionBanner(`Đã xóa học viên "${studentToDelete.name}" khỏi lớp (Sĩ số mới: ${updated.length} học viên).`);
    setStudentToDelete(null);
  };

  const handleAwardBonusPoints = (studentId: string, bonusPoints: number, reason: string) => {
    const target = studentsList.find((s) => s.id === studentId);
    if (!target) return;
    const updated = awardStudentBonusPoints(studentsList, studentId, bonusPoints, reason);
    persistRosterAndSync(updated);
    const updatedStudent = updated.find((s) => s.id === studentId);
    setActionBanner(
      `Đã cộng +${bonusPoints} điểm cho "${target.name}" (${reason})! Điểm mới: ${updatedStudent?.totalPoints ?? target.totalPoints}đ.`
    );
  };

  const handleReissueStudentCode = async (student: ClassStudent) => {
    const fallbackNewCode = generateRandomStudentCode('HV');
    let issuedCode = fallbackNewCode;

    if (resolvedClassMeta.classId) {
      try {
        const res = await resetTeacherStudentSlotInFirestore(
          resolvedClassMeta.classId,
          student.studentCode,
          true
        );
        if (res.studentCode) {
          issuedCode = res.studentCode;
        }
      } catch {
        // Fallback to local code update
      }
    }

    const updated = studentsList.map((st) =>
      st.id === student.id ? { ...st, studentCode: issuedCode } : st
    );
    persistRosterAndSync(updated);
    setActionBanner(
      `Đã gỡ liên kết thiết bị cũ và cấp mã mới "${issuedCode}" cho học viên "${student.name}".`
    );
  };

  const cleanTeacherName = (resolvedClassMeta.displayName || resolvedClassMeta.teacherName || '').trim();
  const hasClass = Boolean(resolvedClassMeta.classId && resolvedClassMeta.className);

  return (
    <div className="space-y-6 lg:pb-6">
      {/* Class header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="min-w-0 space-y-1.5">
          <RoomHeader
            skill="class"
            icon={Users}
            title={hasClass ? resolvedClassMeta.className : 'Chưa có lớp học'}
            hanzi="班级管理"
            description="Quản lý lớp"
            testId="classroom-room-header"
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
            {hasClass ? (
              <span className="inline-flex items-center gap-2">
                <span>
                  <span lang="zh-CN" className="font-hanzi text-primary-text">班级码</span> Mã lớp:{' '}
                  <strong
                    data-testid="active-class-join-code-badge"
                    className="cn-seal ml-1 px-2.5 py-1 text-sm font-semibold tabular-nums tracking-[0.2em] font-sans"
                  >
                    {resolvedClassMeta.joinCode || '—'}
                  </strong>
                </span>
                {resolvedClassMeta.joinCode && (
                  <button
                    type="button"
                    data-testid="copy-join-code-btn"
                    onClick={() => void handleCopyJoinCode()}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-0.5 text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-2 transition-colors cursor-pointer"
                  >
                    {copiedJoinCode ? (
                      <>
                        <Check className="w-3 h-3 text-success" aria-hidden="true" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                )}
              </span>
            ) : (
              <span>Tạo lớp để có mã lớp gửi cho học viên.</span>
            )}
            {cleanTeacherName && (
              <>
                <span aria-hidden="true">·</span>
                <span>Giáo viên: {cleanTeacherName}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={legacyBackupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleLegacyJsonBackupImport}
            className="hidden"
            data-testid="legacy-json-backup-file-input"
          />
          <button
            type="button"
            onClick={() => legacyBackupInputRef.current?.click()}
            data-testid="import-legacy-json-backup-btn"
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl hover:bg-surface-2 text-ink-muted hover:text-ink border border-border text-xs font-medium transition-colors cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 shrink-0" />
            <span>Nhập dữ liệu cũ</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={studentsList.length === 0}
            data-testid="header-export-csv-report-btn"
            className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl hover:bg-surface-2 text-ink-muted hover:text-ink border border-border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Xuất bảng điểm</span>
          </button>
          <button
            type="button"
            disabled={isCreatingClass}
            onClick={() => void handleCreateNewClassroom()}
            data-testid="create-new-classroom-btn"
            className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              hasClass
                ? 'border border-border hover:bg-surface-2 text-ink'
                : 'bg-primary hover:bg-primary-hover text-on-primary'
            }`}
          >
            {isCreatingClass ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isCreatingClass ? 'Đang tạo lớp…' : 'Tạo lớp mới'}</span>
          </button>
        </div>
      </div>

      {/* Real numbers only */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="teacher-kpi-cards">
        {[
          { label: 'Học viên', value: String(studentCount), note: studentCount === 0 ? 'Chưa có ai' : 'trong lớp' },
          {
            label: 'Bài đang giao',
            value: assignedQuestionCount > 0 ? String(assignedQuestionCount) : '—',
            note: assignedQuestionCount > 0 ? 'câu hỏi' : 'Chưa giao bài',
            testId: 'assigned-sessions-count',
          },
          {
            label: 'Đã nộp',
            value: studentCount > 0 ? `${submittedCount}/${studentCount}` : '—',
            note: 'học viên',
            testId: 'graded-sessions-count',
          },
          { label: 'Cần kèm thêm', value: String(needsSupportCount), note: 'dưới 90 điểm' },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-surface px-4 py-3.5 sm:px-5 sm:py-4">
            <dt className="text-xs font-medium text-ink-muted">{kpi.label}</dt>
            <dd
              data-testid={kpi.testId}
              className="mt-1 text-xl sm:text-2xl font-semibold text-ink tabular-nums"
            >
              {kpi.value}
            </dd>
            <dd className="text-xs text-ink-subtle">{kpi.note}</dd>
          </div>
        ))}
      </dl>

      {/* Four teacher work areas */}
      <nav
        role="tablist"
        aria-label="Khu vực làm việc của giáo viên"
        data-testid="teacher-section-nav"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2"
      >
        {TEACHER_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const selected = activeTab === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`teacher-section-${sec.id}`}
              onClick={() => setActiveTab(sec.id)}
              className={`inline-flex items-center justify-center gap-2 min-h-11 px-3 rounded-xl text-sm whitespace-nowrap border transition-colors cursor-pointer ${
                selected
                  ? 'bg-primary-soft text-primary border-primary/40 font-semibold'
                  : 'bg-surface text-ink-muted border-border hover:text-ink hover:bg-surface-2 font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{sec.label}</span>
              {sec.id === 'cham-bai' && pendingCount > 0 && (
                <span className="rounded-full bg-warning-soft px-1.5 text-xs font-semibold text-warning tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {actionError && (
        <div
          role="alert"
          data-testid="classroom-error-banner"
          className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger animate-rise-in"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span className="leading-snug">{actionError}</span>
        </div>
      )}

      {actionBanner && (
        <div
          role="status"
          className="flex items-center gap-2 text-sm text-ink-muted animate-rise-in"
          data-testid="classroom-status-banner"
        >
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
          <span className="leading-snug">{actionBanner}</span>
        </div>
      )}


      {activeTab === 'lop' && (
        <div className="space-y-4" role="tabpanel" aria-label="Quản lý lớp">
          <div className="flex flex-wrap items-center justify-end gap-2">
  <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="open-lucky-wheel-btn"
              onClick={() => setIsLuckyWheelOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl bg-transparent hover:bg-surface-2 text-ink-muted hover:text-ink border border-border text-xs font-medium transition-colors cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5 shrink-0" />
              <span>Vòng quay gọi tên</span>
            </button>
            <button
              type="button"
              data-testid="classroom-print-worksheet-btn"
              onClick={() => setIsWorksheetModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl bg-transparent hover:bg-surface-2 text-ink-muted hover:text-ink border border-border text-xs font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>In phiếu viết A4</span>
            </button>
            <button
              type="button"
              data-testid="open-add-student-modal-btn"
              onClick={() => setIsAddStudentModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl bg-surface-2 hover:bg-primary-soft text-ink hover:text-primary border border-border text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Thêm học viên</span>
            </button>
          </div>
          </div>
          <div className="space-y-3.5">
  {/* Flat search & status filter bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="student-search-input"
              aria-label="Tìm kiếm học viên theo tên hoặc mã học viên"
              value={studentSearchQuery}
              onChange={(e) => {
                setStudentSearchQuery(e.target.value);
                if (activeTab !== 'lop') setActiveTab('lop');
              }}
              placeholder="Tìm kiếm học viên theo tên, mã HV hoặc cấp độ HSK..."
              className="w-full min-h-10 pl-9 pr-8 py-2 rounded-xl bg-surface border border-border text-sm text-ink placeholder:text-ink-muted"
            />
            {studentSearchQuery && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setStudentSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0" role="group" aria-label="Bộ lọc trạng thái học viên">
            {(
              [
                { id: 'all', label: `Tất cả (${studentCount})` },
                { id: 'completed', label: `Đã hoàn thành (${completedStudentsCount})` },
                { id: 'needs_support', label: `Cần kèm thêm (${needsSupportStudentsCount})` },
              ] as { id: StudentStatusFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`student-filter-${f.id}`}
                onClick={() => {
                  setStudentStatusFilter(f.id);
                  if (activeTab !== 'lop') setActiveTab('lop');
                }}
                className={`min-h-10 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  studentStatusFilter === f.id
                    ? 'bg-primary-soft text-primary border border-primary/40'
                    : 'bg-surface text-ink-muted border border-border hover:text-ink hover:bg-surface-2'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
          </div>
          <ClassroomGradingGrid
            studentsList={studentsList}
            filteredStudents={filteredStudents}
            submissionsList={submissionsList}
            activeAssignment={activePackage}
            onResetFilters={() => {
              setStudentSearchQuery('');
              setStudentStatusFilter('all');
            }}
            onOpenAddStudentModal={() => setIsAddStudentModalOpen(true)}
            onDeleteStudentClick={(st, e) => {
              e?.stopPropagation();
              setStudentToDelete(st);
            }}
            onReissueStudentCode={handleReissueStudentCode}
            onAwardBonusPoints={handleAwardBonusPoints}
            onOpenReviewModal={(st, sub) => {
              setReviewError(null);
              setReviewTarget({ student: st, submission: sub });
            }}
            studentToDelete={studentToDelete}
            onCloseDeleteModal={() => setStudentToDelete(null)}
            onConfirmDeleteStudent={handleConfirmDelete}
          />
        </div>
      )}

      {activeTab === 'giao-bai' && (
        <div role="tabpanel" aria-label="Giao bài tập" className="space-y-4">
          <RoomHeader
            as="h2"
            skill="write"
            icon={ClipboardList}
            title="Giao bài tập"
            hanzi="布置作业"
            description="Tạo bài từ bài học và gửi cho cả lớp"
            testId="assign-room-header"
          />
      <TeacherControlOverview
        studentsList={studentsList}
        activePackage={activePackage}
        assignmentTitle={assignmentTitle}
        onChangeAssignmentTitle={setAssignmentTitle}
        assignmentDueDate={assignmentDueDate}
        onChangeAssignmentDueDate={setAssignmentDueDate}
        selectedFile={selectedFile}
        onSelectFile={setSelectedFile}
        customPastedText={customPastedText}
        onChangeCustomPastedText={setCustomPastedText}
        isExtracting={isExtracting}
        onAssignUploadedFile={handleAssignUploadedFile}
        onAssignPreset={handleAssignPreset}
        onClearAssignment={handleClearAssignment}
        successBanner={successBanner}
        assignError={assignError}
        onSwitchToStudentView={onSwitchToStudentView}
        onFilterUnsubmitted={() => {
          setSubmissionFilter('unsubmitted');
          setActiveTab('cham-bai');
        }}
        onOpenAddStudentModal={() => setIsAddStudentModalOpen(true)}
      />
        </div>
      )}

      {activeTab === 'cham-bai' && (
        <div className="space-y-4" role="tabpanel" aria-label="Chấm bài">
          <RoomHeader
            as="h2"
            skill="write"
            icon={ClipboardCheck}
            title="Chấm bài"
            hanzi="批改作业"
            description="Xem bài nộp, rà soát chấm nháp và gửi nhận xét"
            badge={submissionCounts.pending > 0 ? `${submissionCounts.pending} chờ chấm` : undefined}
            testId="grading-room-header"
          />
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Lọc theo trạng thái nộp bài"
            data-testid="submission-status-filter"
          >
            {(
              [
                { id: 'all', label: 'Tất cả', count: studentCount },
                { id: 'unsubmitted', label: 'Chưa nộp', count: submissionCounts.unsubmitted },
                { id: 'pending', label: 'Chờ chấm', count: submissionCounts.pending },
                { id: 'graded', label: 'Đã chấm', count: submissionCounts.graded },
              ] as { id: SubmissionFilter; label: string; count: number }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={submissionFilter === f.id}
                data-testid={`submission-filter-${f.id}`}
                onClick={() => setSubmissionFilter(f.id)}
                className={`xz-filter ${f.id === 'pending' && f.count > 0 ? 'xz-filter-pending' : ''}`}
              >
                {f.label} <span className="xz-filter-count">{f.count}</span>
              </button>
            ))}
          </div>
          <StudentProgressTable
            studentsList={studentsList}
            filteredStudents={gradingStudents}
            submissionsList={submissionsList}
            onExportCsv={handleExportCsv}
            onOpenReviewModal={(st, sub) => {
              setReviewError(null);
              setReviewTarget({ student: st, submission: sub });
            }}
            onOpenAddStudentModal={() => setIsAddStudentModalOpen(true)}
            onResetFilters={() => {
              setStudentSearchQuery('');
              setStudentStatusFilter('all');
              setSubmissionFilter('all');
            }}
          />
        </div>
      )}

      {activeTab === 'bao-cao' && (
        <div role="tabpanel" aria-label="Báo cáo" className="space-y-4">
          <RoomHeader
            as="h2"
            skill="class"
            icon={BarChart3}
            title="Báo cáo lớp"
            hanzi="学习报告"
            description="Xem kết quả bài tập và chuẩn bị bài ôn cho lớp"
            testId="report-room-header"
          />
        <ClassSkillReport key={(activeClassMeta?.classId ?? '') + ':' + activePackage.id}
          students={studentsList} submissions={submissionsList} active={activePackage}
          teacher={cleanTeacherName || 'Giáo viên HSK'} busy={isExtracting}
          onPublish={pkg => void publishPrepared(pkg, true)}/>
        <ClassroomAnalyticsPanel
          readingHistory={readingHistory}
          handwritingHistory={handwritingHistory}
          onOpenWorksheetModal={() => setIsWorksheetModalOpen(true)}
        />
        </div>
      )}

      <SubmissionReviewModal
        isOpen={Boolean(reviewTarget)}
        student={reviewTarget?.student || null}
        submission={reviewTarget?.submission}
        activeAssignment={activePackage}
        isSaving={isSavingReview}
        errorMessage={reviewError}
        onClose={() => {
          if (!isSavingReview) {
            setReviewTarget(null);
            setReviewError(null);
          }
        }}
        onSaveReview={handleSaveSubmissionReview}
      />

      <ClassroomAddStudentModal
        isOpen={isAddStudentModalOpen}
        onClose={() => setIsAddStudentModalOpen(false)}
        onAddStudent={(newStudent) => {
          const updated = [newStudent, ...studentsList];
          persistRosterAndSync(updated);
          setActiveTab('lop');
          setIsAddStudentModalOpen(false);
          setActionBanner(`Đã thêm học viên "${newStudent.name}" (${newStudent.studentCode})! Sĩ số mới: ${updated.length}.`);
          playGentleChime(783.99, 0.25);
        }}
        existingStudentsCount={studentsList.length}
      />

      <ClassroomLuckyWheelModal
        isOpen={isLuckyWheelOpen}
        onClose={() => setIsLuckyWheelOpen(false)}
        studentsList={studentsList}
        onAwardBonusPoints={handleAwardBonusPoints}
      />

      <WorksheetPreviewModal
        isOpen={isWorksheetModalOpen}
        onClose={() => setIsWorksheetModalOpen(false)}
        slides={slides && slides.length > 0 ? slides : INITIAL_VOCAB_SLIDES}
      />
    </div>
  );
};
