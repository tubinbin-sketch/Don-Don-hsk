import type { TutorQuestion, TutorWord } from './tutorSession';

export type ReviewItem = {
  question: TutorQuestion;
  wrong: TutorWord | null;
  viaReading: boolean;
};

export function summarizeRound(questions: readonly TutorQuestion[], picks: readonly string[], readInstead: readonly number[]) {
  const readSet = new Set(readInstead);
  const listening = { correct: 0, total: 0 };
  const reading = { correct: 0, total: 0 };
  const review: ReviewItem[] = [];

  questions.forEach((question, i) => {
    const choice = question.choices.find(c => c.hanzi === picks[i]);
    if (!choice) return;
    const viaReading = question.mode === 'listen' && readSet.has(i);
    const bucket = question.mode === 'listen' && !viaReading ? listening : reading;
    const isCorrect = choice.hanzi === question.word.hanzi;
    bucket.total++;
    if (isCorrect) bucket.correct++;
    if (!isCorrect || viaReading) {
      review.push({ question, wrong: isCorrect ? null : choice, viaReading });
    }
  });
  return { listening, reading, review };
}
