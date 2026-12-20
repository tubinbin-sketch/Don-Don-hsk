// Resolve only local, unambiguous patterns. Keep the original dictionary entry
// intact: a flashcard made from this word may later occur in another context.
export function contextualGloss(word: string, before: string, after: string): string | undefined {
  if (word === '或者') return 'hoặc';
  if (word !== '还是' && word !== '還是') return;
  if (before.includes('还是') || after.includes('还是')) return;
  if (/^(?:你们?|您|我们?|咱们)$/u.test(before) && /吧[。.!！]?$/u.test(after)) return 'nên … thì hơn';
  if (/^(?:[我你他她它]们?|您)$/u.test(before) && /^(?:不|没|很|在|喜欢|想|觉得)/u.test(after)) return 'vẫn';
  if (/不管|无论/u.test(before)) return 'hay';
  if (before && !/^(?:[我你他她它]们?|您)$/u.test(before) &&
      /\p{Script=Han}/u.test(after) && (/[?？]$/u.test(after) || /(?:喝|吃|去|坐|买|要|是|喜欢).+/u.test(before))) return 'hay';
}
