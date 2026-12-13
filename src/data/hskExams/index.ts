import { MINI_EXAMS } from './mini';
import type { HskExam, HskLevel, HskPart } from '../../utils/hskExam';
import { HSK1_EXAMS, HSK1_WRITING_PARTS } from './hsk1';
import { HSK2_EXAMS, HSK2_WRITING_PARTS } from './hsk2';

/** Full-length papers are kept separate from short practice sets. */
export const HSK_EXAMS: HskExam[] = [...HSK1_EXAMS, ...HSK2_EXAMS];

export const PRACTICE_EXAMS = [...HSK_EXAMS, ...MINI_EXAMS];

/** Bài luyện viết thêm (HSK 1–2 không có phần viết trong đề). */
export const HSK_EXTRA_WRITING: Partial<Record<HskLevel, HskPart[]>> = {
  1: HSK1_WRITING_PARTS,
  2: HSK2_WRITING_PARTS,
};

export function examsForLevel(level: HskLevel): HskExam[] {
  return PRACTICE_EXAMS.filter((e) => e.level === level).sort((a, b) => a.number - b.number);
}

export function findExam(id: string): HskExam | undefined {
  return PRACTICE_EXAMS.find((e) => e.id === id);
}
