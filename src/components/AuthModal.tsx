import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  X,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  LogIn,
  LogOut,
  Loader2,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  auth,
  signInTeacherWithGoogle,
  joinClassAsStudent,
  linkAnonymousStudentWithGoogle,
  formatFirebaseAuthClientError,
  signUpWithEmail,
  signInWithEmail,
  signInLearnerWithGoogle,
  sendPasswordReset,
  signOutFirebaseUser,
  type ClassroomMetadata,
} from '../firebase';
import {
  saveActiveClassroomSession,
  setTeacherSessionUnlocked,
  setActiveStudentStorageId,
  saveSelfStudyName,
} from '../utils/storageService';
import type { User } from 'firebase/auth';
import { Dialog } from './ui/Dialog';

export type UserRole = 'student' | 'teacher';

export interface UserProfile {
  role: UserRole;
  name: string;
  uid?: string;
  email?: string;
  classId?: string;
  classCode?: string;
  studentCode?: string;
  isDemo?: boolean;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: UserProfile;
  onSelectRoleAndLogin?: (profile: UserProfile) => void;
  currentRole?: 'student' | 'teacher';
  studentName?: string;
  onSelectStudent?: (name: string, studentCode?: string, classId?: string) => void;
  onUnlockTeacher?: (classroom?: ClassroomMetadata) => void;
  /** Gọi sau khi đăng xuất để App đưa hồ sơ về trạng thái khách. */
  onSignOut?: () => void;
  standalonePage?: boolean;
}

type AuthTab = 'login' | 'register';

/** Ba lối vào ngang hàng ở đầu thẻ: vào lớp bằng mã, tự học, giáo viên. */
type EntryMode = 'class' | 'self' | 'teacher';

