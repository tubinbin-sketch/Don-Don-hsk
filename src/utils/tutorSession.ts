import type { VocabSlide } from '../data/chineseData';
import type { SrsWordRecord } from './hskStudyHelpers';
import type { DrillMode, Recall } from './tutorProgress';
import { practiceKey } from './readingContexts';
import { deckHistory, skillReviews } from './tutorCoach';
import { summarizeRound } from './roundReview';
import { pinyinReadingKey } from './pinyinSyllables';
import { recordingFor } from './recordingCatalog';

export type TutorWord = Pick<VocabSlide, 'hanzi' | 'pinyin' | 'meaning' | 'exampleHanzi' | 'exampleMeaning' | 'hskLevel'> & { id?: string };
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

function sameReading(a: TutorWord, b: TutorWord) {
  return !!a.pinyin && !!b.pinyin && pinyinReadingKey(a.pinyin) === pinyinReadingKey(b.pinyin);
}

// Work from the current deck only. Never restore deleted words from old reviews.
export function makeSession(slides: TutorWord[], records: Record<string, SrsWordRecord>, history: Recall[],
  level: number, focus: string, random = Math.random, now = Date.now()): TutorQuestion[] {
  const quick = focus === 'quick-listen';
  const seen = new Set<string>();
  // Reading a prompt after revealing its spelling cannot clear an earlier listening error.
  const active = deckHistory(history, slides);
  const memory = skillReviews(quick ? active.filter(row => row.mode === 'listen') : active, now);
  // Rotate equally ranked prompts on devices without audio. This only breaks
  // ties, so reading cannot erase an outstanding listening mistake.
  const lastRead = new Map<string, number>();
  if (quick) {
    for (const row of active) {
      const id = practiceKey(row.word, row.reading);
      if (row.mode === 'meaning') lastRead.set(id, Math.max(row.at, lastRead.get(id) ?? 0));
    }
  }
  const srs = new Map(Object.values(records).filter(Boolean).map(row =>
    [row.hanzi + ':' + pinyinReadingKey(row.pinyin || ''), row]));
  const candidates = slides.flatMap(word => {
    const key = word.hanzi;
    if (!/^\p{Script=Han}{1,16}$/u.test(key) || !shortMeaning(word)) return [];
    const state = memory.get(practiceKey(key, word.pinyin));
    const recall = state?.last;
    const card = (word.id && records[word.id]) || srs.get(key + ':' + pinyinReadingKey(word.pinyin || ''))
      || srs.get(key + ':');
    const atLevel = Number(word.hskLevel?.match(/\d+/)?.[0]) === level;
    const due = !!card && card.nextReviewTimestamp > 0 && card.nextReviewTimestamp <= now;
    const mistake = card?.inMistakeBook || card?.rating === 'forgot' || card?.rating === 'again';
    const spaced = state && state.next <= now;
    const priority = recall?.missed ? 7 : state && !spaced ? 0
      : mistake ? 6 : due ? 5 : spaced ? 4 : atLevel ? 3 : 2;
    const repeat = recall?.missed || spaced ? recall?.mode : undefined;
    const errors = state?.last.missed ? state.errors : 0;
    const label = repeat && { listen: 'Luyện nghe', character: 'Chọn chữ', meaning: 'Chọn nghĩa' }[repeat];
    const reason = ['Củng cố từ vừa ôn', '', 'Từ trong bộ học',
      'Từ ở mức HSK ' + level, 'Đến lịch ôn cách quãng', 'Thẻ đã đến hạn ôn', 'Từ khó trong Flashcard',
      label + ' · ' + errors + ' lần nhầm'][priority];
    return [{ word, priority, reason, repeat, errors, at: state?.next ?? 0 }];
  });
  const sorted = candidates.sort((a, b) => b.priority - a.priority || b.errors - a.errors || a.at - b.at ||
    (lastRead.get(practiceKey(a.word.hanzi, a.word.pinyin)) ?? 0) - (lastRead.get(practiceKey(b.word.hanzi, b.word.pinyin)) ?? 0));
  // Use just the most urgent reading for prompts AND distractors. Otherwise
  // a duplicate whose gloss differs can make a choice have two correct answers.
  const unique = sorted.filter(({ word }) => {
    if (seen.has(word.hanzi)) return false;
    seen.add(word.hanzi);
    return true;
  });
  const round: TutorQuestion[] = [];
  for (const { word, reason, repeat } of unique) {
    const modes: DrillMode[] = focus === 'listening' ? ['listen', 'meaning', 'listen', 'character']
      : focus === 'reading' || focus === 'writing' ? ['character', 'meaning', 'character', 'listen'] : ['meaning', 'listen', 'character'];
    let mode = repeat ?? modes[round.length % modes.length];
    if (quick) mode = 'listen';
    else if (!repeat && mode === 'listen' && !recordingFor(word.hanzi, 'xiaoxiao', word.pinyin)) mode = 'meaning';
    const options = [word];
    const used = new Set(senses(word));
    for (const other of shuffled(unique.slice(0, 40), random)) {
      if (options.length === (quick ? 3 : 4)) break;
      if (mode === 'listen' && sameReading(word, other.word)) continue;
      if (options.some(choice => choice.hanzi === other.word.hanzi) || senses(other.word).some(s => used.has(s))) continue;
      options.push(other.word);
      senses(other.word).forEach(s => used.add(s));
    }
    if (options.length < 2) continue;
    round.push({ word, reason, mode, choices: shuffled(options, random) });
    if (round.length === (quick ? 3 : 5)) break;
  }
  return round;
}

export function answerMode(mode: DrillMode, heard: boolean, revealed: boolean): DrillMode | null {
  if (mode !== 'listen') return mode;
  if (revealed) return 'meaning';
  return heard ? 'listen' : null;
}

export function retryMisses(round: TutorQuestion[], choices: string[], random = Math.random, readInstead: number[] = []) {
  const { review } = summarizeRound(round, choices, readInstead);
  const retry = review.map(({question, viaReading}) => {
    const reason = viaReading ? 'Thử nghe lại' : 'Ôn lại câu vừa nhầm';
    const options = shuffled(question.choices, random);
    // Even an identity shuffle should not reward memorizing the old position.
    if (options.length > 1 && options.every((choice, i) => choice === question.choices[i])) {
      options.push(options.shift()!);
    }
    return { ...question, reason, choices: options };
  });
  return shuffled(retry, random);
}
