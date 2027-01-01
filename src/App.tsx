import { flashcardPath } from './utils/flashcardLink';
import { SheepLogo } from './components/brand/SheepLogo';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lookupDestination } from './utils/lookupIntent';
import { SelectionLookup } from './components/ui/SelectionLookup';
import type { QuickSearchTarget } from './components/layout/HeaderQuickSearch';
import type { DonDonAssistantProps } from './components/DonDonAssistant';
import { LessonSectionTabs } from './components/layout/LessonSectionTabs';
import { PomodoroTimer, FocusSlot } from './components/layout/PomodoroTimer';
import { useNavigation } from './components/layout/navigation';
import { SettingsMenuPanel } from './components/layout/SettingsMenuPanel';
import {
  DARK_THEME_ID,
  JADE_THEME_ID,
  LIGHT_THEME_ID,
  SAKURA_THEME_ID,
  SELECTABLE_THEME_IDS,
  SKY_THEME_ID,
  BURGUNDY_THEME_ID,
  isLightThemeId,
  resolveThemeId,
  systemPrefersDark,
} from './utils/themePreference';
import { usePageEnterAnimation } from './hooks/usePageEnterAnimation';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistentSlideIndex } from './hooks/usePersistentSlideIndex';
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  Link,
} from 'react-router-dom';
import {
  AlertTriangle,
  AudioLines,
  Menu,
  BookOpen,
  BookOpenCheck,
  Puzzle,
  Check,
  Cloud,
  CloudOff,
  GraduationCap,
  Home,
  SendHorizontal,
  Mic,
  Music2,
  Headphones,
  LibraryBig,
  Users,
  SquarePlay,
  Search,
  Layers,
  Lock,
  LogIn,
  PenTool,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Settings,
  FileText,
} from 'lucide-react';
import { STARTER_DECK } from './utils/starterDeck';
import {
  TEACHER_THEME_PRESETS,
  TeacherThemePreset,
  VocabSlide,
} from './data/chineseData';
const SlideDeckStudio = React.lazy(() =>
  import('./components/SlideDeckStudio').then((m) => ({ default: m.SlideDeckStudio }))
);
import {
  getStoredStudentRoster,
  saveStoredClassSubmissions,
  STORAGE_KEY_STUDENTS,
} from './components/classroom/classroomRosterData';
import type { AuthEntry, UserProfile, UserRole } from './components/AuthModal';
import { LazyErrorBoundary } from './components/LazyErrorBoundary';
const HomeDashboard = React.lazy(() =>
  import('./components/HomeDashboard').then(m => ({ default: m.HomeDashboard }))
);
const HeaderQuickSearch = React.lazy(() =>
  import('./components/layout/HeaderQuickSearch').then(m => ({ default: m.HeaderQuickSearch }))
);
import { StreakReminderScheduler } from './components/StreakReminderScheduler';
import { StudyTimeTracker } from './components/StudyTimeTracker';
import { PageSkeleton, HomeSkeleton } from './components/ui/PageSkeleton';
import { Button } from './components/ui/Button';
import { ReturnToLessonBanner } from './components/ui/ReturnToLessonBanner';
import { getLearningReturnContext, saveLearningReturnContext } from './utils/learningReturnContext';
import { appStore, useAppStoreSelector } from './context/AppStoreContext';
import {
  AppSidebar,
  AppTabBar,
  Avatar,
  NavItem,
  NavSection,
} from './components/layout/AppShell';

