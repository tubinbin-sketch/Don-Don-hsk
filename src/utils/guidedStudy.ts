import { getStudentSrsStorageKey } from './hskStudyHelpers';
import type { VocabSlide } from '../data/chineseData';

export const steps = ['Nhận diện', 'Nghe', 'Nói', 'Viết', 'Kiểm tra'];
const bookmark = () => 'dondon.round.v1.' + getStudentSrsStorageKey();
type CourseWord = Pick<VocabSlide, 'id' | 'hanzi' | 'meaning'>;

export function saveStep(word: CourseWord, step: number) {
  try {
    if (step >= steps.length) localStorage.removeItem(bookmark());
    else localStorage.setItem(bookmark(), JSON.stringify({ id: word.id, hanzi: word.hanzi, step }));
  } catch { /* A private tab can still finish the session. */ }
}

export function resumeStep(words: CourseWord[]) {
  try {
    const saved = JSON.parse(localStorage.getItem(bookmark()) || 'null');
    if (!saved || !Number.isInteger(saved.step) || !steps[saved.step]) return null;
    const index = words.findIndex(w => w.id === saved.id && w.hanzi === saved.hanzi);
    return index < 0 ? null : { index, step: saved.step as number };
  } catch { return null; }
}

// Distractors must not share an answer or repeat another reading of the target.
export function answerOptions(word: CourseWord, words: CourseWord[], field: 'hanzi' | 'meaning') {
  const pool = new Set<string>();
  for (const w of words) {
    if (w.hanzi !== word.hanzi && w.meaning !== word.meaning && w[field]?.trim()) pool.add(w[field]);
  }
  const options = [...pool];
  for (let i = 0; i < Math.min(2, options.length); i++) {
    const j = i + Math.floor(Math.random() * (options.length - i));
    [options[i], options[j]] = [options[j], options[i]];
  }
  const picks = options.slice(0, 2);
  picks.splice(Math.floor(Math.random() * (picks.length + 1)), 0, word[field]);
  return picks;
}
