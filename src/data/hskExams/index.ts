import type { HskExam, HskLevel, HskPart } from '../../utils/hskExam';
import { HSK1_EXAMS, HSK1_WRITING_PARTS } from './hsk1';
import { HSK2_EXAMS, HSK2_WRITING_PARTS } from './hsk2';

/** Đề có sẵn theo cấp. Cấp chưa có đề thì giao diện báo "đang soạn". */
export const HSK_EXAMS: HskExam[] = [...HSK1_EXAMS, ...HSK2_EXAMS];

/** Bài luyện viết thêm (HSK 1–2 không có phần viết trong đề). */
export const HSK_EXTRA_WRITING: Partial<Record<HskLevel, HskPart[]>> = {
  1: HSK1_WRITING_PARTS,
  2: HSK2_WRITING_PARTS,
};

export function examsForLevel(level: HskLevel): HskExam[] {
  return HSK_EXAMS.filter((e) => e.level === level).sort((a, b) => a.number - b.number);
}

export function findExam(id: string): HskExam | undefined {
  return HSK_EXAMS.find((e) => e.id === id);
}
