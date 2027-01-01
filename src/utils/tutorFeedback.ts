import { contextReading } from './readingContexts';

export type Feedback = { replyText: string; chinesePhrase: string; pinyinPhrase: string; vietnamesePhrase: string };
export type WritingRequest = { repeated?: boolean; word: string; reading?: string; level: number; focus: string; sentence: string };

export function sentenceIssue({word, sentence}: Pick<WritingRequest, 'word'|'sentence'>) {
  const text = sentence.replace(/\s+/g, '');
  if (!text.includes(word)) return 'Thử đặt một câu có từ ' + word + '.';
  if (!/\p{Script=Han}/u.test(text.replace(word, ''))) return 'Thêm người, hành động hoặc hoàn cảnh để tạo câu hoàn chỉnh.';
  if (sentence.length > 220) return 'Hãy rút gọn còn tối đa 220 ký tự.';
  return '';
}

// Only an explicit click sends a single sentence. Do not include the learner's
// identity, examples from their teacher, history, grades or missed words.
export async function getTutorFeedback(input: WritingRequest, headers: Record<string,string>, signal: AbortSignal) {
  const issue = sentenceIssue(input);
  if (issue) throw new Error(issue);
  if (!headers.Authorization) throw new Error('Đăng nhập bằng tài khoản có quyền dùng AI để nhận góp ý.');
  const response = await fetch('/api/binbin/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, signal, cache: 'no-store',
    body: JSON.stringify({ actionType: 'tutor', prompt: JSON.stringify({
      level: 'HSK ' + input.level, focus: input.focus, target: input.word, sentence: input.sentence.trim(),
      repeated: input.repeated || undefined,
      reading: contextReading(input.word, input.reading),
    }) }),
  });
  if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.');
  if (response.status === 403) throw new Error('Cần tài khoản giáo viên hoặc học viên đã vào lớp và phiên xác thực hợp lệ để nhận góp ý AI.');
  if (response.status === 429) throw new Error('Đã chạm giới hạn lượt hỏi. Bạn có thể xem câu mẫu hoặc thử lại sau.');
  if (!response.ok) throw new Error('AI đang bận. Câu của bạn vẫn còn ở đây, hãy thử lại sau.');
  const data = await response.json().catch(() => null);
  if (data?.fallback || ![data?.replyText, data?.chinesePhrase, data?.pinyinPhrase, data?.vietnamesePhrase]
    .every(value => typeof value === 'string' && value.trim() && value.length <= 2000) ||
    !/\p{Script=Han}/u.test(data.chinesePhrase)) throw new Error('AI chưa gửi đủ nhận xét và câu mẫu. Bạn có thể thử lại.');
  return data as Feedback;
}
