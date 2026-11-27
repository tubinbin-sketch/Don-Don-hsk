/**
 * Pure aggregation helpers for the student dashboard (Tổng quan).
 *
 * Every number here is derived from data the app already persists
 * (slides with `learned`, daily study progress `activeDates`). Nothing is
 * invented: when there is no evidence, the helpers return zero / null so the
 * UI can show an honest empty state.
 */
import type { VocabSlide } from '../data/chineseData';
import { ACTIVE_HSK_LEVELS, type ActiveHskLevel } from './hskLevels';

export type LevelStatus = 'done' | 'current' | 'upcoming' | 'empty';

export interface LevelProgress {
  level: ActiveHskLevel;
  total: number;
  learned: number;
  status: LevelStatus;
}

export interface LearningPathSummary {
  levels: LevelProgress[];
  /** Lowest level that still has unlearned words; null if nothing to learn. */
  currentLevel: ActiveHskLevel | null;
  totalWords: number;
  learnedWords: number;
}

/** Parses "HSK 3", "hsk3", "3" → 3. Returns null for anything outside 1–6. */
export function parseHskLevel(raw: string | undefined | null): ActiveHskLevel | null {
  const m = String(raw ?? '').match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return (ACTIVE_HSK_LEVELS as readonly number[]).includes(n) ? (n as ActiveHskLevel) : null;
}

/**
 * Groups the current word set by HSK level. A level is only "done" when it
 * has words and every one of them is marked learned — never assumed.
 */
export function buildLearningPath(slides: VocabSlide[]): LearningPathSummary {
  const buckets = new Map<ActiveHskLevel, { total: number; learned: number }>();
  for (const lvl of ACTIVE_HSK_LEVELS) buckets.set(lvl, { total: 0, learned: 0 });
  let totalWords = 0;
  let learnedWords = 0;
  for (const s of slides) {
    const lvl = parseHskLevel(s.hskLevel);
    if (!lvl) continue;
    const b = buckets.get(lvl)!;
    b.total += 1;
    totalWords += 1;
    if (s.learned) {
      b.learned += 1;
      learnedWords += 1;
    }
  }
  let currentLevel: ActiveHskLevel | null = null;
  const levels: LevelProgress[] = ACTIVE_HSK_LEVELS.map((level) => {
    const { total, learned } = buckets.get(level)!;
    let status: LevelStatus;
    if (total === 0) status = 'empty';
    else if (learned >= total) status = 'done';
    else if (currentLevel === null) {
      currentLevel = level;
      status = 'current';
    } else status = 'upcoming';
    return { level, total, learned, status };
  });
  return { levels, currentLevel, totalWords, learnedWords };
}

export interface NextLessonPick {
  slide: VocabSlide;
  index: number;
}

/**
 * The next unlearned word after the active one (wrapping around), so
 * "Tiếp tục" never points at a word the learner already marked learned.
 */
export function findNextUnlearned(slides: VocabSlide[], activeIndex: number): NextLessonPick | null {
  const n = slides.length;
  if (n === 0) return null;
  const start = Math.min(Math.max(0, activeIndex), n - 1);
  for (let step = 1; step <= n; step++) {
    const i = (start + step) % n;
    if (!slides[i].learned) return { slide: slides[i], index: i };
  }
  return null;
}

/** Rough per-word study estimate (minutes). Kept explicit so the UI can label it as an estimate. */
export const MINUTES_PER_WORD_ESTIMATE = 2;

export function estimateMinutes(remainingWords: number): number {
  return Math.max(0, Math.round(remainingWords)) * MINUTES_PER_WORD_ESTIMATE;
}

/** Counts active days in the 7 days ending today (inclusive). */
export function countActiveDaysLastWeek(activeDates: string[] | undefined, today: Date = new Date()): number {
  if (!activeDates?.length) return 0;
  const set = new Set(activeDates);
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (set.has(key)) count++;
  }
  return count;
}

/** "Thứ Năm, 26/11/2026" — Vietnamese long date for the welcome header. */
export function formatVietnameseDate(date: Date = new Date()): string {
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${weekdays[date.getDay()]}, ${dd}/${mm}/${date.getFullYear()}`;
}

export type PlanItemId = 'vocab' | 'srs' | 'writing' | 'shadowing';

export interface PlanItem {
  id: PlanItemId;
  label: string;
  detail: string;
  done: number;
  target: number;
  completed: boolean;
}

export interface TodayPlanInput {
  reviewedToday: number;
  dailyGoal: number;
  dueCount: number;
  /** Activity types completed today (from daily study progress). */
  completedActivityTypes: string[];
}

/** Today's plan from persisted progress only; an item is complete only on evidence. */
export function buildTodayPlan(i: TodayPlanInput): PlanItem[] {
  const count = (t: string) => i.completedActivityTypes.filter((x) => x === t).length;
  const items: PlanItem[] = [
    {
      id: 'vocab',
      label: 'Học từ vựng',
      detail: `${Math.min(i.reviewedToday, i.dailyGoal)}/${i.dailyGoal} từ mục tiêu`,
      done: Math.min(i.reviewedToday, i.dailyGoal),
      target: i.dailyGoal,
      completed: i.reviewedToday >= i.dailyGoal,
    },
    {
      id: 'srs',
      label: 'Ôn tập SRS',
      detail: i.dueCount > 0 ? `${i.dueCount} từ đến hạn` : 'Không có từ đến hạn',
      done: i.dueCount > 0 ? 0 : 1,
      target: 1,
      completed: i.dueCount === 0,
    },
    {
      id: 'writing',
      label: 'Luyện viết chữ Hán',
      detail: count('writing') ? `Đã viết ${count('writing')} lần` : 'Chưa luyện hôm nay',
      done: Math.min(1, count('writing')),
      target: 1,
      completed: count('writing') > 0,
    },
    {
      id: 'shadowing',
      label: 'Nghe & nói (Shadowing)',
      detail: count('shadowing') ? `Đã luyện ${count('shadowing')} câu` : 'Chưa luyện hôm nay',
      done: Math.min(1, count('shadowing')),
      target: 1,
      completed: count('shadowing') > 0,
    },
  ];
  return items;
}

/** Active/inactive flags for the 7 days ending today (oldest first). */
export function lastSevenDays(activeDates: string[] | undefined, today: Date = new Date()) {
  const set = new Set(activeDates ?? []);
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const out: { key: string; label: string; active: boolean; isToday: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({ key, label: labels[d.getDay()], active: set.has(key), isToday: i === 0 });
  }
  return out;
}
