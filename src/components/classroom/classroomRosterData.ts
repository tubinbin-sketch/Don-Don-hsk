import { ClassStudentRecord } from '../../utils/chineseEngine';
import {
  sanitizeStoredAiGradingMetadata,
  type StoredAiGradingMetadata,
} from '../../utils/assignmentGrading';

export type ClassStudent = ClassStudentRecord;

export interface ClassSubmissionRecord {
  id: string;
  studentUid: string;
  studentCode?: string;
  studentName?: string;
  assignmentId: string;
  score: number;
  answers: Record<string, unknown>;
  aiGrading?: StoredAiGradingMetadata;
  submittedAt: string;
  status?: string;
  teacherComment?: string;
  teacherReviewedAt?: string;
  reviewWords?: string[];
}

export const STORAGE_KEY_STUDENTS = 'hanu_classroom_students_roster_v2';
export const STORAGE_KEY_SUBMISSIONS = 'hanu_classroom_submissions_v1';

/**
 * Bản cũ điền sẵn ba chuỗi giả này cho mọi dòng đồng bộ từ bảng xếp hạng.
 * Dữ liệu đã lưu trong máy người dùng cũ được giữ nguyên, chỉ bỏ ba chuỗi giả
 * khi đọc để bảng không hiện số liệu không có thật.
 */
const LEGACY_PLACEHOLDER_STATS: Record<string, string> = {
  vocabScore: '18/18 từ',
  writingScore: '95% độ chuẩn nét',
  quizScore: '10/10 câu đúng',
};

export function stripLegacyPlaceholderStats<T extends Record<string, unknown>>(item: T): T {
  const isPlaceholderRow = Object.entries(LEGACY_PLACEHOLDER_STATS).every(
    ([key, fake]) => item[key] === fake
  );
  if (!isPlaceholderRow) return item;
  return { ...item, vocabScore: '', writingScore: '', quizScore: '' };
}

export function getStoredStudentRoster(): ClassStudent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STUDENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const normalized: ClassStudent[] = parsed.map((rawItem, idx) => {
          const item = stripLegacyPlaceholderStats(rawItem);
          return {
            ...item,
            name: item.name,
            studentCode: item.studentCode || `HV-${String(idx + 1).padStart(3, '0')}`,
            hskLevel: item.hskLevel || 'HSK 1',
            totalPoints: typeof item.totalPoints === 'number' ? item.totalPoints : 0,
            timeSeconds: typeof item.timeSeconds === 'number' ? item.timeSeconds : 0,
            streak: typeof item.streak === 'number' ? item.streak : 0,
            status: item.status || 'Chưa nộp',
          };
        });
        return normalized;
      }
    }
  } catch {
    // Fallback if storage is inaccessible
  }
  return [];
}

export function getStoredClassSubmissions(): ClassSubmissionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SUBMISSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized: ClassSubmissionRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      normalized.push({
        id: String(obj.id || ''),
        studentUid: String(obj.studentUid || ''),
        studentCode: obj.studentCode ? String(obj.studentCode) : undefined,
        studentName: obj.studentName ? String(obj.studentName) : undefined,
        assignmentId: String(obj.assignmentId || 'default-assignment'),
        score: Number(obj.score ?? obj.totalPoints ?? 0),
        answers:
          obj.answers && typeof obj.answers === 'object' && !Array.isArray(obj.answers)
            ? (obj.answers as Record<string, unknown>)
            : {},
        aiGrading: sanitizeStoredAiGradingMetadata(obj.aiGrading),
        submittedAt: String(obj.submittedAt || ''),
        status: obj.status ? String(obj.status) : undefined,
        teacherComment: obj.teacherComment ? String(obj.teacherComment) : undefined,
        teacherReviewedAt: obj.teacherReviewedAt ? String(obj.teacherReviewedAt) : undefined,
        reviewWords: Array.isArray(obj.reviewWords)
          ? obj.reviewWords.map((w) => String(w)).filter(Boolean)
          : undefined,
      });
    }
    return normalized.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  } catch {
    return [];
  }
}

export function saveStoredClassSubmissions(submissions: ClassSubmissionRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_SUBMISSIONS, JSON.stringify(submissions));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertLocalClassSubmission(
  record: ClassSubmissionRecord
): ClassSubmissionRecord[] {
  const existing = getStoredClassSubmissions();
  const next = [
    record,
    ...existing.filter(
      (item) =>
        item.id !== record.id &&
        !(
          item.assignmentId === record.assignmentId &&
          ((record.studentUid && item.studentUid === record.studentUid) ||
            (record.studentName &&
              item.studentName &&
              item.studentName.trim().toLowerCase() === record.studentName.trim().toLowerCase()))
        )
    ),
  ];
  saveStoredClassSubmissions(next);
  return next;
}

export function findLatestSubmissionForStudent(
  student: ClassStudent,
  submissions: ClassSubmissionRecord[]
): ClassSubmissionRecord | undefined {
  if (!submissions.length) return undefined;
  const studentId = (student.id || '').trim();
  const studentCode = (student.studentCode || '').trim().toUpperCase();
  const studentName = (student.name || '').trim().toLowerCase();

  return submissions.find((sub) => {
    if (studentId && sub.studentUid && sub.studentUid === studentId) return true;
    if (studentCode && sub.studentCode && sub.studentCode.trim().toUpperCase() === studentCode) {
      return true;
    }
    if (studentName && sub.studentName && sub.studentName.trim().toLowerCase() === studentName) {
      return true;
    }
    return false;
  });
}
