import type { VocabSlide } from '../data/chineseData';
import { parseHskLevel } from './dashboardSummary';
import type { SrsWordRecord } from './hskStudyHelpers';
import { getLocalDayKey } from './storageService';
import { validExamDate } from './tutorHistory';
import { recentExams, type TutorProgress } from './tutorProgress';

export function dueCardsByLevel(slides: VocabSlide[], records: Record<string, SrsWordRecord>, now = Date.now()): number[] {
  const counts: number[] = Array(7).fill(0);
  for (const slide of slides) {
    const level = parseHskLevel(slide.hskLevel);
    const card = records[slide.id];
    if (!level || !card || slide.learned) continue;
    if (card.inMistakeBook || (card.nextReviewTimestamp > 0 && card.nextReviewTimestamp <= now)) counts[level]++;
  }
  return counts;
}

export function daysToExam(date: string, today: string) {
  if (!validExamDate(date) || !validExamDate(today)) return null;
  // Subtract calendar dates, independent of the current hour or a DST change.
  return (Date.parse(date) - Date.parse(today)) / 86_400_000;
}

const label = { speaking: 'nói', listening: 'nghe', reading: 'đọc', writing: 'viết' };

export function examPreparation(history: TutorProgress, level: number, due: number, now = Date.now()) {
  const goal = history.examGoal;
  const days = goal && goal.level === level ? daysToExam(goal.date, getLocalDayKey(now)) : null;
  const { recent, passes, weakest, totals } = recentExams(history.exams, level, now);
  const dayLabel = days === null ? 'Chọn ngày thi' : days === 0 ? 'Hôm nay thi'
    : days < 0 ? 'Đã qua ngày thi' : 'Còn ' + days + ' ngày';
  const path = '/luyen-tap/sach/' + level;
  // Only spread the current backlog. Future intervals are scheduled by SRS.
  const cards = days && days > 0 && due > 0 ? Math.ceil(due / days) : 0;
  return {
    days, dayLabel, cards, labels: label, recent, passes, totals,
    suggestion: days === 0 ? { to: '/?muc=gia-su&on=nghe', title: 'Khởi động nhẹ với bài nghe' }
      : weakest ? { to: path + '/' + weakest.skill, title: 'Luyện ' + label[weakest.skill] + ' HSK ' + level }
      : { to: path, title: recent.length ? 'Làm thêm một đề HSK ' + level : 'Thi thử HSK ' + level },
  };
}
