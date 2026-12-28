import { currentFirebaseUid } from '../firebaseClient';
import { readJourney } from '../utils/journeyStore';
import { OfflinePack } from './OfflinePack';
import { useSectionAnchor } from '../hooks/useSectionAnchor';
import { LessonVoicePicker } from './lesson/LessonVoicePicker';
import {
  cancelChineseSpeech, getPreferredSpeechRate, getSpeechGeneration,
  setPreferredSpeechRate, speakChineseAsync, subscribeSlideSettings,
} from '../utils/speech';
import { selectExportKeys, selectResetKeys } from '../utils/personalDataScope';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  Download,
  Headphones,
  Palette,
  Square,
  Volume2,
  Shield,
  Sliders,
  Trash2,
  User,
} from 'lucide-react';
import type { TeacherThemePreset } from '../data/chineseData';
import type { UserProfile } from './AuthModal';
import { ThemePicker } from './layout/AppShell';
import { StudentLayout } from './layout/Layouts';
import {
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  Input,
  PageHeader,
  Toast,
  ToastViewport,
} from './ui';
import {
  loadUserLearningProfile,
  saveUserLearningProfile,
  type LearningSkillKey,
  type UserLearningProfile,
} from '../utils/learningRecommendationEngine';
import { STREAK_REMINDER_HOUR_OPTIONS } from '../utils/achievements';
import {
  getDailyStudyProgress,
  setDailyStudyGoal,
  type DailyGoalTarget,
} from '../utils/hskStudyHelpers';
import {
  notificationSupport,
  requestNotificationPermission,
  type NotificationSupport,
} from '../utils/streakReminder';

export interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  userProfile: UserProfile;
  themes: TeacherThemePreset[];
  selectedThemeId: string;
  onSelectTheme: (theme: TeacherThemePreset) => void;
  onRenameSelf: (name: string) => void;
  onOpenAuth: () => void;
  onSwitchRole?: () => void;
}

const SKILL_OPTIONS: Array<{ key: LearningSkillKey; label: string }> = [
  { key: 'vocabulary', label: 'Từ vựng & Flashcard' },
  { key: 'grammar', label: 'Ngữ pháp' },
  { key: 'listening', label: 'Nghe hiểu' },
  { key: 'reading', label: 'Đọc hiểu' },
  { key: 'speaking', label: 'Nói & Shadowing' },
  { key: 'writing', label: 'Viết chữ Hán' },
];

const VOICE_SAMPLE = '你想喝点什么？';
const SPEED_PRESETS = [0.75, 1, 1.25];

function VoiceSettings() {
  const speed = useSyncExternalStore(subscribeSlideSettings, getPreferredSpeechRate);
  const [playing, setPlaying] = useState(false);
  const previewId = useRef<number | null>(null);

  function stopPreview() {
    if (previewId.current === getSpeechGeneration()) cancelChineseSpeech();
  }
  useEffect(() => stopPreview, []);

  function playPreview() {
    const playback = speakChineseAsync(VOICE_SAMPLE);
    const id = getSpeechGeneration();
    previewId.current = id;
    setPlaying(true);
    void playback.finally(() => {
      if (previewId.current !== id) return;
      previewId.current = null;
      setPlaying(false);
    });
  }

  return (
    <Card as="section" aria-label="Tùy chỉnh phát âm" className="voice-settings">
      <CardHeader icon={Headphones} title="Giọng đọc tiếng Trung" description="Tự lưu trên trình duyệt này." />
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 text-sm">
        <span className="text-xs font-semibold text-ink-muted">Giọng đọc</span>
        <label htmlFor="voice-speed" className="text-xs font-semibold text-ink-muted">Tốc độ đọc</label>
        <LessonVoicePicker word={VOICE_SAMPLE} onPreview={playPreview} showHelp />
        <select className="speed-control col-start-2 row-start-2 cursor-pointer pr-2 tabular-nums" id="voice-speed"
          value={speed} onChange={(event) => {
            setPreferredSpeechRate(Number(event.target.value));
            playPreview();
          }}>
          {Array.from(new Set([...SPEED_PRESETS, speed])).sort((a, b) => a - b).map(value => (
            <option key={value} value={value}>{value.toLocaleString('vi-VN')}×</option>
          ))}
        </select>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div>
          <p lang="zh-Hans" className="font-hanzi text-lg sm:text-xl">{VOICE_SAMPLE}</p>
          <p className="text-xs text-ink-muted">Bạn muốn uống gì?</p>
        </div>
        <Button variant="primary" icon={playing ? Square : Volume2} onClick={playing ? stopPreview : playPreview} className="min-w-[7.25rem]">
          {playing ? 'Dừng' : 'Nghe thử'}
        </Button>
      </div>
    </Card>
  );
}

