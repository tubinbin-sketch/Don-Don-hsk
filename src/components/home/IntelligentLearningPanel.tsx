import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import type { DailyStudyProgress, SrsWordRecord } from '../../utils/hskStudyHelpers';
import type { DailyQuestState } from '../../utils/storageService';
import {
  analyzeWeaknesses,
  buildDailyLearningPlan,
  buildHskLearningPath,
  computeLearningStatistics,
  generateDeterministicRecommendations,
  loadUserLearningProfile,
  saveUserLearningProfile,
  type UserLearningProfile,
} from '../../utils/learningRecommendationEngine';
import { Card, CardHeader, ProgressBar } from '../ui';

export interface IntelligentLearningPanelProps {
  slides: VocabSlide[];
  srsRecords: Record<string, SrsWordRecord>;
  dailyProgress: DailyStudyProgress;
  dailyQuests: DailyQuestState;
  hasPendingAssignment: boolean;
  onNavigatePath: (path: string) => void;
}

/**
 * Bảng học tập thông minh (Prompt 04):
 * Trả lời trực diện 5 câu hỏi: Hôm nay học gì · Trình độ nào · Yếu phần nào · Tiến bộ ra sao · Tiếp theo làm gì.
 * Toàn bộ số liệu đều tính xác định từ dữ liệu thực, không có số liệu ảo.
 */
