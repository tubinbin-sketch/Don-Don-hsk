import { parseVideoUrl, type VideoPlatform } from './videoLinks';

export type TextIntent = 'word' | 'sentence';
export type LookupIntent =
  | { kind: TextIntent | 'paragraph' }
  | { kind: 'video'; platform: VideoPlatform }
  | { kind: 'invalid'; message: string };

// The translation endpoint accepts 260 characters. Longer passages stay local.
export const SENTENCE_LIMIT = 260;

export function lookupIntent(input: string, preference?: TextIntent): LookupIntent {
  const text = input.trim();
  // Share messages often start with a complete Chinese sentence. Handle the link first.
  // The standalone player also accepts 11-character IDs, which can be ordinary pinyin here.
  if (text.includes('/') || /\b(?:www\.|[\w-]+\.(?:com|be)\b)/i.test(text)) {
    const video = parseVideoUrl(text);
    if (video) return { kind: 'video', platform: video.platform };
  }
  if (/(?:[a-z][\w+.-]*:\/\/|\bwww\.|\b[\w-]+\.(?:com|be)\b|^\/\/)/i.test(text)) {
    return { kind: 'invalid', message: 'Hãy dán liên kết đến một video YouTube, bài Douyin hoặc Xiaohongshu.' };
  }
  const chars = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  if (text.length > SENTENCE_LIMIT) {
    if (chars) return { kind: 'paragraph' };
    return { kind: 'invalid', message: 'Mỗi lần dịch tối đa 260 ký tự. Hãy chia đoạn tiếng Việt thành các câu ngắn hơn.' };
  }
  if (preference) return { kind: preference };
  if (/[。！？；!?\n]|\.$/u.test(text)) return { kind: 'sentence' };
  if (chars) {
    // Match common standalone questions only: 干吗 and 动不动 are dictionary entries.
    const shortQuestion = /^(?:([好对對是行去来來忙累冷热熱饿餓疼懂会會能要吃喝看买買贵貴快慢难難])(?:[吗嗎]|不\1)|有没有|有沒有)$/u;
    if (shortQuestion.test(text)) return { kind: 'sentence' };
    const sentence = chars >= 5 || (chars >= 3 && (/^(?:我|你|他|她|咱)(?:想|要|爱|愛|是|有|去|在|会|喜|很|吃|喝|学|學|叫|不)/u.test(text)
      || /[吗嗎呢吧了]$/u.test(text) || /[，,]/u.test(text)));
    return { kind: sentence ? 'sentence' : 'word' };
  }
  const words = text.split(/\s+/);
  const sentence = !/[a-zü][1-5]/i.test(text) && (words.length >= 4 ||
    (words.length >= 3 && /^(?:tôi|mình|bạn|em|anh|chị|chúng|họ|hãy|đừng)\s/iu.test(text)));
  return { kind: sentence ? 'sentence' : 'word' };
}

/** Keep share tokens, pasted paragraphs and translations out of the URL. */
export function lookupDestination(input: string) {
  const query = input.trim();
  if (query && lookupIntent(query).kind !== 'word') {
    return { path: '/tu-dien', state: { lookup: query } };
  }
  return { path: query ? '/tu-dien?q=' + encodeURIComponent(query) : '/tu-dien' };
}