const inputClass =
  'w-full h-11 px-3 rounded-xl border border-border-strong bg-surface lg-solid text-sm text-ink placeholder:text-ink-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSelectRoleAndLogin,
  currentRole = currentUser?.role || 'student',
  studentName = currentUser?.name || 'Học viên HSK',
  onSelectStudent,
  onUnlockTeacher,
  onSignOut,
  standalonePage = false,
}) => {
  const { hash } = useLocation();
  const [tab, setTab] = useState<AuthTab>('login');
  // Học sinh thấy ngay lựa chọn vào lớp ở đầu thẻ; vào từ #vao-lop thì mở sẵn lối đó.
  const [entryMode, setEntryMode] = useState<EntryMode>(hash === '#vao-lop' ? 'class' : 'self');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [isAccountLoading, setIsAccountLoading] = useState(false);
  const signedInUser = auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser : null;
  const [joinCodeInput, setJoinCodeInput] = useState(
    currentUser?.classCode || ''
  );
  const [studentCodeInput, setStudentCodeInput] = useState(
    currentUser?.studentCode || ''
  );
  const [studentError, setStudentError] = useState('');
  const [teacherError, setTeacherError] = useState('');
  const [isStudentLoading, setIsStudentLoading] = useState(false);
  const [isTeacherLoading, setIsTeacherLoading] = useState(false);

  useEffect(() => {
    if (hash === '#vao-lop') setEntryMode('class');
  }, [hash]);

  useEffect(() => {
    if (!isOpen && !standalonePage) return;
    setStudentError('');
    setTeacherError('');
    setAccountError('');
    setAccountNotice('');
  }, [isOpen, standalonePage]);

  const completeLogin = (profile: UserProfile) => {
    onSelectRoleAndLogin?.(profile);
    // On /dang-nhap the parent already navigates to the learner or teacher page.
    // Closing that route would immediately send them back to the home page.
    if (!standalonePage) onClose();
  };

  const finishLearnerLogin = (user: User, fallbackName?: string) => {
    const name = saveSelfStudyName(
      user.displayName || fallbackName || (user.email ? user.email.split('@')[0] : '')
    );
    // Tài khoản tự học không gắn với lớp nào: bỏ phiên lớp cũ trên máy này.
    saveActiveClassroomSession(null);
    setTeacherSessionUnlocked(false);
    setActiveStudentStorageId(user.uid);
    onSelectStudent?.(name);
    completeLogin({
      role: 'student',
      name,
      uid: user.uid,
      email: user.email || undefined,
      isDemo: false,
    });
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountError('');
    setAccountNotice('');
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setAccountError('Vui lòng nhập email và mật khẩu.');
      return;
    }
    if (tab === 'register') {
      if (!nameInput.trim()) {
        setAccountError('Vui lòng nhập họ và tên.');
        return;
      }
      if (passwordInput.length < 6) {
        setAccountError('Mật khẩu cần ít nhất 6 ký tự.');
        return;
      }
      if (passwordInput !== confirmInput) {
        setAccountError('Hai mật khẩu chưa khớp nhau.');
        return;
      }
    }
    setIsAccountLoading(true);
    try {
      const user =
        tab === 'register'
          ? await signUpWithEmail({ name: nameInput, email, password: passwordInput })
          : await signInWithEmail({ email, password: passwordInput });
      finishLearnerLogin(user, nameInput);
    } catch (err) {
      setAccountError(formatFirebaseAuthClientError(err));
    } finally {
      setIsAccountLoading(false);
    }
  };

  const handleLearnerGoogle = async () => {
    setAccountError('');
    setAccountNotice('');
    setIsAccountLoading(true);
    try {
      finishLearnerLogin(await signInLearnerWithGoogle());
    } catch (err) {
      setAccountError(formatFirebaseAuthClientError(err));
    } finally {
      setIsAccountLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setAccountError('');
    setAccountNotice('');
    if (!emailInput.trim()) {
      setAccountError('Nhập email của bạn vào ô Email, rồi bấm lại "Quên mật khẩu?".');
      return;
    }
    try {
      await sendPasswordReset(emailInput);
      setAccountNotice('Đã gửi email đặt lại mật khẩu. Hãy kiểm tra hộp thư (cả mục Thư rác).');
    } catch (err) {
      setAccountError(formatFirebaseAuthClientError(err));
    }
  };

  const handleSignOut = async () => {
    setIsAccountLoading(true);
    try {
      await signOutFirebaseUser();
    } catch {
      // Vẫn xoá phiên trên máy này kể cả khi mạng lỗi.
    }
    saveActiveClassroomSession(null);
    setTeacherSessionUnlocked(false);
    saveSelfStudyName('');
    setIsAccountLoading(false);
    onSignOut?.();
    onClose();
  };

  if (!isOpen && !standalonePage) return null;

  const handleTeacherGoogleLogin = async () => {
    setTeacherError('');
    setStudentError('');
    setIsTeacherLoading(true);
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true).catch(() => {});
      }
      const { user, classroom } = await signInTeacherWithGoogle();
      setTeacherSessionUnlocked(true);
      const teacherName = user.displayName || user.email || 'Giáo viên Don Don HSK';
      saveActiveClassroomSession({
        classId: classroom.id,
        className: classroom.name,
        joinCode: classroom.joinCode,
        hskLevel: classroom.hskLevel,
        role: 'teacher',
        uid: user.uid,
        displayName: teacherName,
        email: user.email || undefined,
        teacherName,
        isDemo: false,
      });
      onUnlockTeacher?.(classroom);
      completeLogin({
        role: 'teacher',
        name: teacherName,
        uid: user.uid,
        email: user.email || undefined,
        classId: classroom.id,
        classCode: classroom.joinCode,
        isDemo: false,
      });
    } catch (err) {
      setTeacherError(formatFirebaseAuthClientError(err));
    } finally {
      setIsTeacherLoading(false);
    }
  };

  const handleStudentJoinSubmit = async (e: React.FormEvent, useGooglePopup = false) => {
    e.preventDefault();
    setStudentError('');
    setTeacherError('');
    const cleanJoin = joinCodeInput.trim().toUpperCase();
    const cleanCode = studentCodeInput.trim().toUpperCase();

    if (!cleanJoin) {
      setStudentError('Vui lòng nhập Mã lớp do giáo viên cấp.');
      return;
    }
    if (!useGooglePopup && !cleanCode) {
      setStudentError('Vui lòng nhập Mã học sinh (ví dụ: HV-001) hoặc chọn Đăng nhập Google.');
      return;
    }

    setIsStudentLoading(true);
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true).catch(() => {});
      }
      const { user, classroom, studentRecord } = await joinClassAsStudent({
        joinCode: cleanJoin,
        studentCode: cleanCode || undefined,
        useGooglePopup,
      });

      setTeacherSessionUnlocked(false);
      setActiveStudentStorageId(user.uid);
      saveActiveClassroomSession({
        classId: classroom.id,
        className: classroom.name,
        joinCode: classroom.joinCode,
        hskLevel: classroom.hskLevel,
        role: 'student',
        uid: user.uid,
        displayName: studentRecord.name,
        studentCode: studentRecord.studentCode,
        studentName: studentRecord.name,
        isDemo: false,
      });
      onSelectStudent?.(studentRecord.name, studentRecord.studentCode, classroom.id);
      completeLogin({
        role: 'student',
        name: studentRecord.name,
        uid: user.uid,
        classId: classroom.id,
        classCode: classroom.joinCode,
        studentCode: studentRecord.studentCode,
        isDemo: false,
      });
    } catch (err) {
      setStudentError(formatFirebaseAuthClientError(err));
    } finally {
      setIsStudentLoading(false);
    }
  };

  // Khi đã đăng nhập, lối tự học không còn ý nghĩa: chỉ còn vào lớp / giáo viên.
  const effectiveEntry: EntryMode =
    signedInUser && entryMode === 'self' ? 'class' : entryMode;
  const entryOptions: Array<{
    value: EntryMode;
    label: string;
    icon: typeof GraduationCap;
    testId: string;
  }> = [
    { value: 'class', label: 'Vào lớp', icon: GraduationCap, testId: 'auth-entry-class' },
    ...(signedInUser
      ? []
      : [{ value: 'self' as EntryMode, label: 'Tự học', icon: Sparkles, testId: 'auth-entry-self' }]),
    { value: 'teacher', label: 'Giáo viên', icon: ShieldCheck, testId: 'auth-entry-teacher' },
  ];

  const cardContent = (
    <div
      role={standalonePage ? 'region' : undefined}
      aria-labelledby="auth-modal-title"
      className="lg-solid relative w-full max-w-md mx-auto rounded-3xl overflow-hidden shadow-2xl border border-border bg-surface text-ink"
    >
      <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div lang="zh-CN" className="app-seal !w-10 !h-10">
            羊
          </div>
          <div>
            <div className="text-xs text-ink-muted">
              Don Don HSK · <span lang="zh-CN">咚咚汉语</span>
            </div>
            <h2 id="auth-modal-title" className="text-lg font-semibold text-ink">
              {signedInUser
                ? 'Tài khoản của bạn'
                : effectiveEntry === 'class'
                  ? 'Vào lớp học của bạn'
                  : effectiveEntry === 'teacher'
                    ? 'Khu vực giáo viên'
                    : tab === 'login'
                      ? 'Chào mừng bạn quay lại'
                      : 'Bắt đầu học tiếng Trung'}
            </h2>
          </div>
        </div>
        {!standalonePage && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đăng nhập"
            className="w-11 h-11 shrink-0 rounded-full hover:bg-surface-2 flex items-center justify-center text-ink-muted transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-6 pb-5 space-y-4">
        <div
          role="group"
          aria-label="Chọn cách vào Don Don HSK"
          className={`grid gap-1 rounded-2xl bg-surface-2 lg-solid p-1 ${signedInUser ? 'grid-cols-2' : 'grid-cols-3'}`}
        >
          {entryOptions.map(({ value, label, icon: Icon, testId }) => (
            <button
              key={value}
              type="button"
              data-testid={testId}
              aria-pressed={effectiveEntry === value}
              onClick={() => setEntryMode(value)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:text-sm ${
                effectiveEntry === value
                  ? 'bg-surface lg-solid text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {signedInUser ? (
          <div className="space-y-3" data-testid="auth-signed-in-panel">
            <div className="rounded-2xl border border-border bg-surface-2 lg-solid p-4">
              <div className="text-sm font-semibold text-ink">
                {signedInUser.displayName || currentUser?.name || 'Học viên'}
              </div>
              <div className="text-xs text-ink-muted mt-0.5">{signedInUser.email}</div>
            </div>
            <button
              type="button"
              data-testid="auth-sign-out-btn"
              onClick={handleSignOut}
              disabled={isAccountLoading}
              className="w-full h-11 rounded-xl border border-border-strong text-sm font-semibold text-ink hover:bg-surface-2 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Đăng xuất
            </button>
          </div>
        ) : effectiveEntry === 'self' ? (
          <>
            <div role="tablist" aria-label="Đăng nhập hoặc đăng ký" className="grid grid-cols-2 rounded-xl bg-surface-2 lg-solid p-1">
              {(
                [
                  ['login', 'Đăng nhập'],
                  ['register', 'Đăng ký'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  data-testid={`auth-tab-${value}`}
                  onClick={() => {
                    setTab(value);
                    setAccountError('');
                    setAccountNotice('');
                  }}
                  className={`h-11 rounded-lg text-sm font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    tab === value ? 'bg-surface lg-solid text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAccountSubmit} className="space-y-3" noValidate>
              {tab === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-ink-muted mb-1">
                    Họ và tên
                  </label>
                  <input
                    id="auth-name"
                  autoComplete="name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className={inputClass}
                    placeholder="Nguyễn Văn An"
                  />
                </div>
              )}
              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-ink-muted mb-1">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  data-autofocus="true"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className={inputClass}
                  placeholder="ban@email.com"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-ink-muted">
                    Mật khẩu
                  </label>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="inline-flex min-h-11 items-center text-xs font-semibold text-primary-text hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className={`${inputClass} pr-12`}
                    placeholder={tab === 'register' ? 'Ít nhất 6 ký tự' : ''}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 h-11 w-11 grid place-items-center rounded-lg text-ink-muted hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {tab === 'register' && (
                <div>
                  <label htmlFor="auth-password-confirm" className="block text-xs font-semibold text-ink-muted mb-1">
                    Nhập lại mật khẩu
                  </label>
                  <input
                    id="auth-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}

              {accountError && (
                <div role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-danger bg-danger/10 px-3 py-2 rounded-xl border border-danger/30">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{accountError}</span>
                </div>
              )}
              {accountNotice && (
                <div role="status" className="flex items-start gap-1.5 text-xs font-semibold text-success bg-success/10 px-3 py-2 rounded-xl border border-success/30">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{accountNotice}</span>
                </div>
              )}

              <button
                type="submit"
                data-testid="auth-submit-btn"
                disabled={isAccountLoading}
                className="w-full h-11 rounded-xl font-semibold text-sm text-on-primary bg-primary hover:bg-primary-hover transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {isAccountLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-ink-subtle" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              hoặc
              <span className="h-px flex-1 bg-border" />
            </div>

            <button
              type="button"
              data-testid="auth-google-btn"
              onClick={handleLearnerGoogle}
              disabled={isAccountLoading}
              className="w-full h-11 rounded-xl border border-border-strong text-sm font-semibold text-ink hover:bg-surface-2 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <GoogleMark />
              Tiếp tục với Google
            </button>

            <p className="text-center text-xs text-ink-muted">
              {tab === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
              <button
                type="button"
                onClick={() => {
                  setTab(tab === 'login' ? 'register' : 'login');
                  setAccountError('');
                  setAccountNotice('');
                }}
                className="inline-flex min-h-11 items-center font-semibold text-primary-text hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {tab === 'login' ? 'Đăng ký' : 'Đăng nhập'}
              </button>
            </p>
          </>
        ) : null}

        {effectiveEntry === 'class' && (
          <section id="vao-lop" aria-labelledby="auth-class-entry-title" className="rounded-2xl border border-border bg-surface-2/60 p-4">
          <h3 id="auth-class-entry-title" className="text-sm font-semibold text-ink mb-1">Có mã lớp từ giáo viên?</h3>

          <p id="auth-class-hint" className="text-sm text-ink-muted mb-3 leading-relaxed">
            Nhập mã lớp và mã học viên giáo viên đã gửi. Tiến độ được lưu vào lớp của bạn.
          </p>
          <form onSubmit={(e) => handleStudentJoinSubmit(e, false)} className="space-y-3">
            <div>
              <label
                htmlFor="join-code-input"
                className="block text-sm font-semibold text-ink-muted mb-1"
              >
                1. Mã lớp học (do Giáo viên cấp):
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="join-code-input"
                  data-autofocus="true"
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => {
                    setJoinCodeInput(e.target.value.toUpperCase());
                    setStudentError('');
                  }}
                  placeholder="Mã lớp giáo viên gửi"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby={studentError ? 'auth-class-hint auth-student-error' : 'auth-class-hint'}
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-border-strong bg-surface text-sm font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus uppercase"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="student-code-input"
                className="block text-sm font-semibold text-ink-muted mb-1"
              >
                2. Mã học sinh của riêng bạn:
              </label>
                <input
                id="student-code-input"
                type="text"
                value={studentCodeInput}
                onChange={(e) => {
                  setStudentCodeInput(e.target.value.toUpperCase());
                  setStudentError('');
                }}
                placeholder="VD: HV-8K4M9P"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby={studentError ? 'auth-class-hint auth-student-error' : 'auth-class-hint'}
                className="w-full h-11 px-3 rounded-xl border border-border-strong bg-surface text-sm font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus uppercase"
              />
            </div>

            {studentError && (
              <div
                id="auth-student-error" role="alert"
                className="flex items-start gap-1.5 text-xs font-bold text-danger bg-danger/10 px-3 py-2 rounded-xl border border-danger/30"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{studentError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isStudentLoading}
              className="w-full min-h-11 rounded-xl font-semibold text-sm text-on-primary bg-primary hover:opacity-95 shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {isStudentLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Vào lớp</span>
            </button>

            <button
              type="button"
              disabled={isStudentLoading}
              onClick={(e) => handleStudentJoinSubmit(e, true)}
              className="w-full min-h-11 rounded-xl font-semibold text-sm text-primary-text bg-primary/10 hover:bg-primary/15 border border-primary/30 transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập Google &amp; Tham gia lớp</span>
            </button>

            {auth.currentUser?.isAnonymous && (
              <button
                type="button"
                data-testid="link-anonymous-google-btn"
                disabled={isStudentLoading}
                onClick={async () => {
                  setStudentError('');
                  setIsStudentLoading(true);
                  try {
                    const linkedUser = await linkAnonymousStudentWithGoogle();
                    completeLogin({
                      role: 'student',
                      name: linkedUser.displayName || studentName,
                      uid: linkedUser.uid,
                      email: linkedUser.email || undefined,
                      classId: currentUser?.classId,
                      classCode: currentUser?.classCode,
                      studentCode: currentUser?.studentCode,
                      isDemo: false,
                    });
                  } catch (err) {
                    setStudentError(
                      err instanceof Error
                        ? err.message
                        : 'Không thể liên kết tài khoản Google lúc này.'
                    );
                  } finally {
                    setIsStudentLoading(false);
                  }
                }}
                className="w-full min-h-11 rounded-xl font-semibold text-sm text-ink bg-canvas hover:bg-gold/15 border border-border-strong transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-gold" />
                <span>Liên kết Google (Giữ tiến độ khi đổi máy)</span>
              </button>
            )}
          </form>
          </section>
        )}

        {effectiveEntry === 'teacher' && (
          <section aria-labelledby="auth-teacher-entry-title" className="rounded-2xl border border-border bg-surface-2/60 p-4">
          <h3 id="auth-teacher-entry-title" className="text-sm font-semibold text-ink mb-1">
            Bạn là giáo viên?
            {currentRole === 'teacher' && (
              <span className="ml-2 text-xs font-semibold text-success">Đã mở khóa</span>
            )}
          </h3>

          <p className="text-sm text-ink-muted mb-3 leading-relaxed">
            Đăng nhập Google bằng email giáo viên đã đăng ký để tạo lớp, cấp mã cho học viên và giao bài.
          </p>
          {teacherError && (
            <div
              id="auth-teacher-error" role="alert"
              className="mb-3 flex items-start gap-1.5 text-xs font-bold text-danger bg-danger/10 px-3 py-2 rounded-xl border border-danger/30"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{teacherError}</span>
            </div>
          )}

          <button
            type="button"
            data-testid="teacher-google-login-btn"
            onMouseDown={() => setTeacherError('')}
            onClick={handleTeacherGoogleLogin}
            disabled={isTeacherLoading}
            className="w-full min-h-11 rounded-xl font-semibold text-sm text-white bg-inverse hover:bg-inverse-hover shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {isTeacherLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>Tiếp tục với Google</span>
          </button>
          </section>
        )}
      </div>

      {/* Footer Privacy Link */}
      <div className="px-6 py-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          Dữ liệu cá nhân được bảo vệ theo Nghị định 13/2023/NĐ-CP
        </span>
        <Link
          to="/chinh-sach-rieng-tu"
          onClick={standalonePage ? undefined : onClose}
          className="font-semibold text-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Quyền riêng tư
        </Link>
      </div>
    </div>
  );

  if (standalonePage) {
    return (
      <div className="min-h-[calc(100vh-120px)] w-full flex items-center justify-center p-4">
        {cardContent}
      </div>
    );
  }

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="auth-modal-title"
      maxWidthClass="max-w-md"
      testId="auth-portal-dialog"
    >
      {cardContent}
    </Dialog>
  );
};