export function IntelligentLearningPanel({
  slides,
  srsRecords,
  dailyProgress,
  dailyQuests,
  hasPendingAssignment,
  onNavigatePath,
}: IntelligentLearningPanelProps) {
  const [profile, setProfile] = useState<UserLearningProfile>(() => loadUserLearningProfile());

  const stats = useMemo(
    () =>
      computeLearningStatistics({
        slides,
        srsRecords,
        dailyProgress,
        dailyQuests,
      }),
    [slides, srsRecords, dailyProgress, dailyQuests]
  );

  const weaknesses = useMemo(
    () => analyzeWeaknesses({ slides, srsRecords }),
    [slides, srsRecords]
  );

  const dailyPlan = useMemo(
    () =>
      buildDailyLearningPlan({
        profile,
        stats,
        weaknesses,
        dailyQuests,
        hasPendingAssignment,
      }),
    [profile, stats, weaknesses, dailyQuests, hasPendingAssignment]
  );

  const recommendations = useMemo(
    () =>
      generateDeterministicRecommendations({
        profile,
        stats,
        weaknesses,
        hasPendingAssignment,
      }),
    [profile, stats, weaknesses, hasPendingAssignment]
  );

  const hskPath = useMemo(
    () =>
      buildHskLearningPath({
        slides,
        srsRecords,
        targetHskLevel: profile.targetHskLevel,
      }),
    [slides, srsRecords, profile.targetHskLevel]
  );

  const completedPlanCount = dailyPlan.filter((i) => i.completed).length;

  const handleQuickTargetLevel = (level: 1 | 2 | 3 | 4 | 5 | 6) => {
    const saved = saveUserLearningProfile({ targetHskLevel: level });
    setProfile(saved);
  };

  return (
    <section
      aria-label="Kế hoạch học tập thông minh hôm nay"
      data-testid="intelligent-learning-panel"
      className="space-y-5"
    >
      {/* Hàng 1: Tóm tắt mục tiêu & thống kê thực */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Trình độ mục tiêu</span>
            <Target className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="text-xl font-extrabold text-ink">HSK {profile.targetHskLevel}</p>
            <Link
              to="/ho-so"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
            >
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              <span>Đổi mục tiêu</span>
            </Link>
          </div>
          <p className="mt-1 text-xs text-ink-subtle tabular-nums">
            Quỹ học: {profile.dailyGoalMinutes} phút/ngày · {profile.weeklyGoalDays} ngày/tuần
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">Từ vựng đã học</p>
          <p className="mt-2 text-xl font-extrabold tabular-nums text-ink">
            {stats.wordsLearned}{' '}
            <span className="text-xs font-medium text-ink-muted">
              / {slides.length} từ trong bộ bài
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-subtle tabular-nums">
            Thuộc vững: {stats.wordsMastered} · Đến hạn ôn: {stats.dueReviewWords}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Chuỗi &amp; Nhịp tuần này</span>
            <Flame className="h-4 w-4 text-warning" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-extrabold tabular-nums text-ink">
            {stats.currentStreakDays} ngày liên tiếp
          </p>
          <p className="mt-1 text-xs text-ink-subtle tabular-nums">
            Hoạt động 7 ngày qua: {stats.weeklyActiveDays}/{profile.weeklyGoalDays} ngày mục tiêu
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">Thời lượng học tích lũy</p>
          <p className="mt-2 text-xl font-extrabold tabular-nums text-ink">
            {stats.totalStudyMinutes} phút
          </p>
          <p className="mt-1 text-xs text-ink-subtle tabular-nums">
            {stats.hasRealActivity
              ? `Tiến độ hôm nay: ${stats.todayGoalPct}% mục tiêu từ`
              : 'Chưa có hoạt động nào được ghi nhận'}
          </p>
        </div>
      </div>

      {/* Hàng 2: Kế hoạch hôm nay + Phân tích điểm yếu & Gợi ý tiếp theo */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            icon={Compass}
            title="Hôm nay nên học gì?"
            description={`Kế hoạch cá nhân hóa theo quỹ ${profile.dailyGoalMinutes} phút và lịch ôn SRS thực tế của bạn.`}
            action={
              <span className="text-xs font-bold tabular-nums text-primary-text">
                {completedPlanCount}/{dailyPlan.length} hoàn thành
              </span>
            }
          />

          <div className="mt-4 space-y-2.5">
            {dailyPlan.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-border bg-canvas/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      item.completed
                        ? 'bg-success-soft text-success'
                        : 'bg-primary-soft text-primary-text'
                    }`}
                    aria-hidden="true"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{item.title}</p>
                    <p className="text-xs text-ink-muted mt-0.5">{item.subtitle}</p>
                    <p className="text-[11px] text-ink-subtle mt-1 tabular-nums">
                      Ước tính ~{item.estimatedMinutes} phút
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigatePath(item.actionPath)}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5 lg:col-span-5">
          {/* Điểm yếu thực tế */}
          <Card>
            <CardHeader
              icon={AlertCircle}
              title="Điểm cần củng cố"
              description="Chỉ tổng hợp từ lỗi sai thực tế trong Flashcard SRS và bài kiểm tra."
            />
            {!weaknesses.hasSufficientData ? (
              <div className="mt-4 rounded-2xl border border-dashed border-border bg-canvas/60 p-4 text-xs leading-relaxed text-ink-muted">
                {weaknesses.summaryNote}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {weaknesses.weakWords.slice(0, 4).map((w) => (
                  <div
                    key={w.slideId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-canvas/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">
                        <span lang="zh-CN">{w.hanzi}</span>{' '}
                        <span className="font-normal text-xs text-ink-muted">({w.pinyin})</span>
                      </p>
                      <p className="text-xs text-ink-muted truncate">{w.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigatePath('/flashcard')}
                      className="text-xs font-semibold text-primary-text hover:underline shrink-0 cursor-pointer"
                    >
                      Ôn lại
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Gợi ý bước tiếp theo */}
          <Card>
            <CardHeader
              title="Tiếp theo nên làm gì?"
              description="Đề xuất ưu tiên từ bộ máy học tập xác định."
            />
            <div className="mt-3 space-y-2.5">
              {recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-canvas/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{rec.headline}</p>
                    <p className="text-xs text-ink-muted mt-0.5">{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigatePath(rec.actionPath)}
                    className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer whitespace-nowrap"
                  >
                    {rec.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Hàng 3: Lộ trình HSK 1-6 (sẵn sàng mở rộng HSK 3.0) */}
      <Card data-skill="read" className="skill-card overflow-hidden">
        <CardHeader
          title="Lộ trình HSK 1–6 (tương thích HSK 3.0)"
          description="Chọn cấp độ mục tiêu nhanh để điều chỉnh gợi ý hằng ngày."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hskPath.map((step) => {
            const isTarget = step.level === profile.targetHskLevel;
            return (
              <button
                key={step.level}
                type="button"
                onClick={() => handleQuickTargetLevel(step.level)}
                className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                  isTarget
                    ? 'border-primary bg-primary-soft/50'
                    : 'border-border bg-canvas/50 hover:bg-surface-2/60'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-extrabold text-ink">
                    HSK {step.level} {isTarget ? '· Mục tiêu' : ''}
                  </span>
                  <span className="text-[11px] font-medium text-ink-muted">{step.hsk30BandLabel}</span>
                </div>
                <div className="mt-2.5">
                  <ProgressBar
                    value={step.learnedWords}
                    max={Math.max(1, step.totalDeckWords)}
                    label={`${step.learnedWords}/${step.totalDeckWords} từ trong bộ hiện tại`}
                    showValue
                    tone={step.completionPct >= 85 ? 'success' : 'primary'}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </section>
  );
}
