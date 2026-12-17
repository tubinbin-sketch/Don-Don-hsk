import { PICTURE_TOPICS } from '../../data/pictureWords';
import { pictureRound } from '../../utils/pictureQuiz';
import { objects } from './collection';

export type ModelWord = (typeof objects)[number];
const byWord = new Map(objects.map(card => [card.word, card]));
const topics = PICTURE_TOPICS.map(({ name, cards }) => ({
  name,
  cards: cards.flatMap(card => byWord.get(card.word) ?? []),
}));

export function modelRound(opening: ModelWord, retry?: ModelWord[]) {
  const topic = topics.find(group => group.cards.includes(opening));
  const { name, cards } = topic && topic.cards.length > 5
    ? topic : { name: 'Nhiều chủ đề', cards: objects };
  // The learner just saw the opening word and its pronunciation. Test other words.
  const questions = pictureRound(cards, retry ?? cards.filter(card => card !== opening))
    .map(({ answer, choices }) => ({ answer: byWord.get(answer.word)!, choices }));
  return { name, questions };
}
