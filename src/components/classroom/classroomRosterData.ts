import { ClassStudentRecord } from '../../utils/chineseEngine';

export type ClassStudent = ClassStudentRecord;

export const STORAGE_KEY_STUDENTS = 'hanu_classroom_students_roster_v2';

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