export function ProfileSettingsPage({
  mode,
  userProfile,
  themes,
  selectedThemeId,
  onSelectTheme,
  onRenameSelf,
  onOpenAuth,
  onSwitchRole,
}: ProfileSettingsPageProps) {
  const [learningProfile, setLearningProfile] = useState<UserLearningProfile>(() =>
    loadUserLearningProfile()
  );
  const [nameInput, setNameInput] = useState(
    userProfile.name.replace(/\s*\(.*?\)\s*/g, '').trim()
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const isProfile = mode === 'profile';
  useSectionAnchor('hoc-ngoai-tuyen', !isProfile);
  // Mục tiêu số từ ôn: cùng một giá trị với nút 5/10/20 trên trang Tổng quan.
  const [wordGoal, setWordGoal] = useState<DailyGoalTarget>(() => getDailyStudyProgress().dailyGoal);
  useEffect(() => {
    const sync = () => setWordGoal(getDailyStudyProgress().dailyGoal);
    window.addEventListener('hanu_daily_progress_updated', sync);
    return () => window.removeEventListener('hanu_daily_progress_updated', sync);
  }, []);
  const updateWordGoal = (goal: DailyGoalTarget) => {
    setWordGoal(setDailyStudyGoal(goal).dailyGoal);
    setToastMsg('Đã tự động lưu mục tiêu học tập.');
  };
  const [notifyPermission, setNotifyPermission] = useState<NotificationSupport>(() =>
    notificationSupport()
  );

  /** Bật/tắt nhắc bằng thông báo. Chỉ xin quyền khi người học bấm bật. */
  const toggleStreakNotify = async () => {
    if (learningProfile.streakReminderNotify) {
      updateProfile({ streakReminderNotify: false });
      return;
    }
    const permission = await requestNotificationPermission();
    setNotifyPermission(permission);
    if (permission === 'granted') {
      updateProfile({ streakReminderNotify: true });
      setToastMsg(`Sẽ nhắc giữ chuỗi từ ${learningProfile.streakReminderHour}:00 nếu hôm nay chưa học.`);
    } else if (permission === 'unsupported') {
      setToastMsg('Trình duyệt này không hỗ trợ thông báo.');
    } else {
      setToastMsg('Thông báo đang bị chặn — hãy cho phép trong cài đặt trình duyệt rồi bật lại.');
    }
  };
  const notifyOn = learningProfile.streakReminderNotify && notifyPermission === 'granted';

  const updateProfile = (patch: Partial<UserLearningProfile>) => {
    const saved = saveUserLearningProfile(patch);
    setLearningProfile(saved);
    setToastMsg('Đã tự động lưu mục tiêu học tập.');
  };

  const toggleFocusSkill = (skill: LearningSkillKey) => {
    const exists = learningProfile.focusSkills.includes(skill);
    const next = exists
      ? learningProfile.focusSkills.filter((s) => s !== skill)
      : [...learningProfile.focusSkills, skill];
    if (next.length === 0) return;
    updateProfile({ focusSkills: next });
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) return;
    onRenameSelf(clean);
    setToastMsg('Đã cập nhật tên hiển thị.');
  };

  // Only this learner's namespaced data; shared-browser safe.
  const ownerId = userProfile.studentCode || currentFirebaseUid() || userProfile.name;
  const allLocalKeys = () => {
    const out: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k) out.push(k);
    }
    return out;
  };

  const handleExportLocalData = () => {
    try {
      const payload: Record<string, unknown> = {
        exportedAt: new Date().toISOString(),
        platform: 'DonDon HSK',
        userProfile: {
          name: userProfile.name,
          role: userProfile.role,
          classCode: userProfile.classCode || null,
        },
        learningProfile,
        journey: readJourney(),
        localKeys: {} as Record<string, unknown>,
      };
      const localKeys: Record<string, unknown> = {};
      for (const key of selectExportKeys(allLocalKeys(), ownerId, currentFirebaseUid())) {
        const val = window.localStorage.getItem(key);
        try {
          localKeys[key] = val ? JSON.parse(val) : val;
        } catch {
          localKeys[key] = val;
        }
      }
      payload.localKeys = localKeys;

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dondon-hsk-du-lieu-hoc-tap-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToastMsg('Đã xuất bản sao dữ liệu học tập (.json).');
    } catch {
      setToastMsg('Không thể xuất dữ liệu trên trình duyệt này.');
    }
  };

  const handleResetLocalProgress = () => {
    try {
      const keysToRemove = selectResetKeys(allLocalKeys(), ownerId, currentFirebaseUid());
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      setLearningProfile(loadUserLearningProfile());
      setConfirmResetOpen(false);
      setToastMsg('Đã đặt lại tiến độ học tập lưu cục bộ trên trình duyệt.');
    } catch {
      setConfirmResetOpen(false);
    }
  };

  const roleLabel = useMemo(() => {
    if (userProfile.role === 'teacher') return 'Giáo viên';
    return userProfile.classCode ? `Học viên · Lớp ${userProfile.classCode}` : 'Học viên tự học';
  }, [userProfile.role, userProfile.classCode]);

  return (
    <StudentLayout
      breadcrumbs={[
        { label: 'Tổng quan', to: '/' },
        { label: isProfile ? 'Hồ sơ học viên' : 'Cài đặt' },
      ]}
    >
      <PageHeader
        skill={isProfile ? 'exam' : undefined}
        title={isProfile ? 'Hồ sơ & Lộ trình cá nhân' : 'Cài đặt học tập'}
        description={
          isProfile
            ? 'Thiết lập cấp độ HSK mục tiêu, thời lượng học mỗi ngày và các kỹ năng ưu tiên để kế hoạch học tập luôn sát nhu cầu thực tế.'
            : <>Chọn giọng đọc, đổi giao diện và <a className="font-semibold text-primary-text underline underline-offset-2" href="#hoc-ngoai-tuyen">tải tranh, âm thanh ngoại tuyến</a>.</>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={isProfile ? '/cai-dat' : '/ho-so'}
              className="inline-flex min-h-11 items-center rounded-xl border border-border-strong bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              {isProfile ? 'Mở Cài đặt' : 'Mở Hồ sơ'}
            </Link>
            <Button variant="primary" onClick={onOpenAuth}>
              Quản lý đăng nhập
            </Button>
            {onSwitchRole && (
              <button type="button" onClick={onSwitchRole} data-testid="settings-mobile-switch-role"
                className="lg:hidden min-h-11 text-sm font-semibold text-primary-text">
                {userProfile.role === 'teacher' ? 'Chuyển sang học viên' : 'Chuyển sang giáo viên'}
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Cột thông tin tài khoản & mục tiêu học tập */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          {!isProfile && <VoiceSettings />}
          <Card>
            <CardHeader
              icon={User}
              title="Thông tin người học"
              description={roleLabel}
            />
            <form onSubmit={handleSaveName} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Tên hiển thị"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Nhập tên của bạn"
                  maxLength={60}
                />
              </div>
              <Button type="submit" variant="primary">
                Lưu tên
              </Button>
            </form>
            {userProfile.email && (
              <p className="mt-3 text-xs text-ink-muted">
                Tài khoản đồng bộ: <span className="font-semibold text-ink">{userProfile.email}</span>
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              icon={Sliders}
              title="Mục tiêu học HSK (tự động lưu)"
              description="Trang Tổng quan đo tiến độ hôm nay theo hai mục tiêu: số từ ôn và thời gian học."
            />

            <div className="mt-5 space-y-5">
              <div>
                <p className="text-xs font-semibold text-ink-muted mb-2">Cấp độ HSK mục tiêu</p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {([1, 2, 3, 4, 5, 6] as const).map((level) => {
                    const active = learningProfile.targetHskLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => updateProfile({ targetHskLevel: level })}
                        className={`min-h-11 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                          active
                            ? 'border-primary bg-primary-soft text-primary-text'
                            : 'border-border bg-surface-2/60 text-ink hover:bg-surface-2'
                        }`}
                      >
                        HSK {level}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p id="word-goal-label" className="text-xs font-semibold text-ink-muted mb-2">
                  Mục tiêu số từ ôn mỗi ngày
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="word-goal-label"
                  data-testid="settings-word-goal"
                  className="flex flex-wrap gap-2"
                >
                  {([5, 10, 20] as const).map((goal) => {
                    const active = wordGoal === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => updateWordGoal(goal)}
                        className={`min-h-10 rounded-xl border px-3.5 text-sm font-semibold tabular-nums cursor-pointer transition-colors ${
                          active
                            ? 'border-primary bg-primary-soft text-primary-text'
                            : 'border-border bg-surface-2/60 text-ink hover:bg-surface-2'
                        }`}
                      >
                        {goal} từ
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-ink-subtle">Tính mỗi từ khác nhau bạn ôn hoặc luyện trong ngày.</p>
              </div>

              <div>
                <p id="minutes-goal-label" className="text-xs font-semibold text-ink-muted mb-2">
                  Mục tiêu thời gian học mỗi ngày
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="minutes-goal-label"
                  data-testid="settings-minutes-goal"
                  className="flex flex-wrap gap-2"
                >
                  {([5, 10, 15, 20, 30, 45, 60] as const).map((mins) => {
                    const active = learningProfile.dailyGoalMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => updateProfile({ dailyGoalMinutes: mins })}
                        className={`min-h-10 rounded-xl border px-3.5 text-sm font-semibold tabular-nums cursor-pointer transition-colors ${
                          active
                            ? 'border-primary bg-primary-soft text-primary-text'
                            : 'border-border bg-surface-2/60 text-ink hover:bg-surface-2'
                        }`}
                      >
                        {mins} phút
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-ink-subtle">
                  Chỉ tính lúc bạn đang ở màn học và có thao tác (hoặc đang nghe/xem bài).
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-ink-muted mb-2">Kỹ năng ưu tiên rèn luyện</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SKILL_OPTIONS.map((opt) => {
                    const selected = learningProfile.focusSkills.includes(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleFocusSkill(opt.key)}
                        className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                          selected
                            ? 'border-primary bg-primary-soft text-primary-text'
                            : 'border-border bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selected && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              icon={BellRing}
              title="Nhắc giữ chuỗi ngày học"
              description="Từ giờ này trở đi, nếu hôm nay bạn chưa học và đang có chuỗi thì ứng dụng sẽ nhắc giữ chuỗi."
            />
            <div className="mt-4">
              <p id="streak-reminder-hour-label" className="text-xs font-semibold text-ink-muted mb-2">
                Giờ bắt đầu nhắc
              </p>
              <div
                role="radiogroup"
                aria-labelledby="streak-reminder-hour-label"
                data-testid="settings-streak-reminder-hour"
                className="flex flex-wrap gap-2"
              >
                {STREAK_REMINDER_HOUR_OPTIONS.map((hour) => {
                  const active = learningProfile.streakReminderHour === hour;
                  return (
                    <button
                      key={hour}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => updateProfile({ streakReminderHour: hour })}
                      className={`min-h-10 rounded-xl border px-3.5 text-sm font-semibold tabular-nums cursor-pointer transition-colors ${
                        active
                          ? 'border-primary bg-primary-soft text-primary-text'
                          : 'border-border bg-surface-2/60 text-ink hover:bg-surface-2'
                      }`}
                    >
                      {hour}:00
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p id="streak-notify-label" className="text-sm font-semibold text-ink">
                  Gửi thông báo trên trình duyệt
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {notifyPermission === 'unsupported'
                    ? 'Trình duyệt này không hỗ trợ thông báo.'
                    : notifyPermission === 'denied'
                      ? 'Thông báo đang bị chặn trong cài đặt trình duyệt.'
                      : 'Mỗi ngày tối đa một lần, khi ứng dụng đang mở (kể cả bản đã cài). Không gửi nếu hôm nay đã học.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifyOn}
                aria-labelledby="streak-notify-label"
                data-testid="settings-streak-notify"
                disabled={notifyPermission === 'unsupported'}
                onClick={() => void toggleStreakNotify()}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  notifyOn ? 'border-primary bg-primary' : 'border-border-strong bg-surface-2'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform ${
                    notifyOn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </Card>
        </div>

        {/* Cột giao diện & quyền riêng tư / dữ liệu */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <Card>
            <CardHeader
              icon={Palette}
              title="Giao diện & Chủ đề màu"
              description="Hỗ trợ chế độ sáng, dịu mắt và tối ban đêm, tôn trọng cài đặt giảm chuyển động của hệ điều hành."
            />
            <div className="mt-4">
              <ThemePicker
                themes={themes}
                selectedId={selectedThemeId}
                onSelect={(theme) => {
                  onSelectTheme(theme);
                  setToastMsg(`Đã chuyển sang chủ đề ${theme.name}.`);
                }}
              />
            </div>
          </Card>

          {!isProfile && (
            <div id="hoc-ngoai-tuyen" tabIndex={-1} role="region" aria-label="Học ngoại tuyến" className="scroll-mt-20 space-y-5 rounded-2xl">
              <OfflinePack />
            </div>
          )}

          <Card>
            <CardHeader
              icon={Shield}
              title="Dữ liệu cá nhân & Quyền riêng tư"
              description="Bạn hoàn toàn làm chủ dữ liệu học tập của mình theo chính sách minh bạch."
            />
            <div className="mt-4 space-y-3">
              <Button
                variant="secondary"
                icon={Download}
                className="w-full"
                onClick={handleExportLocalData}
              >
                Xuất toàn bộ dữ liệu học tập (.json)
              </Button>

              <Button
                variant="outline"
                icon={Trash2}
                className="w-full"
                onClick={() => setConfirmResetOpen(true)}
              >
                Đặt lại tiến độ lưu trên trình duyệt
              </Button>

              <div className="pt-2 text-xs leading-relaxed text-ink-muted border-t border-border">
                Cần yêu cầu xóa hoàn toàn tài khoản đồng bộ đám mây? Xem hướng dẫn chi tiết tại{' '}
                <Link to="/chinh-sach-rieng-tu" className="font-semibold text-primary hover:underline">
                  Chính sách quyền riêng tư
                </Link>{' '}
                hoặc{' '}
                <Link to="/dieu-khoan" className="font-semibold text-primary hover:underline">
                  Điều khoản sử dụng
                </Link>
                .
              </div>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={handleResetLocalProgress}
        title="Đặt lại tiến độ lưu cục bộ?"
        description="Hành động này sẽ xóa lịch ôn Flashcard SRS, mục tiêu ngày và thống kê lưu cục bộ trên trình duyệt hiện tại. Bạn nên xuất bản sao (.json) trước khi thực hiện."
        confirmLabel="Đặt lại ngay"
        cancelLabel="Giữ lại"
        tone="danger"
        testId="confirm-reset-local-progress"
      />

      {toastMsg && (
        <ToastViewport>
          <Toast
            message={toastMsg}
            tone="success"
            onDismiss={() => setToastMsg(null)}
          />
        </ToastViewport>
      )}
    </StudentLayout>
  );
}
