// Keep the quick reader off quizzes, assignments, personal data and pages
// with their own character selection (reading and shadowing).
const studyPages = new Set(['/hoc', '/flashcard', '/van-hoc', '/viet-chu', '/luyen-viet', '/chinh-ta']);

export function offersSelectionLookup(path: string, search: string) {
  const route = path.replace(/\/+$/, '') || '/';
  return studyPages.has(route) || (route === '/' && new URLSearchParams(search).has('tranh'));
}

/** A short headword or phrase in one run of Han text, never an entire paragraph. */
export function selectedHanzi(value: string): string | null {
  const text = value.trim().replace(/[。！？、，,.!?]$/u, '').replace(/[ \t\u3000]+/gu, '');
  return /^\p{Script=Han}{1,12}$/u.test(text) ? text : null;
}
