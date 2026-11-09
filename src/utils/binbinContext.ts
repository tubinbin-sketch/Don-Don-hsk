/**
 * Helpers for the 咚咚 assistant: one-tap questions about the word on screen,
 * and splitting a plain-text answer into prose and Chinese example sentences
 * (so each example gets its own listen button).
 */
import type { VocabSlide } from '../data/chineseData';
import type { BinBinActionType } from './chineseEngine';
import { getWordInsight } from './lessonInsights';

/** Characters learners commonly confuse with a similar-looking one. */
const LOOKALIKE: Record<string, string> = {
  暖: '爱', 狗: '句', 机: '几', 洗: '先', 换: '唤', 空: '穷', 调: '周', 花: '化', 园: '元',
  刻: '该', 愿: '原', 意: '音', 龙: '尤', 努: '怒', 交: '父', 通: '痛', 坚: '竖', 持: '待', 包: '抱',
  容: '客', 融: '隔', 贯: '惯', 明: '朋', 天: '夫', 照: '昭', 顾: '预', 考: '老', 试: '式', 旅: '族',
  行: '街', 聪: '总', 既: '即', 然: '燃', 咱: '自', 们: '门', 初: '衬', 中: '申', 力: '刀', 衣: '农',
  挺: '庭', 啡: '排', 咖: '加', 已: '己', 末: '未', 土: '士', 人: '入', 日: '目', 大: '太', 买: '卖',
};

export interface ContextSuggestion {
  id: string;
  label: string;
  action: BinBinActionType;
  prompt: string;
}

export function contextSuggestionsFor(slide: VocabSlide | null | undefined): ContextSuggestion[] {
  if (!slide?.hanzi) return [];
  const word = slide.hanzi;
  const insight = getWordInsight(slide);
  const partner = insight.synonyms[0]?.hanzi || insight.related[0]?.hanzi || insight.antonyms[0]?.hanzi;
  const chars = Array.from(word).filter((c) => /[㐀-鿿]/.test(c));
  const confusable = chars.find((c) => LOOKALIKE[c]);

  return [
    partner
      ? {
          id: 'ctx-distinguish',
          label: `Phân biệt ${word} và ${partner}`,
          action: 'distinguish',
          prompt: `Phân biệt “${word}” và “${partner}”: khác nhau ở nghĩa, cách dùng, kèm ví dụ.`,
        }
      : {
          id: 'ctx-distinguish',
          label: `Từ dễ nhầm với ${word}`,
          action: 'distinguish',
          prompt: `Phân biệt từ dễ nhầm với “${word}”`,
        },
    {
      id: 'ctx-sentences',
      label: `Đặt 3 câu với ${word}`,
      action: 'chat',
      prompt: `Đặt 3 câu ví dụ với “${word}”, mỗi câu một dòng: chữ Hán, pinyin trong ngoặc, rồi nghĩa tiếng Việt.`,
    },
    confusable
      ? {
          id: 'ctx-mnemonic',
          label: `Mẹo nhớ chữ ${confusable} không nhầm với ${LOOKALIKE[confusable]}`,
          action: 'mnemonic',
          prompt: `Mẹo nhớ chữ “${confusable}” để không nhầm với “${LOOKALIKE[confusable]}”.`,
        }
      : {
          id: 'ctx-mnemonic',
          label: `Mẹo nhớ chữ ${word}`,
          action: 'mnemonic',
          prompt: `Giải thích mẹo nhớ chiết tự cho từ “${word}”`,
        },
  ];
}

/* -------------------------------------------------------------------------- */
/* Splitting an answer into text and examples                                  */
/* -------------------------------------------------------------------------- */

export type ReplySegment =
  | { kind: 'text'; text: string }
  | { kind: 'example'; hanzi: string; pinyin: string; meaning: string };

const HANZI = /[㐀-鿿]/;
const CJK_RUN = /[㐀-鿿，。！？、；：“”‘’（）《》…·\s]/;
const PINYIN_ONLY_MARKS = /[āēīōūǎěǐǒǔǖǘǚǜü]/i;
const VIETNAMESE_ONLY = /[ăâêôơưđảãạẻẽẹỉĩịỏõọủũụỷỹỵằẳẵặầẩẫậềểễệồổỗộờởỡợừửữự]/i;

export function looksLikePinyin(text: string): boolean {
  const t = text.trim().replace(/^[(（]|[)）]$/g, '');
  if (!t || HANZI.test(t) || VIETNAMESE_ONLY.test(t)) return false;
  if (!/^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü\s'’,.!?;:-]+$/.test(t)) return false;
  return PINYIN_ONLY_MARKS.test(t) || /^[a-z\s']+$/i.test(t);
}

const stripBullet = (line: string) => line.replace(/^\s*(?:[-•*·]|\d+[.)、:]|[①-⑩])\s*/, '');
const stripQuotes = (s: string) => s.trim().replace(/^[“"'‘「]+|[”"'’」]+$/g, '').trim();

/** Leading run of Chinese text, if the line starts with one (≥ 2 characters). */
function leadingChinese(line: string): { hanzi: string; rest: string } | null {
  const body = stripBullet(line);
  if (!HANZI.test(body.charAt(0)) && !/^[“"「]/.test(body)) return null;
  let i = 0;
  while (i < body.length && (CJK_RUN.test(body[i]) || /[“"「」]/.test(body[i]))) i++;
  const hanzi = stripQuotes(body.slice(0, i)).trim();
  const count = Array.from(hanzi).filter((c) => HANZI.test(c)).length;
  if (count < 2) return null;
  return { hanzi, rest: body.slice(i).trim() };
}

export function splitReplyIntoSegments(text: string): ReplySegment[] {
  const lines = (text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const out: ReplySegment[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lead = leadingChinese(lines[i]);
    if (!lead) {
      out.push({ kind: 'text', text: lines[i] });
      continue;
    }
    let pinyin = '';
    let meaning = '';
    let rest = lead.rest;
    const paren = rest.match(/^[(（]([^)）]+)[)）]\s*/);
    if (paren && looksLikePinyin(paren[1])) {
      pinyin = paren[1].trim();
      rest = rest.slice(paren[0].length);
    } else {
      const sep = rest.match(/^[|｜/]\s*([^|｜/]+?)\s*[|｜/]\s*/);
      if (sep && looksLikePinyin(sep[1])) {
        pinyin = sep[1].trim();
        rest = rest.slice(sep[0].length);
      }
    }
    meaning = stripQuotes(rest.replace(/^[-–—:：=→|｜]+\s*/, ''));
    // Pinyin / meaning on the following lines.
    if (!pinyin && lines[i + 1] && looksLikePinyin(stripBullet(lines[i + 1]))) {
      pinyin = stripBullet(lines[i + 1]).replace(/^[(（]|[)）]$/g, '').trim();
      i += 1;
    }
    if (!meaning && lines[i + 1] && !leadingChinese(lines[i + 1]) && !looksLikePinyin(lines[i + 1]) && lines[i + 1].length <= 160 && pinyin) {
      meaning = stripQuotes(stripBullet(lines[i + 1]).replace(/^[-–—:：=→]+\s*/, ''));
      i += 1;
    }
    out.push({ kind: 'example', hanzi: lead.hanzi, pinyin, meaning });
  }
  return out;
}
