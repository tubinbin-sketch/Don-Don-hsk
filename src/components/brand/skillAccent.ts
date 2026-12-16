/**
 * Màu nhấn theo kỹ năng. Mỗi kỹ năng ánh xạ vào một cặp tint có sẵn trong
 * index.css, nên tự đổi theo 3 chủ đề và chế độ tối mà không thêm mã màu thô.
 */
export type SkillKey = 'vocab' | 'write' | 'listen' | 'read' | 'grammar' | 'exam' | 'class';

/** Nav id → kỹ năng; mục không có trong bảng giữ màu chính như cũ. */
export const SKILL_BY_NAV_ID: Record<string, SkillKey> = {
  flashcard: 'vocab',
  dictionary: 'vocab',
  lesson: 'read',
  reading: 'read',
  literature: 'grammar',
  shadowing: 'listen',
  dictation: 'listen',
  practice: 'exam',
  tones: 'listen',
  hskk: 'listen',
  drills: 'exam',
  'teacher-exams': 'exam',
  homework: 'write',
  builder: 'write',
  classroom: 'class',
  leaderboard: 'class',
};

export const SKILL_BY_SECTION_ID: Record<string, SkillKey> = {
  'skill-vocab': 'vocab',
  'skill-listen-speak': 'listen',
  'skill-read': 'read',
  'skill-exam': 'exam',
  'classroom-group': 'class',
};

export function skillOfNav(id: string): SkillKey | undefined {
  return SKILL_BY_NAV_ID[id];
}
