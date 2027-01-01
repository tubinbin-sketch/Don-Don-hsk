export function sentenceHint(word: string, input: string) {
  const compact = (text: string) => text.normalize('NFKC').replace(/\s/g, '');
  const sentence = compact(input);
  const target = compact(word);
  if (!sentence) return 'Thử thêm chủ ngữ hoặc thời gian vào câu.';
  if (!sentence.includes(target)) return 'Hãy dùng từ “' + word + '” trong câu.';
  if (!/\p{Script=Han}/u.test(sentence.replaceAll(target, ''))) return 'Thêm chữ Hán khác để tạo thành câu.';
  return '';
}