// The login dialog pulls in Firebase; load it only when it's opened.
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const StrokeWritingModal = React.lazy(() =>
  import('./components/StrokeWritingModal').then((m) => ({ default: m.StrokeWritingModal }))
);
const WritingStudioPage = React.lazy(() =>
  import('./components/WritingStudioPage').then((m) => ({ default: m.WritingStudioPage }))
);
const StudentAssignmentArena = React.lazy(() =>
  import('./components/StudentAssignmentArena').then((m) => ({ default: m.StudentAssignmentArena }))
);
const PracticeStudio = React.lazy(() =>
  import('./components/PracticeStudio').then((m) => ({ default: m.PracticeStudio }))
);
const HskPracticeHub = React.lazy(() =>
  import('./components/hskExam/HskPracticeHub').then((m) => ({ default: m.HskPracticeHub }))
);
const ShadowingStudio = React.lazy(() =>
  import('./components/ShadowingStudio').then((m) => ({ default: m.ShadowingStudio }))
);
const DictionaryStudio = React.lazy(() =>
  import('./components/dictionary/DictionaryStudio').then((m) => ({ default: m.DictionaryStudio }))
);
const ClassroomManager = React.lazy(() =>
  import('./components/ClassroomManager').then((m) => ({ default: m.ClassroomManager }))
);
const PrivacyPolicyPage = React.lazy(() =>
  import('./components/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const DonDonAssistant = React.lazy(() =>
  import('./components/DonDonAssistant').then((m) => ({ default: m.DonDonAssistant }))
);
const PublicLandingPage = React.lazy(() =>
  import('./components/marketing/PublicLandingPage').then((m) => ({ default: m.PublicLandingPage }))
);
const PricingPage = React.lazy(() =>
  import('./components/marketing/LegalAndGuidePages').then((m) => ({ default: m.PricingPage }))
);
const TermsOfServicePage = React.lazy(() =>
  import('./components/marketing/LegalAndGuidePages').then((m) => ({ default: m.TermsOfServicePage }))
);
const UserGuidePage = React.lazy(() =>
  import('./components/marketing/UserGuidePage').then((m) => ({ default: m.UserGuidePage }))
);
const ProfileSettingsPage = React.lazy(() =>
  import('./components/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage }))
);
const SuperAdminConsole = React.lazy(() =>
  import('./components/admin/SuperAdminConsole').then((m) => ({ default: m.SuperAdminConsole }))
);
const DictationStudio = React.lazy(() => import('./components/shadowing/DictationStudio'));
const StudyRoom = React.lazy(() => import('./components/studyroom/StudyRoom'));
const ReadingStudio = React.lazy(() => import('./components/reading/ReadingStudio'));
const LiteratureAndGrammarBrowser = React.lazy(() =>
  import('./components/content/LiteratureAndGrammarBrowser').then((m) => ({
    default: m.LiteratureAndGrammarBrowser,
  }))
);
import { usePageSeo } from './utils/seoManager';
import { cancelChineseSpeech, getIsSpeaking, speakChinese } from './utils/speech';
import {
  BinBinSlidePayload,
  createCustomVocabSlide,
  repairAndUpgradeSlide,
  SMART_HANZI_DICTIONARY,
} from './utils/chineseEngine';
import {
  applyStudentLearnedToSlides,
  getCurrentSyncStatus,
  getStudentLearnedSlideIds,
  isAssignmentSubmitted,
  isTeacherSessionUnlocked,
  loadActiveClassroomSession,
  loadSelfStudyName,
  runStorageMigrations,
  saveSelfStudyName,
  saveActiveClassroomSession,
  saveStudentLearnedSlideIds,
  setActiveStudentStorageId,
  setTeacherSessionUnlocked,
  SyncStatus,
} from './utils/storageService';
import {
  mergeRemoteFirestoreSrsIntoLocal,
  recordDailyWordReview,
} from './utils/hskStudyHelpers';
import {
  getStoredAssignment,
  hasAssignmentQuestions,
  saveStoredAssignment,
} from './utils/assignmentParser';
import { countDueReviewWords, loadStoredSrsRecords } from './utils/hskStudyHelpers';
import { useJourneySync } from './utils/journeyStore';
import { currentFirebaseUid, loadFirebase } from './firebaseClient';

// Năm chủ đề chọn được trong Cài đặt; các preset khác vẫn nằm trong dữ liệu cho bài giảng cũ.
const UI_MODE_LABELS: Record<string, { name: string; subtitle: string }> = {
  [LIGHT_THEME_ID]: { name: '宣纸 Giấy son', subtitle: 'giấy gạo · đỏ son' },
  [SAKURA_THEME_ID]: { name: '桃花 Hoa đào', subtitle: 'hồng đào' },
  [JADE_THEME_ID]: { name: '青瓷 Ngọc bích', subtitle: 'xanh men ngọc' },
  [SKY_THEME_ID]: { name: '青花 Sứ lam', subtitle: 'xanh sứ Cảnh Đức' },
  [BURGUNDY_THEME_ID]: { name: '酒红 Đỏ rượu', subtitle: 'đỏ burgundy · trắng kem' },
  [DARK_THEME_ID]: { name: '墨夜 Đêm mực', subtitle: 'mực tàu · vàng kim' },
};
const UI_MODE_THEMES = SELECTABLE_THEME_IDS.map((id) => TEACHER_THEME_PRESETS.find((t) => t.id === id))
  .filter((t): t is TeacherThemePreset => Boolean(t))
  .map((t) => ({ ...t, ...UI_MODE_LABELS[t.id] }));
const STORAGE_KEY_UI_THEME = 'hanu_ui_theme';
const STORAGE_KEY_SIDEBAR_PINNED = 'hanu_sidebar_pinned_v1';


function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

type TeacherTab = 'lesson-builder' | 'class-manager';
type StudentTab = 'today-lesson' | 'flashcard-srs' | 'quiz-leaderboard';

function AssignmentRouteWrapper({
  slides,
  studentName,
  onSelectStudentName,
  onSwitchToTeacherView,
}: {
  slides: VocabSlide[];
  studentName: string;
  onSelectStudentName: (name: string) => void;
  onSwitchToTeacherView: () => void;
}) {
  const { id } = useParams<{ id?: string }>();
  // Practice used to live under /bai-tap; keep old links working.
  if (id === 'speedtest' || id === 'kiem-tra') return <Navigate to="/luyen-tap/trac-nghiem" replace />;
  if (id === 'sentence-builder' || id === 'ghep-cau') return <Navigate to="/luyen-tap/ghep-cau" replace />;
  const normalizedSection = id === 'leaderboard' || id === 'xep-hang' ? 'leaderboard' : 'homework';

  return (
    <LazyErrorBoundary fallbackLabel="Không thể tải khu vực Bài tập HSK.">
      <Suspense
        fallback={<PageSkeleton label="Đang tải bài tập…" />}
      >
        <StudentAssignmentArena
          slides={slides}
          studentName={studentName}
          initialSection={normalizedSection}
          onSelectStudentName={onSelectStudentName}
          onSwitchToTeacherView={onSwitchToTeacherView}
        />
      </Suspense>
    </LazyErrorBoundary>
  );
}

const wideScreen = typeof window === 'undefined' ? null : window.matchMedia('(min-width: 64rem)');
function subscribeWidth(update: () => void) {
  wideScreen?.addEventListener('change', update);
  return () => wideScreen?.removeEventListener('change', update);
}
const isWide = () => wideScreen?.matches ?? false;

// The assistant used to download immediately even though its closed widget
// was invisible. The store preserves the initial question during loading and
// keeps the conversation mounted after the first open until account changes.
function AssistantLauncher(props: DonDonAssistantProps) {
  const requested = useAppStoreSelector(st => st.binbinOpenTick > 0 || st.binbinIsOpen);
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    if (requested) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setKeyboard(true);
      appStore.openBinBinAssistant();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [requested]);
  if (!requested) return null;
  return (
    <Suspense fallback={<span role="status" className="sr-only">Đang mở trợ giảng…</span>}>
      <DonDonAssistant {...props} focusOnFirstOpen={keyboard} />
    </Suspense>
  );
}

// These fragments only choose the sign-in form. Permission checks stay separate.
const authHashes: Record<AuthEntry, string> = { self: '', class: '#vao-lop', teacher: '#giao-vien' };

const publicPages = new Set(['/gioi-thieu', '/bang-gia', '/huong-dan', '/dieu-khoan']);
const isEntryPage = (pathname: string) => publicPages.has(pathname) || pathname === '/dang-nhap';

export default function App() {
  const [focusHost, setFocusHost] = React.useState<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigationType = useNavigationType();
  const desktop = React.useSyncExternalStore(subscribeWidth, isWide, () => false);
  usePageSeo(location.pathname, location.search);
  // Stop an outgoing lesson, including pending voice discovery. Query-only
  // changes such as showing pinyin or translating a line keep the audio.
  useEffect(() => () => {
    if (getIsSpeaking()) cancelChineseSpeech();
  }, [location.pathname]);
  const pageEnterRef = usePageEnterAnimation<HTMLDivElement>(location.pathname);
  const navigate = useNavigate();

  const [selectedStudentName, setSelectedStudentName] = useState<string>(() => {
    const activeSession = loadActiveClassroomSession();
    if (activeSession?.role === 'student' && activeSession.displayName) {
      return activeSession.displayName;
    }
    const roster = getStoredStudentRoster();
    return roster[0]?.name || loadSelfStudyName();
  });

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const activeSession = loadActiveClassroomSession();
    if (activeSession) {
      return {
        role: activeSession.role,
        name:
          activeSession.displayName ||
          activeSession.studentName ||
          activeSession.teacherName ||
          loadSelfStudyName(),
        uid: activeSession.uid,
        email: activeSession.email,
        classId: activeSession.classId,
        classCode: activeSession.joinCode || undefined,
        studentCode: activeSession.studentCode,
        isDemo: activeSession.isDemo,
      };
    }
    const roster = getStoredStudentRoster();
    const initialStudent = roster[0]?.name || loadSelfStudyName();
    return {
      role: 'student',
      name: initialStudent,
    };
  });

  const [authEntry, setAuthEntry] = useState<AuthEntry | null>(null);
  const standaloneEntry = (Object.keys(authHashes) as AuthEntry[]).find(entry => authHashes[entry] === location.hash) ?? 'self';

  function openAuth(entry: AuthEntry) {
    if (location.pathname !== '/dang-nhap') return setAuthEntry(entry);
    navigate({ search: location.search, hash: authHashes[entry] }, { replace: true, preventScrollReset: true });
  }

  const [teacherTab, setTeacherTab] = useState<TeacherTab>('lesson-builder');
  const [studentTab, setStudentTab] = useState<StudentTab>('today-lesson');
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  // Thanh điều hướng trái trên màn hình rộng: mặc định mở sẵn cho người học mới (vẫn tôn trọng lựa chọn bỏ ghim '0').
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_SIDEBAR_PINNED) !== '0';
    } catch {
      return true;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  const [slides, setSlides] = useState<VocabSlide[]>(() =>
    runStorageMigrations(STARTER_DECK)
  );
  // Tách khóa lưu activeSlideId theo tài khoản + lớp học để tải lại trang luôn khôi phục đúng từ đang học.
  const slideStorageScope = `${
    userProfile.uid || userProfile.studentCode || userProfile.name || 'guest'
  }__${userProfile.classId || 'self'}`;
  const [activeSlideIndex, setActiveSlideIndex] = usePersistentSlideIndex(
    slides,
    0,
    slideStorageScope
  );
  const [writingModal, setWritingModal] = useState<{ slide: VocabSlide; initialIndex: number } | null>(null);
  const openWritingModal = (slide: VocabSlide, initialIndex = 0) => setWritingModal({ slide, initialIndex });
  const [selectedTheme, setSelectedTheme] = useState<TeacherThemePreset>(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY_UI_THEME);
    } catch {
      // storage unavailable: follow the system setting
    }
    const resolvedId = resolveThemeId(stored, systemPrefersDark());
    const match = TEACHER_THEME_PRESETS.find((t) => t.id === resolvedId);
    if (match) return match;
    return TEACHER_THEME_PRESETS.find((t) => t.id === 'classic') || TEACHER_THEME_PRESETS[0];
  });
  const [classroomStudentCount, setClassroomStudentCount] = useState<number>(
    () => getStoredStudentRoster().length
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => getCurrentSyncStatus());

  // Teacher pages need a teacher sign-in on this device (the server re-checks every request).
  const hasTeacherAccess = () =>
    isTeacherSessionUnlocked() || loadActiveClassroomSession()?.role === 'teacher';
  const teacherLocked = !hasTeacherAccess();

  // Sync URL pathname with userProfile.role, studentTab, and teacherTab
  useEffect(() => {
    const path = location.pathname;
    if (path === '/dang-nhap') setAuthEntry(null);
    if (path === '/tu-dien' || path === '/flashcard') window.scrollTo({ top: 0, behavior: 'instant' });
    if (path === '/hoc') {
      if (userProfile.role !== 'student') {
        setUserProfile((prev) => ({ ...prev, role: 'student' }));
      }
      setStudentTab('today-lesson');
      const requestedSlideId = new URLSearchParams(location.search).get('slide');
      if (requestedSlideId) {
        const matchedIdx = slides.findIndex((s) => s.id === requestedSlideId);
        if (matchedIdx >= 0) {
          setActiveSlideIndex(matchedIdx);
        }
      }
    } else if (path === '/flashcard') {
      if (userProfile.role !== 'student') {
        setUserProfile((prev) => ({ ...prev, role: 'student' }));
      }
      setStudentTab('flashcard-srs');
    } else if (path === '/bai-tap' || path.startsWith('/bai-tap/')) {
      if (userProfile.role !== 'student') {
        setUserProfile((prev) => ({ ...prev, role: 'student' }));
      }
      setStudentTab('quiz-leaderboard');
    } else if (path === '/giao-vien/soan-bai') {
      if (teacherLocked) return;
      if (userProfile.role !== 'teacher') {
        setUserProfile((prev) => ({
          ...prev,
          role: 'teacher',
          name: prev.role === 'teacher' ? prev.name : 'Giáo viên',
        }));
      }
      setTeacherTab('lesson-builder');
    } else if (path.startsWith('/giao-vien/lop/')) {
      if (teacherLocked) return;
      const routeClassId = path.split('/giao-vien/lop/')[1]?.split('/')[0] || '';
      setUserProfile((prev) => ({
        ...prev,
        role: 'teacher',
        name:
          prev.role === 'teacher' && !/^học viên/i.test(prev.name)
            ? prev.name
            : 'Giáo viên',
        classId: prev.classId || routeClassId || undefined,
      }));
      setTeacherTab('class-manager');
    }
  }, [location.pathname, location.search, teacherLocked]);

  // Firebase loads in the background after the first screen (see firebaseClient.ts).
  // firebaseUid is the reactive "signed in" signal for the effects below.
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  useJourneySync(firebaseUid);

  // A saved real session means the profile is about to be restored: show the home
  // skeleton until Firebase answers (capped so a slow network never blocks the page).
  const [isRestoringSession, setIsRestoringSession] = useState(() => {
    const saved = loadActiveClassroomSession();
    return Boolean(saved && !saved.isDemo);
  });
  useEffect(() => {
    if (!isRestoringSession) return;
    const t = window.setTimeout(() => setIsRestoringSession(false), 2500);
    return () => window.clearTimeout(t);
  }, [isRestoringSession]);

  // Listen to Firebase Auth state changes and active classroom Firestore subscriptions
  useEffect(() => {
    let cancelled = false;
    let unsubAuth: (() => void) | undefined;
    loadFirebase()
      .then(({ auth, onAuthStateChanged }) => {
        if (cancelled) return;
        unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUid(user?.uid ?? null);
      setIsRestoringSession(false);
      if (!user) return;
      const session = loadActiveClassroomSession();
      if (session && !session.isDemo) {
        setUserProfile((prev) => ({
          ...prev,
          uid: user.uid,
          email: user.email || prev.email,
        }));
      } else if (!session && !user.isAnonymous) {
        // Tài khoản email/Google tự học (không có lớp): khôi phục khi tải lại trang.
        setUserProfile((prev) =>
          prev.uid === user.uid
            ? prev
            : {
                role: 'student',
                name: user.displayName || (user.email ? user.email.split('@')[0] : loadSelfStudyName()),
                uid: user.uid,
                email: user.email || undefined,
                isDemo: false,
              }
        );
      }
        });
      })
      .catch(() => {
        // Offline or blocked: the app keeps working with local data.
        setIsRestoringSession(false);
      });
    return () => {
      cancelled = true;
      unsubAuth?.();
    };
  }, []);

  // Real-time Firestore listener for active class (slides, assignment, roster/leaderboard)
  useEffect(() => {
    // Wait for the restored Firebase session (it arrives asynchronously after load).
    if (!firebaseUid) return;
    const activeSession = loadActiveClassroomSession();
    const classId = userProfile.classId || activeSession?.classId;
    if (!classId || classId.startsWith('demo-')) return;

    let cancelled = false;
    let unsubClassroom: (() => void) | undefined;
    void loadFirebase().then(({ subscribeToClassroom }) => {
      if (cancelled) return;
      unsubClassroom = subscribeToClassroom(
      classId,
      userProfile.role,
      {
        onDeckSlides: (remoteSlides) => {
          if (remoteSlides.length > 0) {
            const studentKey =
              userProfile.studentCode || firebaseUid || selectedStudentName || userProfile.uid || 'HV-001';
            setSlides((prev) => {
              const remoteHanzis = new Set(remoteSlides.map((s) => s.hanzi));
              const localCustom = prev.filter((s) => !remoteHanzis.has(s.hanzi));
              return applyStudentLearnedToSlides([...remoteSlides, ...localCustom], studentKey);
            });
          }
        },
        onAssignment: (pkg) => {
          saveStoredAssignment(pkg);
        },
        onStudentsRoster: (students) => {
          try {
            localStorage.setItem(STORAGE_KEY_STUDENTS, JSON.stringify(students));
            setClassroomStudentCount(students.length);
            window.dispatchEvent(
              new CustomEvent('hanu_students_updated', { detail: students.length })
            );
          } catch {
            // ignore
          }
        },
        onSubmissions: (submissions) => {
          saveStoredClassSubmissions(submissions);
          appStore.notifySubmissionsUpdated();
        },
        onLeaderboard: (leaderboardRows) => {
          if (userProfile.role === 'student') {
            try {
              const mapped = leaderboardRows.map((row, idx) => ({
                id: row.uid || `lb-${idx + 1}`,
                studentCode: row.studentCode || `HV-${String(idx + 1).padStart(3, '0')}`,
                hskLevel: (row.hskLevel as any) || '',
                name: row.name,
                // Bảng xếp hạng trên Firestore chỉ có điểm, thời gian và chuỗi ngày;
                // các cột chi tiết để trống thay vì điền số giả.
                vocabScore: '',
                writingScore: '',
                quizScore: '',
                totalPoints: row.score,
                status: 'Đã chấm tự động' as const,
                timeSeconds: row.timeSeconds,
                streak: row.streak,
                feedback: 'Đồng bộ từ Bảng Xếp Hạng Lớp (Firestore).',
              }));
              localStorage.setItem(STORAGE_KEY_STUDENTS, JSON.stringify(mapped));
              setClassroomStudentCount(mapped.length);
              window.dispatchEvent(
                new CustomEvent('hanu_students_updated', { detail: mapped.length })
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    });

    return () => {
      cancelled = true;
      unsubClassroom?.();
    };
  }, [userProfile.classId, userProfile.role, firebaseUid]);

  // Real-time Firestore listener for personal Student SRS ("users/{uid}/srs/{wordId}")
  useEffect(() => {
    if (userProfile.role !== 'student') return;
    const uid = firebaseUid || userProfile.uid;
    if (!uid || uid.startsWith('demo-')) return;

    let cancelled = false;
    let unsubSrs: (() => void) | undefined;
    void loadFirebase().then(({ subscribeToStudentSrs }) => {
      if (cancelled) return;
      unsubSrs = subscribeToStudentSrs(uid, (srsMap) => {
      if (Object.keys(srsMap).length === 0) return;
      const learnedIds = new Set<string>();
      Object.entries(srsMap).forEach(([wordId, data]) => {
        if (data?.learned) {
          learnedIds.add(wordId);
        }
      });
      const studentKey = userProfile.studentCode || uid;
      saveStudentLearnedSlideIds(learnedIds, studentKey);
      setSlides((prev) => {
        mergeRemoteFirestoreSrsIntoLocal(prev, srsMap, studentKey);
        return applyStudentLearnedToSlides(prev, studentKey);
      });
      appStore.notifySrsUpdated();
    });
    });
    return () => {
      cancelled = true;
      unsubSrs?.();
    };
  }, [
    firebaseUid,
    userProfile.uid,
    userProfile.role,
    userProfile.studentCode,
    selectedStudentName,
  ]);

  // App bus (AppStoreContext): BinBin panel, sync status and data mode live there.
  const binbinDock = useAppStoreSelector((st) => ({
    isOpen: st.binbinIsOpen,
    mode: st.binbinDisplayMode,
  }));
  const isBinBinDockedOpen = binbinDock.isOpen && binbinDock.mode === 'docked';
  const storeSyncStatus = useAppStoreSelector((st) => st.syncStatus);
  const binbinApplyPayload = useAppStoreSelector((st) => st.binbinApplySlidePayload);
  const isFirstStoreSync = useRef(true);

  useEffect(() => {
    if (isFirstStoreSync.current) {
      isFirstStoreSync.current = false;
      return;
    }
    setSyncStatus(storeSyncStatus);
  }, [storeSyncStatus]);

  useEffect(() => {
    const handleRosterUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<number>;
      if (typeof customEvent.detail === 'number') {
        setClassroomStudentCount(customEvent.detail);
      } else {
        setClassroomStudentCount(getStoredStudentRoster().length);
      }
    };
    window.addEventListener('hanu_students_updated', handleRosterUpdate);
    return () => {
      window.removeEventListener('hanu_students_updated', handleRosterUpdate);
    };
  }, []);


  useEffect(() => {
    const roster = getStoredStudentRoster();
    const matched = roster.find(
      (s) => s.studentCode === userProfile.studentCode || s.name === selectedStudentName
    );
    const studentKey =
      userProfile.studentCode || firebaseUid || matched?.studentCode || selectedStudentName || 'HV-001';
    setActiveStudentStorageId(studentKey);
    setSlides((prev) => applyStudentLearnedToSlides(prev, studentKey));
    window.dispatchEvent(new CustomEvent('hanu_srs_updated'));
  }, [selectedStudentName, userProfile.studentCode, firebaseUid]);

  const studioSectionRef = useRef<HTMLElement | null>(null);

  const isFirstThemeApply = useRef(true);
  useEffect(() => {
    const root = document.documentElement;
    // Cross-fade colours when the user switches theme (not on first paint).
    let fadeTimer: number | undefined;
    if (!isFirstThemeApply.current && !prefersReducedMotion()) {
      root.classList.add('theme-transition');
      fadeTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 350);
    }
    isFirstThemeApply.current = false;
    root.setAttribute('data-theme', selectedTheme.id);
    const canvas = getComputedStyle(root).getPropertyValue('--token-canvas').trim();
    if (canvas) {
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => {
        meta.content = canvas;
      });
    }
    try {
      localStorage.setItem(STORAGE_KEY_UI_THEME, selectedTheme.id);
    } catch {
      // ignore storage errors
    }
    return () => {
      if (fadeTimer) window.clearTimeout(fadeTimer);
      root.classList.remove('theme-transition');
    };
  }, [selectedTheme]);

  // Gentle fade/rise of the page content on navigation. Uses the Web Animations
  // API so the route components are not remounted (their state is kept).
  const previousPath = useRef(location.pathname);
  React.useLayoutEffect(() => {
    const from = previousPath.current;
    const to = location.pathname;
    if (from === to) return;
    previousPath.current = to;
    // A footer link must not land halfway down the next page. Keep Back/Forward
    // restoration and section anchors. The sign-in fragments select forms.
    if (navigationType !== 'POP' && (isEntryPage(from) || isEntryPage(to)) &&
        (!location.hash || to === '/dang-nhap')) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    const el = studioSectionRef.current;
    if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
    el.animate(
      [
        { opacity: 0, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
  }, [location.pathname, location.hash, navigationType]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsMenuOpen(false);
        setWritingModal(null);
        setAuthEntry(null);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(e.target as Node)
      ) {
        setSettingsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const scrollToStudio = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const applyRoleSwitch = (targetRole: UserRole, desiredTeacherTab?: TeacherTab) => {
    const roster = getStoredStudentRoster();
    const validStudentName = roster.some((s) => s.name === selectedStudentName)
      ? selectedStudentName
      : roster[0]?.name || loadSelfStudyName();
    if (targetRole === 'student' && validStudentName !== selectedStudentName) {
      setSelectedStudentName(validStudentName);
    }
    const nextClassId = userProfile.classId || 'lop-cua-toi';
    setUserProfile((prev) => ({
      ...prev,
      role: targetRole,
      name:
        targetRole === 'teacher'
          ? prev.role === 'teacher'
            ? prev.name
            : 'Giáo viên'
          : validStudentName,
    }));

    if (targetRole === 'teacher') {
      const nextTab = desiredTeacherTab || teacherTab;
      setTeacherTab(nextTab);
      if (nextTab === 'class-manager') {
        navigate(`/giao-vien/lop/${nextClassId}`);
      } else {
        navigate('/giao-vien/soan-bai');
      }
    } else {
      navigate('/hoc');
    }
  };

  const handleQuickSwitchRole = (targetRole: UserRole, desiredTeacherTab?: TeacherTab) => {
    if (targetRole === 'teacher' && userProfile.role !== 'teacher') {
      if (hasTeacherAccess()) {
        applyRoleSwitch('teacher', desiredTeacherTab);
        return;
      }
      openAuth('teacher');
      return;
    }
    applyRoleSwitch(targetRole, desiredTeacherTab);
  };

  const handleSelectNavTarget = (target: 'vocab' | 'writing' | 'quiz' | 'class') => {
    if (target === 'vocab' || target === 'writing') {
      if (userProfile.role === 'teacher') {
        setTeacherTab('lesson-builder');
        navigate('/giao-vien/soan-bai');
      } else {
        setStudentTab('today-lesson');
        navigate('/hoc');
      }
      if (target === 'writing') {
        const current = slides[activeSlideIndex] || slides[0];
        speakChinese(current.hanzi);
      }
    } else if (target === 'quiz') {
      setUserProfile((prev) => ({ ...prev, role: 'student' }));
      setStudentTab('quiz-leaderboard');
      navigate('/bai-tap');
    } else if (target === 'class') {
      handleQuickSwitchRole('teacher', 'class-manager');
    }
    scrollToStudio();
  };

  const persistCustomSlides = (allSlides: VocabSlide[]) => {
    try {
      localStorage.setItem('hanu_full_slides_deck_v3', JSON.stringify(allSlides));
      const baseHanzis = new Set(STARTER_DECK.map((s) => s.hanzi));
      const customOnly = allSlides.filter((s) => !baseHanzis.has(s.hanzi));
      localStorage.setItem('hanu_custom_vocab_slides_v2', JSON.stringify(customOnly));
      if (
        userProfile.role === 'teacher' &&
        userProfile.classId &&
        !userProfile.classId.startsWith('demo-')
      ) {
        const classId = userProfile.classId;
        void loadFirebase()
          .then(({ saveTeacherDeckToFirestore }) => saveTeacherDeckToFirestore(classId, allSlides))
          .catch(() => {});
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const handleToggleLearnedSlide = (slideId: string, source?: 'review') => {
    const roster = getStoredStudentRoster();
    const matched = roster.find(
      (s) => s.studentCode === userProfile.studentCode || s.name === selectedStudentName
    );
    const studentKey =
      userProfile.studentCode || firebaseUid || matched?.studentCode || selectedStudentName || 'HV-001';

    setSlides((prev) => {
      const updated = prev.map((s) => (s.id === slideId ? { ...s, learned: !s.learned } : s));
      const learnedIds = getStudentLearnedSlideIds(studentKey);
      const targetSlide = updated.find((s) => s.id === slideId);
      if (targetSlide?.learned) {
        learnedIds.add(slideId);
        recordDailyWordReview(slideId, updated);
      } else {
        learnedIds.delete(slideId);
      }
      saveStudentLearnedSlideIds(learnedIds, studentKey);
      persistCustomSlides(updated);
      const signedInUid = currentFirebaseUid();
      // The review flow already syncs the complete schedule in one write.
      if (signedInUid && targetSlide && source !== 'review') {
        const record = {
          slideId,
          hanzi: targetSlide.hanzi,
          pinyin: targetSlide.pinyin,
          meaning: targetSlide.meaning,
          learned: Boolean(targetSlide.learned),
        };
        void loadFirebase()
          .then(({ saveStudentSrsWordToFirestore }) =>
            saveStudentSrsWordToFirestore(signedInUid, slideId, record)
          )
          .catch(() => {});
      }
      return updated;
    });
    setWritingModal((prev) =>
      prev?.slide.id === slideId
        ? { ...prev, slide: { ...prev.slide, learned: !prev.slide.learned } }
        : prev
    );
  };

  const handleAddSlides = (newSlides: VocabSlide[]) => {
    setSlides((prev) => {
      const updated = [...prev, ...newSlides];
      persistCustomSlides(updated);
      return updated;
    });
  };

  const handleUpdateSlide = (updatedSlide: VocabSlide) => {
    setSlides((prev) => {
      const updated = prev.map((s) => (s.id === updatedSlide.id ? updatedSlide : s));
      persistCustomSlides(updated);
      return updated;
    });
  };

  const handleReplaceAllSlides = (nextSlides: VocabSlide[]) => {
    if (!Array.isArray(nextSlides) || nextSlides.length === 0) return;
    const normalized = nextSlides
      .filter((s) => s && s.hanzi)
      .map((s) => repairAndUpgradeSlide(s));
    if (normalized.length === 0) return;
    setSlides(normalized);
    setActiveSlideIndex(0);
    persistCustomSlides(normalized);
  };

  const handleResetDefaultSlides = () => {
    try {
      localStorage.removeItem('hanu_full_slides_deck_v3');
      localStorage.removeItem('hanu_custom_vocab_slides_v2');
    } catch {
      // ignore storage errors
    }
    setSlides(STARTER_DECK);
    setActiveSlideIndex(0);
  };

  const handleApplyBinBinSlidePayload = (payload: BinBinSlidePayload) => {
    if (!payload || !payload.hanzi) return;
    setSlides((prev) => {
      const existingIdx = prev.findIndex((s) => s.hanzi === payload.hanzi);
      if (existingIdx !== -1) {
        const existing = prev[existingIdx];
        const updatedSlide: VocabSlide = {
          ...existing,
          pinyin: payload.pinyin || existing.pinyin,
          hanViet: payload.hanViet || existing.hanViet,
          meaning: payload.meaning || existing.meaning,
          usageNote: payload.usageNote || existing.usageNote,
          exampleHanzi: payload.exampleHanzi || existing.exampleHanzi,
          examplePinyin: payload.examplePinyin || existing.examplePinyin,
          exampleMeaning: payload.exampleMeaning || existing.exampleMeaning,
        };
        const nextList = prev.map((s, idx) => (idx === existingIdx ? updatedSlide : s));
        persistCustomSlides(nextList);
        setActiveSlideIndex(existingIdx);
        return nextList;
      }

      const created = createCustomVocabSlide(
        {
          hanzi: payload.hanzi,
          pinyin: payload.pinyin,
          hanViet: payload.hanViet,
          meaning: payload.meaning,
          partOfSpeech: payload.partOfSpeech,
          hskLevel: payload.hskLevel,
          exampleHanzi: payload.exampleHanzi,
          examplePinyin: payload.examplePinyin,
          exampleMeaning: payload.exampleMeaning,
        },
        prev.length + 1
      );
      if (!created) return prev;
      const nextList = [...prev, created];
      persistCustomSlides(nextList);
      setActiveSlideIndex(nextList.length - 1);
      return nextList;
    });
  };

  useEffect(() => {
    if (!binbinApplyPayload) return;
    handleApplyBinBinSlidePayload(binbinApplyPayload);
    appStore.clearBinBinSlidePayload();
  }, [binbinApplyPayload]);

  const isDarkTheme = !isLightThemeId(selectedTheme.id);
  const activeClassIdForUrl = userProfile.classId || 'lop-cua-toi';
  const displayName = userProfile.name.replace(/\s*\(.*?\)\s*/g, '').trim() || 'Học viên';

  const goStudent = (path: string) => {
    if (path === '/flashcard') setStudentTab('flashcard-srs');
    else if (path.startsWith('/bai-tap')) setStudentTab('quiz-leaderboard');
    else if (path === '/hoc' || path.startsWith('/hoc?')) setStudentTab('today-lesson');
    navigate(path);
    scrollToStudio();
  };

  const openSearchTarget = (target: QuickSearchTarget) => {
    if (target.kind === 'lesson-word') {
      setActiveSlideIndex(target.index);
      goStudent('/hoc');
    } else if (target.kind === 'passage') {
      goStudent(`/shadowing?bai=${encodeURIComponent(target.id)}`);
    } else if (target.kind === 'dictionary') {
      const { path, state } = lookupDestination(target.query);
      navigate(path, { state });
      scrollToStudio();
    } else if (target.path === '/giao-vien/soan-bai') {
      handleQuickSwitchRole('teacher', 'lesson-builder');
    } else if (target.path === '/giao-vien') {
      handleQuickSwitchRole('teacher', 'class-manager');
    } else if (target.path === '/') {
      navigate('/');
      scrollToStudio();
    } else {
      goStudent(target.path);
    }
  };

  const path = location.pathname;
  const activeNavId =
    path === '/'
      ? 'home'
      : path === '/hoc' || path === '/viet-chu' || path === '/luyen-viet'
      ? 'lesson'
      : path === '/flashcard'
      ? 'flashcard'
      : path.startsWith('/tu-dien')
      ? 'dictionary'
      : path === '/bai-tap/leaderboard' || path === '/bai-tap/xep-hang' || path === '/bang-xep-hang'
      ? 'leaderboard'
      : path.startsWith('/bai-tap')
      ? 'homework'
      : path === '/luyen-tap/phan-xa-thanh'
      ? 'tones'
      : path === '/luyen-tap/luyen-thi-hskk'
      ? 'hskk'
      : /^\/luyen-tap\/(chon-bai|trac-nghiem|dien-tu|ghep-cau|viet-chu-mu|cham-viet-ai)\/?$/.test(path)
      ? 'drills'
      : path.startsWith('/luyen-tap')
      ? 'practice'
      : path === '/shadowing'
      ? 'shadowing'
      : path === '/phong-hoc'
      ? 'studyroom'
      : path === '/chinh-ta'
      ? 'dictation'
      : path === '/doc'
      ? 'reading'
      : path === '/van-hoc'
      ? 'literature'
      : path === '/ho-so'
      ? 'profile'
      : path === '/cai-dat'
      ? 'settings'
      : path === '/admin'
      ? 'admin'
      : path === '/giao-vien/soan-bai'
      ? 'builder'
      : path.startsWith('/giao-vien')
      ? 'classroom'
      : '';

  const PAGE_TITLES: Record<string, string> = {
    home: 'Tổng quan',
    dictionary: 'Tra cứu & dịch',
    lesson: 'Bài học',
    flashcard: 'Flashcard',
    homework: 'Bài tập được giao',
    practice: 'Luyện thi HSK',
    drills: 'Bài luyện nhanh',
    tones: 'Thanh điệu',
    hskk: 'Luyện nói HSKK',
    shadowing: 'Shadowing',
    reading: 'Phòng đọc',
    studyroom: 'Phòng học cùng bạn bè',
    dictation: 'Chính tả nghe',
    literature: 'Ngữ pháp & Văn học',
    leaderboard: 'Bảng xếp hạng',
    profile: 'Hồ sơ',
    settings: 'Cài đặt',
    admin: 'Quản trị hệ thống',
    builder: 'Soạn bài giảng',
    classroom: 'Quản lý lớp',
  };
  const pageTitle =
    PAGE_TITLES[activeNavId] ||
    (path === '/dang-nhap'
      ? 'Đăng nhập'
      : path === '/chinh-sach-rieng-tu'
      ? 'Chính sách quyền riêng tư'
      : path === '/gioi-thieu'
      ? 'Giới thiệu Don Don HSK'
      : path === '/bang-gia'
      ? 'Gói học & Lớp học'
      : path === '/huong-dan'
      ? 'Hướng dẫn sử dụng'
      : path === '/dieu-khoan'
      ? 'Điều khoản sử dụng'
      : 'Không tìm thấy trang');

  // Badges: words due for review (Flashcard) and an assignment not yet submitted (Bài tập).
  const srsVersion = useAppStoreSelector((st) => st.srsVersion);
  const latestAssignmentForBadge = useAppStoreSelector((st) => st.latestAssignment);
  const [badgeTick, setBadgeTick] = useState(0);
  useEffect(() => {
    const bump = () => setBadgeTick((t) => t + 1);
    window.addEventListener('hanu_srs_updated', bump);
    window.addEventListener('hanu_assignment_submitted', bump);
    window.addEventListener('hanu_daily_progress_updated', bump);
    return () => {
      window.removeEventListener('hanu_srs_updated', bump);
      window.removeEventListener('hanu_assignment_submitted', bump);
      window.removeEventListener('hanu_daily_progress_updated', bump);
    };
  }, []);
  const dueReviewCount = useMemo(
    () => countDueReviewWords(slides, loadStoredSrsRecords(slides)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slides, srsVersion, badgeTick, location.pathname, userProfile.studentCode, userProfile.name]
  );
  const newHomeworkCount = useMemo(() => {
    const pkg = latestAssignmentForBadge || getStoredAssignment();
    return hasAssignmentQuestions(pkg) && !isAssignmentSubmitted(pkg.id) ? 1 : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestAssignmentForBadge, badgeTick, location.pathname]);

  const isSelfStudy = !userProfile.classId;
  const handleRenameSelf = (name: string) => {
    const saved = saveSelfStudyName(name);
    setSelectedStudentName(saved);
    setUserProfile((prev) => ({ ...prev, name: saved }));
  };

  const navHome: NavItem = {
    id: 'home',
    label: 'Trang chủ',
    icon: Home,
    onSelect: () => {
      navigate('/');
      scrollToStudio();
    },
    testId: 'nav-home',
  };
  const navLesson: NavItem = {
    id: 'lesson',
    label: 'Bài học',
    shortLabel: 'Bài học',
    icon: BookOpen,
    onSelect: () => goStudent('/hoc'),
    testId: 'student-tab-lesson',
  };
  const navFlashcard: NavItem = {
    id: 'flashcard',
    label: 'Ôn Flashcard',
    shortLabel: 'Ôn thẻ',
    icon: Layers,
    onSelect: () => goStudent('/flashcard'),
    testId: 'student-tab-flashcard',
    badge: dueReviewCount > 0 ? dueReviewCount : undefined,
  };
  const navStudyRoom: NavItem = {
    id: 'studyroom',
    label: 'Học cùng bạn',
    shortLabel: 'Học cùng',
    icon: SendHorizontal,
    onSelect: () => navigate('/phong-hoc'),
    testId: 'nav-studyroom',
  };
  const navDictionary: NavItem = {
    id: 'dictionary',
    label: 'Từ điển và dịch',
    shortLabel: 'Từ điển',
    icon: Search,
    onSelect: () => goStudent('/tu-dien'),
    testId: 'nav-dictionary',
  };
  const navShadowing: NavItem = {
    id: 'shadowing',
    label: 'Nghe và nhắc lại',
    shortLabel: 'Nghe nói',
    icon: SquarePlay,
    onSelect: () => goStudent('/shadowing'),
    testId: 'nav-shadowing',
  };
  const navPractice: NavItem = {
    id: 'practice',
    label: 'Luyện thi HSK',
    shortLabel: 'Luyện thi',
    icon: FileText,
    onSelect: () => goStudent('/luyen-tap'),
    testId: 'nav-practice',
  };
  const navHomework: NavItem = {
    id: 'homework',
    label: 'Bài tập được giao',
    shortLabel: 'Bài tập',
    icon: PenTool,
    onSelect: () => goStudent('/bai-tap'),
    testId: 'student-tab-quiz',
    badge: newHomeworkCount > 0 ? newHomeworkCount : undefined,
  };
  const navLeaderboard: NavItem = {
    id: 'leaderboard',
    label: 'Bảng xếp hạng',
    shortLabel: 'Xếp hạng',
    icon: Trophy,
    onSelect: () => goStudent('/bai-tap/leaderboard'),
    testId: 'nav-leaderboard',
  };
  const navBuilder: NavItem = {
    id: 'builder',
    label: 'Soạn bài giảng',
    shortLabel: 'Soạn bài',
    icon: Presentation,
    onSelect: () => handleQuickSwitchRole('teacher', 'lesson-builder'),
    testId: 'teacher-tab-lesson',
    locked: teacherLocked,
  };
  const navClassroom: NavItem = {
    id: 'classroom',
    label: 'Quản lý lớp',
    shortLabel: 'Lớp học',
    icon: GraduationCap,
    onSelect: () => handleQuickSwitchRole('teacher', 'class-manager'),
    testId: 'teacher-tab-classroom',
    locked: teacherLocked,
    badge: classroomStudentCount,
  };

  const navDictation: NavItem = {
    id: 'dictation',
    label: 'Nghe chép chính tả',
    shortLabel: 'Chính tả',
    icon: AudioLines,
    onSelect: () => goStudent('/chinh-ta'),
    testId: 'nav-dictation',
  };
  const navReading: NavItem = {
    id: 'reading',
    label: 'Đọc theo cấp độ',
    shortLabel: 'Đọc',
    icon: BookOpenCheck,
    onSelect: () => goStudent('/doc'),
    testId: 'nav-reading',
  };
  const navLiterature: NavItem = {
    id: 'literature',
    label: 'Ngữ pháp và văn học',
    shortLabel: 'Ngữ pháp',
    icon: BookOpen,
    onSelect: () => goStudent('/van-hoc'),
    testId: 'nav-literature',
  };
  const navProfile: NavItem = {
    id: 'profile',
    label: 'Hồ sơ và mục tiêu',
    shortLabel: 'Hồ sơ',
    icon: User,
    onSelect: () => goStudent('/ho-so'),
    testId: 'nav-profile',
  };
  // Bảng cài đặt ở thanh trên chỉ khả dụng trên màn hình lớn.
  const navSettings: NavItem = {
    id: 'settings',
    label: 'Cài đặt',
    icon: Settings,
    onSelect: () => goStudent('/cai-dat'),
    testId: 'nav-settings',
  };
  const navAdmin: NavItem = {
    id: 'admin',
    label: 'Quản trị hệ thống',
    shortLabel: 'Admin',
    icon: ShieldCheck,
    onSelect: () => {
      navigate('/admin');
      scrollToStudio();
    },
    testId: 'nav-admin',
  };

  const navDrills: NavItem = {
    id: 'drills', label: 'Bài luyện nhanh', shortLabel: 'Luyện tập', icon: Puzzle,
    onSelect: () => goStudent('/luyen-tap/chon-bai'), testId: 'nav-drills',
  };
  const navTones: NavItem = {
    id: 'tones', label: 'Thanh điệu', shortLabel: 'Luyện thanh', icon: Music2,
    onSelect: () => goStudent('/luyen-tap/phan-xa-thanh'), testId: 'nav-tones',
  };
  const navHskk: NavItem = {
    id: 'hskk', label: 'Luyện nói HSKK', shortLabel: 'HSKK', icon: Mic,
    onSelect: () => goStudent('/luyen-tap/luyen-thi-hskk'), testId: 'nav-hskk',
  };
  const isTeacherRole = userProfile.role === 'teacher';
  const navSections: NavSection[] = [
    isTeacherRole
      ? { id: 'teach', label: 'Giảng dạy', icon: Presentation, items: [navHome, navBuilder, navClassroom, navStudyRoom] }
      : { id: 'learn', label: 'Học hằng ngày', icon: BookOpen, items: [navHome, navLesson, navDictionary, navPractice] },
    ...(isTeacherRole ? [{ id: 'library', label: 'Tư liệu', icon: BookOpen, items: [navLesson, navDictionary, navDrills] }] : []),
    { id: 'skill-exam', label: 'Ôn tập và thi', icon: GraduationCap, items: [
      navFlashcard, isTeacherRole ? { ...navPractice, id: 'teacher-exams', label: 'Kho đề thi HSK', testId: 'nav-teacher-exams' } : navDrills,
    ] },
    { id: 'skill-listen-speak', label: 'Nghe và nói', icon: Headphones, items: [navShadowing, navTones, navDictation, navHskk] },
    { id: 'skill-read', label: 'Đọc và ngữ pháp', icon: LibraryBig, items: [navReading, navLiterature] },
    { id: 'classroom-group', label: 'Lớp học', icon: Users, items: [
      ...(isTeacherRole ? [] : [navStudyRoom]), navHomework, navLeaderboard,
    ] },
    { id: 'account', label: 'Cá nhân', icon: User, items: [navProfile, navSettings, ...(isTeacherRole ? [navAdmin] : [])] },
  ];
  const navigation = useNavigation(navSections, userProfile.role, firebaseUid);
  const sidebarActiveId = isTeacherRole && activeNavId === 'practice' ? 'teacher-exams' : activeNavId;

  const syncLabel = syncStatus === 'syncing'
    ? 'Đang đồng bộ…'
    : syncStatus === 'offline'
    ? 'Ngoại tuyến — sẽ đồng bộ khi có mạng'
    : 'Đã đồng bộ';
  const SyncIcon = syncStatus === 'syncing'
    ? RefreshCw
    : syncStatus === 'offline'
    ? CloudOff
    : Cloud;

  const roleLabel = userProfile.role === 'teacher' ? 'Giáo viên' : 'Học viên';

  const teacherFeatures = [
    { icon: Presentation, title: 'Soạn bài giảng', text: 'Dựng slide từ vựng, ví dụ, hình minh hoạ và trình chiếu trên lớp.' },
    { icon: GraduationCap, title: 'Quản lý lớp', text: 'Thêm học viên, theo dõi tiến độ và bảng điểm từng em.' },
    { icon: PenTool, title: 'Giao & chấm bài', text: 'Giao bài tập theo bài học, chấm bài viết và nhận xét.' },
    { icon: FileText, title: 'Kho đề thi HSK', text: 'Tải đề HSK 1–6 lên kho chung để cả lớp luyện thi.' },
  ];
  const teacherGate = (
    <section
      data-testid="teacher-signin-gate"
      aria-labelledby="teacher-gate-title"
      className="mx-auto max-w-4xl rounded-3xl border border-border bg-surface p-6 sm:p-8"
    >
      <div className="flex items-start gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary" aria-hidden="true">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p lang="zh-CN" className="text-xs font-semibold tracking-[0.2em] text-ink-subtle">教师专区</p>
          <h2 id="teacher-gate-title" className="mt-1 font-serif text-3xl font-semibold text-ink">Khu giảng viên</h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Đăng nhập bằng tài khoản Google đã được cấp quyền giáo viên để mở các công cụ dưới đây.
          </p>
        </div>
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {teacherFeatures.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3 rounded-2xl bg-surface-2 p-4">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-muted">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => openAuth('teacher')}>Đăng nhập giáo viên</Button>
        <Button variant="secondary" onClick={() => goStudent('/hoc')}>Về trang học</Button>
      </div>
    </section>
  );

  if (publicPages.has(path)) {
    const startAction = () => {
      navigate('/');
      scrollToStudio();
    };
    const signedInFlag = Boolean(userProfile.uid) && !userProfile.isDemo;
    const loginAction = () => {
      navigate(signedInFlag ? '/' : '/dang-nhap');
      scrollToStudio();
    };

    return (
      <div id="top" className="min-h-dvh w-full text-ink" data-theme-dark={isDarkTheme ? 'true' : undefined}>
        <LazyErrorBoundary fallbackLabel="Không thể tải trang giới thiệu Don Don HSK.">
          <Suspense fallback={<PageSkeleton label="Đang tải nội dung…" />}>
            {path === '/gioi-thieu' && (
              <PublicLandingPage
                slides={slides} onAddSlides={handleAddSlides}
                teacherReady={!teacherLocked}
                onStartLearning={startAction}
                onOpenLogin={loginAction}
                isSignedIn={signedInFlag}
              />
            )}
            {path === '/bang-gia' && (
              <PricingPage
                onStartLearning={startAction}
                onOpenLogin={loginAction}
                isSignedIn={signedInFlag}
              />
            )}
            {path === '/huong-dan' && (
              <UserGuidePage
                onStartLearning={startAction}
                onOpenLogin={loginAction}
                isSignedIn={signedInFlag}
              />
            )}
            {path === '/dieu-khoan' && (
              <TermsOfServicePage
                onStartLearning={startAction}
                onOpenLogin={loginAction}
                isSignedIn={signedInFlag}
              />
            )}
          </Suspense>
        </LazyErrorBoundary>
      </div>
    );
  }

  return (
    <div
      id="top"
      className={`min-h-dvh w-full text-ink transition-[padding] duration-300 motion-reduce:transition-none ${
        sidebarPinned ? 'lg:pl-[15rem]' : 'lg:pl-0'
      }`}
      data-theme-dark={isDarkTheme ? 'true' : undefined}
    >
      <a
        href="#studio"
        onClick={(e) => {
          e.preventDefault();
          studioSectionRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-primary focus:text-on-primary focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Bỏ qua tới nội dung chính
      </a>
      <AppSidebar
        navigation={navigation}
        activeId={sidebarActiveId}
        onHome={navHome.onSelect}
        pinned={sidebarPinned}
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        onTogglePinned={() => {
          setSidebarPinned((v) => {
            const next = !v;
            try {
              localStorage.setItem(STORAGE_KEY_SIDEBAR_PINNED, next ? '1' : '0');
            } catch {
              // Không lưu được thì chỉ áp dụng cho lần mở này.
            }
            return next;
          });
          setSidebarOpen(false);
        }}
        footer={
          <button
            type="button"
            data-testid="header-auth-btn"
            onClick={() => openAuth('self')}
            className="w-full flex items-center gap-2.5 rounded-xl px-2 py-2 min-h-11 hover:bg-surface-2 transition-colors text-left cursor-pointer"
            title={`${displayName} — ${roleLabel}${userProfile.classCode ? ` · Lớp ${userProfile.classCode}` : ''}`}
          >
            {userProfile.uid && !userProfile.isDemo
              ? <Avatar name={userProfile.name} size={36} />
              : <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-primary-text"><User size={19} aria-hidden="true"/></span>}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13.5px] font-semibold text-ink">{displayName}</span>
              <span className="block truncate text-[11px] text-ink-subtle mt-0.5">
                {userProfile.classCode
                  ? `${roleLabel} · Lớp ${userProfile.classCode}`
                  : displayName === roleLabel && !userProfile.email
                  ? 'Đăng nhập · Đồng bộ'
                  : roleLabel}
              </span>
            </span>
            <LogIn className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
          </button>
        }
      />

      <div className="min-w-0 flex flex-col min-h-dvh overflow-x-clip study-frame">
        <header className="study-mobile-header lg:hidden">
          <Link to="/" aria-label="Don Don HSK" className="mobile-brand inline-flex min-h-11 items-center gap-1.5 font-dondon text-base min-[360px]:text-lg min-[400px]:text-xl font-bold whitespace-nowrap">
            <SheepLogo className="h-8 w-8 rounded-xl" /><span>Don Don HSK</span>
          </Link>
          <button
            type="button"
            data-testid="mobile-open-binbin-btn"
            onClick={() => appStore.openBinBinAssistant()}
            className="mobile-ask-ai inline-flex min-h-11 items-center text-xs font-bold text-primary-text"
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-2">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" /> Hỏi AI
            </span>
          </button>
          {path === '/dang-nhap' ? (
            <Link to={standaloneEntry === 'self' ? '/huong-dan' : '/huong-dan?cho=' + location.hash.slice(1)}
              className="mobile-account inline-flex min-h-11 items-center text-sm font-semibold">Hướng dẫn</Link>
          ) : (
            <button type="button" onClick={() => openAuth('self')} className="mobile-account inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
              {userProfile.uid && !userProfile.isDemo && <span className="hidden min-[400px]:inline-flex"><Avatar name={userProfile.name} size={28} /></span>}
              {userProfile.uid && !userProfile.isDemo ? 'Tài khoản' : 'Đăng nhập'}
            </button>
          )}
        </header>
        {/* Các tab cố định ở cạnh dưới trên điện thoại. */}
        <AppTabBar key={JSON.stringify([location.key, firebaseUid, userProfile.role])} navigation={navigation} activeId={sidebarActiveId} />
        {/* Top bar */}
        <header
          data-testid="floating-glass-dock"
          className="study-toolbar hidden lg:block sticky top-0 z-(--ds-z-sticky) h-16"
        >
          <div className="h-full max-w-[1320px] mx-auto px-4 sm:px-6 flex items-center gap-2.5 sm:gap-3">
            {!sidebarPinned && (
              <button
                type="button"
                data-testid="header-open-sidebar-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Mở thanh điều hướng"
                title="Mở thanh điều hướng (hoặc rê chuột sát mép trái)"
                className="hidden lg:inline-grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            {location.pathname === '/' && (
              <span className="min-w-0 shrink-0 text-base font-bold text-ink truncate">Góc học tập</span>
            )}
            {location.pathname !== '/' && (
              <span className="min-w-0 shrink-0 text-base lg:text-lg font-bold text-ink truncate max-w-[30%]">
                {pageTitle}
              </span>
            )}

            {desktop && !location.pathname.startsWith('/tu-dien') && (
              <LazyErrorBoundary compact>
                <Suspense
                  fallback={
                    <div
                      aria-hidden="true"
                      className="relative flex min-w-0 flex-1 max-w-[34rem] h-10 items-center rounded-xl border border-border/90 bg-surface-2/55 pl-10 pr-12 text-[13.5px] text-ink-subtle"
                    >
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                      <span className="truncate">Tìm từ, câu, tính năng…</span>
                      <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-border-strong/70 bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-subtle">
                        /
                      </kbd>
                    </div>
                  }
                >
                  <HeaderQuickSearch slides={slides} includeTeacher={isTeacherRole} onSelect={openSearchTarget} />
                </Suspense>
              </LazyErrorBoundary>
            )}

            {/* Bảng màu và nút cài app đã chuyển vào bảng Cài đặt ở góc phải —
                thanh trên chỉ còn ô tìm kiếm và hai hành động chính. */}
            <div className="ml-auto" />

            <div className="hidden lg:contents">
              <PomodoroTimer host={focusHost} />
            </div>

            <button
              type="button"
              onClick={() => appStore.openBinBinAssistant()}
              data-testid="navbar-open-binbin-btn"
              className="hidden lg:inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-primary-soft hover:brightness-95 text-sm font-semibold text-primary-text transition cursor-pointer shrink-0"
              title="Hỏi trợ giảng AI"
            >
              <Sparkles size={17} aria-hidden="true" />
              Hỏi AI
            </button>

            {/* Account menu */}
            <div className="relative shrink-0" ref={settingsMenuRef}>
              <button
                type="button"
                data-testid="navbar-settings-menu-btn"
                aria-expanded={settingsMenuOpen}
                aria-haspopup="menu"
                aria-label="Cài đặt, giao diện và tài khoản"
                title="Cài đặt"
                onClick={() => setSettingsMenuOpen((v) => !v)}
                className="relative hidden lg:inline-flex items-center justify-center h-10 w-10 rounded-xl border border-transparent hover:border-border cursor-pointer text-ink-muted hover:text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-colors"
              >
                <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              {settingsMenuOpen && (
                <SettingsMenuPanel
                  displayName={displayName}
                  subtitle={
                    userProfile.email ||
                    (userProfile.studentCode ? `Mã học viên ${userProfile.studentCode}` : roleLabel)
                  }
                  avatarName={userProfile.name}
                  isSignedIn={Boolean(userProfile.email)}
                  syncLabel={syncLabel}
                  syncIcon={SyncIcon}
                  isSyncing={syncStatus === 'syncing'}
                  themes={UI_MODE_THEMES}
                  selectedThemeId={selectedTheme.id}
                  onSelectTheme={setSelectedTheme}
                  role={userProfile.role}
                  teacherLocked={teacherLocked}
                  onSwitchRole={(role) => {
                    setSettingsMenuOpen(false);
                    handleQuickSwitchRole(role);
                  }}
                  onOpenAccount={() => {
                    setSettingsMenuOpen(false);
                    openAuth('self');
                  }}
                  privacyLink={
                    <Link
                      to="/chinh-sach-rieng-tu"
                      onClick={() => setSettingsMenuOpen(false)}
                      className="hover:text-ink hover:underline"
                    >
                      Quyền riêng tư
                    </Link>
                  }
                />
              )}
            </div>
          </div>
        </header>

        <main
          ref={studioSectionRef}
          id="studio"
          tabIndex={-1}
          className={`relative flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-8 lg:pb-16 focus:outline-none ${
            isBinBinDockedOpen ? 'lg:pr-[384px]' : ''
          }`}
        >
        <FocusSlot.Provider value={setFocusHost}>
        <div ref={pageEnterRef}>
        <StreakReminderScheduler key={firebaseUid || 'local'} slides={slides} />
        <StudyTimeTracker />
        <ReturnToLessonBanner
          currentPathWithSearch={`${location.pathname}${location.search}`}
          onReturn={(targetPath, ctx) => {
            if (ctx.route === '/hoc' && ctx.itemId) {
              const matchedIdx = slides.findIndex((s) => s.id === ctx.itemId);
              if (matchedIdx >= 0) {
                setActiveSlideIndex(matchedIdx);
              }
            }
            navigate(targetPath);
            if (!new URLSearchParams(targetPath.split('?')[1]).has('tranh') && ctx.route !== '/doc') scrollToStudio();
          }}
        />
        <SelectionLookup />
        <Routes>
          <Route
            path="/"
            element={
              <LazyErrorBoundary fallbackLabel="Không thể tải trang chủ.">
                <Suspense fallback={<HomeSkeleton />}>
                  {isRestoringSession ? <HomeSkeleton /> : (
                    <HomeDashboard
                      key={firebaseUid || 'local'}
                      onAddSlides={handleAddSlides}
                      userProfile={userProfile}
                      slides={slides}
                      activeSlideIndex={activeSlideIndex}
                      dueReviewCount={dueReviewCount}
                      classroomStudentCount={classroomStudentCount}
                      onContinueLesson={() => goStudent('/hoc')}
                      onPracticeWriting={openWritingModal}
                      onOpenFlashcard={() => goStudent('/flashcard')}
                      onOpenHomework={() => goStudent('/bai-tap')}
                      onOpenLeaderboard={() => goStudent('/bai-tap/leaderboard')}
                      onOpenShadowing={() => goStudent('/shadowing')}
                      onOpenDictionary={() => goStudent('/tu-dien')}
                      onPickSlide={(index, guided) => {
                        setActiveSlideIndex(index);
                        goStudent(guided ? '/hoc?luyen=5' : '/hoc');
                      }}
                      isSelfStudy={isSelfStudy}
                      isSignedIn={Boolean(userProfile.uid) && !userProfile.isDemo}
                      onRenameSelf={handleRenameSelf}
                      onJoinClass={() => openAuth('class')}
                    />
                  )}
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /hoc: Student Stroke Writing & Lesson */}
          <Route
            path="/hoc"
            element={
              <LazyErrorBoundary fallbackLabel="Không thể tải trang Bài học & Luyện viết.">
                <Suspense fallback={<PageSkeleton label="Đang tải bài học…" />}>
                  <SlideDeckStudio
                    sectionTabs={
                      <LessonSectionTabs
                        active="hoc"
                        onNavigate={(nextPath) => {
                          if (nextPath === '/viet-chu' || nextPath === '/luyen-viet' || nextPath === '/tu-dien') {
                            const currentSlide = slides[activeSlideIndex];
                            saveLearningReturnContext({
                              route: '/hoc',
                              path: currentSlide ? `/hoc?slide=${encodeURIComponent(currentSlide.id)}` : '/hoc',
                              itemId: currentSlide?.id,
                              label: 'Bài học đang mở',
                              subtitle: currentSlide ? `Từ “${currentSlide.hanzi}”` : undefined,
                            });
                          }
                          goStudent(nextPath);
                        }}
                      />
                    }
                    slides={slides}
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlideIndex={setActiveSlideIndex}
                    onOpenWritingModal={openWritingModal}
                    onToggleLearned={handleToggleLearnedSlide}
                    onAddSlides={handleAddSlides}
                    onUpdateSlide={handleUpdateSlide}
                    onReplaceAllSlides={handleReplaceAllSlides}
                    onResetDefaultSlides={handleResetDefaultSlides}
                    roleMode="student"
                    studentStudyMode="writing"
                    onChangeStudentStudyMode={(mode) => {
                      if (mode === 'flashcard') {
                        setStudentTab('flashcard-srs');
                        navigate('/flashcard');
                      } else {
                        setStudentTab('today-lesson');
                        navigate('/hoc');
                      }
                    }}
                    onSwitchToStudentHomework={() => {
                      setStudentTab('quiz-leaderboard');
                      navigate('/bai-tap');
                    }}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /viet-chu: Dedicated Chinese Writing Studio */}
          {['/viet-chu', '/luyen-viet'].map((writingPath) => (
            <Route
              key={writingPath}
              path={writingPath}
              element={
                <LazyErrorBoundary fallbackLabel="Không thể tải trang Luyện viết chữ Hán.">
                  <Suspense fallback={<PageSkeleton label="Đang tải phòng luyện viết…" />}>
                    <WritingStudioPage
                      sectionTabs={<LessonSectionTabs active="viet-chu" onNavigate={goStudent} />}
                      slides={slides}
                      activeSlideIndex={activeSlideIndex}
                      onSelectSlideIndex={setActiveSlideIndex}
                      onToggleLearned={handleToggleLearnedSlide}
                      onOpenFlashcard={() => goStudent('/flashcard')}
                    />
                  </Suspense>
                </LazyErrorBoundary>
              }
            />
          ))}

          {/* /flashcard: Student Flashcard & SRS */}
          <Route
            path="/flashcard"
            element={
              <LazyErrorBoundary fallbackLabel="Không thể tải trang Ôn tập Flashcard SRS.">
                <Suspense fallback={<PageSkeleton label="Đang tải Flashcard…" />}>
                  <SlideDeckStudio
                    slides={slides}
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlideIndex={setActiveSlideIndex}
                    onOpenWritingModal={openWritingModal}
                    onToggleLearned={handleToggleLearnedSlide}
                    onAddSlides={handleAddSlides}
                    onUpdateSlide={handleUpdateSlide}
                    onReplaceAllSlides={handleReplaceAllSlides}
                    onResetDefaultSlides={handleResetDefaultSlides}
                    roleMode="student"
                    studentStudyMode="flashcard"
                    onChangeStudentStudyMode={(mode) => {
                      if (mode === 'flashcard') {
                        setStudentTab('flashcard-srs');
                        navigate('/flashcard');
                      } else {
                        setStudentTab('today-lesson');
                        navigate('/hoc');
                      }
                    }}
                    onSwitchToStudentHomework={() => {
                      setStudentTab('quiz-leaderboard');
                      navigate('/bai-tap');
                    }}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /bai-tap & /bai-tap/:id: Student Assignment Arena */}
          <Route
            path="/bai-tap"
            element={
              <AssignmentRouteWrapper
                slides={slides}
                studentName={userProfile.name}
                onSelectStudentName={(nextName) => {
                  setSelectedStudentName(nextName);
                  setUserProfile((prev) => ({ ...prev, name: nextName }));
                }}
                onSwitchToTeacherView={() => {
                  handleQuickSwitchRole('teacher', 'class-manager');
                }}
              />
            }
          />
          <Route
            path="/bai-tap/:id"
            element={
              <AssignmentRouteWrapper
                slides={slides}
                studentName={userProfile.name}
                onSelectStudentName={(nextName) => {
                  setSelectedStudentName(nextName);
                  setUserProfile((prev) => ({ ...prev, name: nextName }));
                }}
                onSwitchToTeacherView={() => {
                  handleQuickSwitchRole('teacher', 'class-manager');
                }}
              />
            }
          />
          <Route
            path="/bang-xep-hang"
            element={<Navigate to="/bai-tap/leaderboard" replace />}
          />

          {/* /tu-dien: Dictionary lookup → study flow */}
          <Route
            path="/tu-dien"
            element={
              <LazyErrorBoundary fallbackLabel="Không thể tải trang tra cứu.">
                <Suspense fallback={<PageSkeleton label="Đang tải kho từ…" />}>
                  <DictionaryStudio
                    key={location.key}
                    initialTranslation={new URLSearchParams(location.search).get('dich')}
                    initialQuery={typeof location.state?.lookup === 'string' ? location.state.lookup : new URLSearchParams(location.search).get('q') || ''}
                    slides={slides}
                    onAddSlides={handleAddSlides}
                    onOpenWritingModal={openWritingModal}
                    onGoFlashcards={(word, reading) => {
                      // A dictionary detour should not replace the original reading or picture.
                      if (!word || !getLearningReturnContext()) {
                        saveLearningReturnContext({
                          path: `${location.pathname}${location.search}`,
                          label: 'Từ điển HSK',
                          subtitle: new URLSearchParams(location.search).get('q') || undefined,
                        });
                      }
                      setStudentTab('flashcard-srs');
                      navigate(flashcardPath(word, reading));
                    }}
                    onGoShadowing={(hanzi) => {
                      saveLearningReturnContext({
                        path: `${location.pathname}${location.search}`,
                        label: 'Từ điển HSK',
                        subtitle: hanzi ? `Đang tra “${hanzi}”` : undefined,
                      });
                      goStudent('/shadowing');
                    }}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /shadowing: listen-and-repeat practice by HSK level */}
          <Route
            path="/shadowing"
            element={(() => {
              const params = new URLSearchParams(location.search);
              const rawCau = params.get('cau');
              const rawTime = params.get('t');
              const parsedCau = rawCau !== null && /^\d+$/.test(rawCau) ? Number(rawCau) : undefined;
              const parsedTime = rawTime !== null && /^\d+$/.test(rawTime) ? Number(rawTime) : undefined;
              const saveShadowReturn = (
                word: string,
                ctx?: { mode?: string; itemId?: string; sentenceIndex?: number; timestamp?: number }
              ) => {
                const nextParams = new URLSearchParams(location.search);
                if (ctx?.mode) nextParams.set('che-do', ctx.mode);
                if (ctx?.itemId) {
                  if (ctx.mode === 'video') nextParams.set('video', ctx.itemId);
                  else nextParams.set('bai', ctx.itemId);
                }
                if (typeof ctx?.sentenceIndex === 'number' && ctx.sentenceIndex >= 0) {
                  nextParams.set('cau', String(ctx.sentenceIndex));
                }
                if (typeof ctx?.timestamp === 'number' && ctx.timestamp > 0) {
                  nextParams.set('t', String(Math.floor(ctx.timestamp)));
                }
                const query = nextParams.toString();
                saveLearningReturnContext({
                  route: '/shadowing',
                  path: query ? `/shadowing?${query}` : '/shadowing',
                  itemId: ctx?.itemId,
                  sentenceIndex: ctx?.sentenceIndex,
                  timestamp: ctx?.timestamp,
                  label: ctx?.mode === 'video' ? 'Video đang học' : 'Bài luyện Shadowing',
                  subtitle:
                    typeof ctx?.sentenceIndex === 'number'
                      ? `Câu ${ctx.sentenceIndex + 1}${word ? ` · “${word}”` : ''}`
                      : word
                      ? `Từ “${word}”`
                      : undefined,
                });
              };
              return (
                <LazyErrorBoundary fallbackLabel="Không thể tải trang Shadowing.">
                  <Suspense fallback={<PageSkeleton label="Đang tải Shadowing…" />}>
                    <ShadowingStudio
                      // Mở từ ô tìm kiếm hoặc nút Quay lại bài học (?bai=, ?che-do=, ?cau=, ?video=, ?t=)
                      key={location.search}
                      slides={slides}
                      onAddSlides={handleAddSlides}
                      initialMode={params.get('che-do') || undefined}
                      initialPassageId={params.get('bai') || undefined}
                      initialSentenceIndex={parsedCau}
                      initialVideoId={params.get('video') || undefined}
                      initialVideoTimestamp={parsedTime}
                      onLookupWord={(word, ctx) => {
                        saveShadowReturn(word, ctx);
                        goStudent(`/tu-dien?q=${encodeURIComponent(word)}`);
                      }}
                      onPracticeWriting={(hanzi, ctx) => {
                        saveShadowReturn(hanzi, ctx);
                        const matchedIdx = slides.findIndex((s) => s.hanzi === hanzi);
                        if (matchedIdx >= 0) {
                          setActiveSlideIndex(matchedIdx);
                          goStudent('/viet-chu');
                        } else {
                          goStudent(`/tu-dien?q=${encodeURIComponent(hanzi)}`);
                        }
                      }}
                    />
                  </Suspense>
                </LazyErrorBoundary>
              );
            })()}
          />

          {/* /luyen-tap: kệ sách HSK 1–6; /luyen-tap/sach/:level: đề thi hỗn hợp và luyện kỹ năng của một cấp */}
          {(
            [
              ['/luyen-tap', 'shelf'],
              ['/luyen-tap/sach/:level', 'book'],
              ['/luyen-tap/sach/:level/:skill', 'skill'],
              ['/luyen-tap/de-thi/:examId', 'exam'],
              ['/luyen-tap/de-ca-nhan', 'personal'],
              ['/luyen-tap/de-ca-nhan/:personalId', 'personal'],
              ['/luyen-tap/de-ca-nhan/bo/:collectionId', 'personal'],
              ['/luyen-tap/de-chung/:examId', 'shared'],
              ['/luyen-tap/tai-de-hsk', 'shared-upload'],
              ['/luyen-tap/ky-nang', 'shelf'],
              ['/luyen-tap/ky-nang/:skill', 'shelf'],
            ] as const
          ).map(([routePath, hubView]) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <LazyErrorBoundary fallbackLabel="Không thể tải trang Luyện tập.">
                  <Suspense fallback={<PageSkeleton label="Đang tải Luyện tập…" />}>
                    <HskPracticeHub view={hubView} />
                  </Suspense>
                </LazyErrorBoundary>
              }
            />
          ))}

          {/* /luyen-tap/:tab: các công cụ luyện tập khác (ghép câu, trắc nghiệm…) */}
          {['/luyen-tap/:tab'].map((routePath) => (
            <Route
              key={routePath}
              path={routePath}
              element={
                <LazyErrorBoundary fallbackLabel="Không thể tải trang Luyện tập.">
                  <Suspense fallback={<PageSkeleton label="Đang tải Luyện tập…" />}>
                    <PracticeStudio slides={slides} studentName={userProfile.name} />
                  </Suspense>
                </LazyErrorBoundary>
              }
            />
          ))}

          {/* /giao-vien: Redirects to /giao-vien/lop/:classId */}
          <Route
            path="/giao-vien"
            element={<Navigate to={`/giao-vien/lop/${activeClassIdForUrl}`} replace />}
          />

          {/* /giao-vien/soan-bai: Teacher Lesson & Slide Deck Builder */}
          <Route
            path="/giao-vien/soan-bai"
            element={
              teacherLocked ? (
                teacherGate
              ) : (
              <LazyErrorBoundary fallbackLabel="Không thể tải Studio Soạn bài giảng.">
                <Suspense fallback={<PageSkeleton label="Đang tải Studio soạn bài giảng…" />}>
                  <SlideDeckStudio
                    slides={slides}
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlideIndex={setActiveSlideIndex}
                    onOpenWritingModal={openWritingModal}
                    onToggleLearned={handleToggleLearnedSlide}
                    onAddSlides={handleAddSlides}
                    onUpdateSlide={handleUpdateSlide}
                    onReplaceAllSlides={handleReplaceAllSlides}
                    onResetDefaultSlides={handleResetDefaultSlides}
                    roleMode="teacher"
                    onSwitchToStudentHomework={() => {
                      setUserProfile((prev) => ({ ...prev, role: 'student' }));
                      setStudentTab('quiz-leaderboard');
                      navigate('/bai-tap');
                    }}
                  />
                </Suspense>
              </LazyErrorBoundary>
              )
            }
          />

          {/* /giao-vien/lop/:classId: Teacher Classroom Manager */}
          <Route
            path="/giao-vien/lop/:classId"
            element={
              teacherLocked ? (
                teacherGate
              ) : (
              <LazyErrorBoundary fallbackLabel="Không thể tải Bảng điều khiển Quản lý Lớp học.">
                <Suspense
                  fallback={<PageSkeleton label="Đang tải trang quản lý lớp…" />}
                >
                  <ClassroomManager
                    slides={slides}
                    onStudentCountChange={setClassroomStudentCount}
                    onSwitchToStudentView={() => {
                      setUserProfile((prev) => ({ ...prev, role: 'student' }));
                      setStudentTab('quiz-leaderboard');
                      navigate('/bai-tap');
                    }}
                  />
                </Suspense>
              </LazyErrorBoundary>
              )
            }
          />

          {/* /dang-nhap: Standalone Authentication Route */}
          <Route
            path="/dang-nhap"
            element={
              <Suspense fallback={<PageSkeleton label="Đang mở trang đăng nhập…" />}>
                <AuthModal
                  isOpen={true}
                  standalonePage
                  entryMode={standaloneEntry}
                  onSelectEntry={openAuth}
                  teacherUnlocked={!teacherLocked}
                  currentUser={userProfile}
                  onSelectRoleAndLogin={(nextProfile) => {
                    if (nextProfile.role === 'student' && nextProfile.name) {
                      setSelectedStudentName(nextProfile.name);
                    }
                    setUserProfile(nextProfile);
                    if (nextProfile.role === 'teacher') {
                      setTeacherTab('class-manager');
                      navigate(`/giao-vien/lop/${nextProfile.classId || 'lop-cua-toi'}`);
                    } else {
                      setStudentTab('today-lesson');
                      navigate('/hoc');
                    }
                  }}
                  onSignOut={() => setUserProfile({ role: 'student', name: loadSelfStudyName() })}
                  onClose={() => navigate('/')}
                />
              </Suspense>
            }
          />

          {/* /chinh-sach-rieng-tu: Privacy policy (linked from the login dialog) */}
          <Route
            path="/chinh-sach-rieng-tu"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được trang Chính sách quyền riêng tư.">
                <Suspense fallback={<PageSkeleton />}>
                  <PrivacyPolicyPage key={JSON.stringify([firebaseUid, userProfile.classId, userProfile.studentCode])} userProfile={userProfile} />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /van-hoc: Structured Grammar & Public-Domain Chinese Literature Library */}
          <Route
            path="/phong-hoc"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được Phòng học.">
                <Suspense fallback={<PageSkeleton label="Đang tải phòng học…" />}>
                  <StudyRoom onOpenLogin={() => openAuth('self')} />
                </Suspense>
              </LazyErrorBoundary>
            }
          />
          <Route
            path="/chinh-ta"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được trang Chính tả.">
                <Suspense fallback={<PageSkeleton label="Đang tải chính tả…" />}>
                  <DictationStudio />
                </Suspense>
              </LazyErrorBoundary>
            }
          />
          <Route
            path="/doc"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được trang Đọc.">
                <Suspense fallback={<PageSkeleton label="Đang tải bài đọc…" />}>
                  <ReadingStudio slides={slides} onAddSlides={handleAddSlides} />
                </Suspense>
              </LazyErrorBoundary>
            }
          />
          <Route
            path="/van-hoc"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được thư viện Ngữ pháp & Văn học.">
                <Suspense fallback={<PageSkeleton label="Đang tải thư viện…" />}>
                  <LiteratureAndGrammarBrowser
                    onLookupWord={(hanzi) => goStudent(`/tu-dien?q=${encodeURIComponent(hanzi)}`)}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /ho-so & /cai-dat: Profile & Settings */}
          <Route
            path="/ho-so"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được trang Hồ sơ.">
                <Suspense fallback={<PageSkeleton label="Đang tải hồ sơ…" />}>
                  <ProfileSettingsPage key={JSON.stringify([firebaseUid, userProfile.classId, userProfile.studentCode])}
                    mode="profile"
                    userProfile={userProfile}
                    themes={UI_MODE_THEMES}
                    selectedThemeId={selectedTheme.id}
                    onSelectTheme={setSelectedTheme}
                    onRenameSelf={handleRenameSelf}
                    onOpenAuth={() => openAuth('self')}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />
          <Route
            path="/cai-dat"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được trang Cài đặt.">
                <Suspense fallback={<PageSkeleton label="Đang tải cài đặt…" />}>
                  <ProfileSettingsPage key={JSON.stringify([firebaseUid, userProfile.classId, userProfile.studentCode])}
                    mode="settings"
                    onSwitchRole={() => handleQuickSwitchRole(isTeacherRole ? 'student' : 'teacher')}
                    userProfile={userProfile}
                    themes={UI_MODE_THEMES}
                    selectedThemeId={selectedTheme.id}
                    onSelectTheme={setSelectedTheme}
                    onRenameSelf={handleRenameSelf}
                    onOpenAuth={() => openAuth('self')}
                  />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* /admin: Super Admin Console (server-enforced RBAC) */}
          <Route
            path="/admin"
            element={
              <LazyErrorBoundary fallbackLabel="Không tải được Bảng điều khiển Quản trị.">
                <Suspense fallback={<PageSkeleton label="Đang xác thực quyền quản trị…" />}>
                  <h1 className="sr-only">Quản trị hệ thống</h1>
                  <SuperAdminConsole onOpenLogin={() => openAuth('self')} />
                </Suspense>
              </LazyErrorBoundary>
            }
          />

          {/* 404 Not Found Route */}
          <Route
            path="*"
            element={
              <div
                data-testid="not-found-404-page"
                className="max-w-md mx-auto my-16 text-center"
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-accent-soft text-accent grid place-items-center">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h1 className="mt-5 text-xl font-semibold text-ink">Không tìm thấy trang này</h1>
                <p className="mt-2 text-sm text-ink-muted">
                  Đường dẫn <code className="px-1.5 py-0.5 rounded bg-surface-2 text-ink">{location.pathname}</code> không tồn tại hoặc đã được đổi.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <Link
                    to="/"
                    data-testid="back-to-study-home-link"
                    className="inline-flex items-center h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors"
                  >
                    Về trang tổng quan
                  </Link>
                  <Link
                    to="/hoc"
                    className="inline-flex items-center h-10 px-4 rounded-xl border border-border-strong bg-surface hover:bg-surface-2 text-ink text-sm font-medium transition-colors"
                  >
                    Mở bài học
                  </Link>
                </div>
              </div>
            }
          />
        </Routes>
        </div>
        </FocusSlot.Provider>
        </main>
      </div>


      {/* Trợ giảng 墩墩 — Mở từ nút trên thanh header cạnh Pomodoro hoặc phím tắt Ctrl+K (ẩn nút nổi FAB góc dưới để không che nút trên mobile) */}
      <LazyErrorBoundary compact>
        <AssistantLauncher
          key={firebaseUid || 'local'}
          variant="floating"
          hideFloatingTrigger
          activeSlide={slides[activeSlideIndex] || slides[0]}
          onApplyToSlide={handleApplyBinBinSlidePayload}
        />
      </LazyErrorBoundary>

      {/* Login & Role Selection Portal Modal (loaded on first open) */}
      {authEntry && path !== '/dang-nhap' && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen
            entryMode={authEntry}
            onSelectEntry={openAuth}
            teacherUnlocked={!teacherLocked}
            currentUser={userProfile}
            onSignOut={() => setUserProfile({ role: 'student', name: loadSelfStudyName() })}
            onSelectRoleAndLogin={(nextProfile) => {
              if (nextProfile.role === 'student' && nextProfile.name) {
                setSelectedStudentName(nextProfile.name);
              }
              setUserProfile(nextProfile);
              setAuthEntry(null);
              if (nextProfile.role === 'teacher') {
                setTeacherTab('class-manager');
                navigate(`/giao-vien/lop/${nextProfile.classId || 'lop-cua-toi'}`);
              } else {
                setStudentTab('today-lesson');
                navigate('/hoc');
              }
              scrollToStudio();
            }}
            onClose={() => setAuthEntry(null)}
          />
        </Suspense>
      )}

      {/* Optional Full-Screen Hanzi Stroke Order Modal */}
      {writingModal && (
        <LazyErrorBoundary fallbackLabel="Không thể tải bảng Luyện viết chữ Hán.">
          <Suspense fallback={null}>
            <StrokeWritingModal
              slide={writingModal.slide}
              initialIndex={writingModal.initialIndex}
              onClose={() => setWritingModal(null)}
              onToggleLearned={handleToggleLearnedSlide}
            />
          </Suspense>
        </LazyErrorBoundary>
      )}

    </div>
  );
}
