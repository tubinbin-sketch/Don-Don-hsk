import type { VocabSlide } from '../data/chineseData';
import type { SrsWordRecord } from './hskStudyHelpers';
import type { DrillMode, Recall } from './tutorProgress';
import { recordingFor } from './recordingCatalog';

export type TutorWord = Pick<VocabSlide, 'hanzi' | 'pinyin' | 'meaning' | 'exampleHanzi' | 'exampleMeaning' | 'hskLevel'>;
export type TutorQuestion = { word: TutorWord; choices: TutorWord[]; mode: DrillMode; reason: string };
export const shortMeaning = (word: TutorWord) => word.meaning.split(/[;；]/)[0].trim();

function senses(word: TutorWord) {
  return word.meaning.toLocaleLowerCase('vi').split(/[;,/；]/).map(x => x.trim()).filter(Boolean);
}
function shuffled<T>(items: T[], random: () => number) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Work from the current deck only. Never restore deleted words from old reviews.
export function makeSession(slides: TutorWord[], records: Record<string, SrsWordRecord>, history: Recall[],
  level: number, focus: string, random = Math.random, now = Date.now()): TutorQuestion[] {
  const seen = new Set<string>();
  const last = new Map(history.map(row => [row.word, row]));
  const srs = new Map(Object.values(records).filter(Boolean).map(row => [row.hanzi, row]));
  const candidates = slides.flatMap(word => {
    const key = word.hanzi;
    if (!/^\p{Script=Han}{1,16}$/u.test(key) || seen.has(key) || !shortMeaning(word)) return [];
    seen.add(key);
    const recall = last.get(key);
    const card = srs.get(key);
    const atLevel = Number(word.hskLevel?.match(/\d+/)?.[0]) === level;
    const due = !!card && card.nextReviewTimestamp > 0 && card.nextReviewTimestamp <= now;
    const mistake = card?.inMistakeBook || card?.rating === 'forgot' || card?.rating === 'again';
    const priority = recall?.missed ? 6 : recall && now - recall.at < 86400000 ? 0
      : mistake ? 5 : due ? 4 : atLevel && !recall ? 3 : !recall ? 2 : 1;
    const reason = ['Củng cố từ vừa ôn', 'Ôn lại sau một ngày', 'Từ trong bộ học',
      'Từ ở mức HSK ' + level, 'Thẻ đã đến hạn ôn', 'Từ khó trong Flashcard', 'Bạn đã nhầm từ này lần trước'][priority];
    return [{ word, priority, reason, at: recall?.at ?? 0 }];
  });
  const sorted = candidates.sort((a, b) => b.priority - a.priority || a.at - b.at);
  const round: TutorQuestion[] = [];
  for (const { word, reason } of sorted) {
    const options = [word];
    const used = new Set(senses(word));
    for (const other of shuffled(sorted.slice(0, 40), random)) {
      if (options.length === 4) break;
      if (other.word.hanzi === word.hanzi || senses(other.word).some(s => used.has(s))) continue;
      options.push(other.word);
      senses(other.word).forEach(s => used.add(s));
    }
    if (options.length < 2) continue;
    const modes: DrillMode[] = focus === 'listening' ? ['listen', 'meaning', 'listen', 'character']
      : focus === 'writing' ? ['character', 'meaning', 'character', 'listen'] : ['meaning', 'listen', 'character'];
    let mode = modes[round.length % modes.length];
    if (mode === 'listen' && !recordingFor(word.hanzi, 'xiaoxiao')) mode = 'meaning';
    round.push({ word, reason, mode, choices: shuffled(options, random) });
    if (round.length === 5) break;
  }
  return round;
}

export function retryMisses(round: TutorQuestion[], choices: string[], random = Math.random) {
  return shuffled(round.filter(({word}, i) => choices[i] !== word.hanzi), random)
    .map(q => ({ ...q, reason: 'Ôn lại câu vừa nhầm', choices: shuffled(q.choices, random) }));
}
