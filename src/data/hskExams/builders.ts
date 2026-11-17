import type {
  HskChoiceQuestion,
  HskJudgeQuestion,
  HskOption,
  HskOrderQuestion,
  HskPictureKey,
  HskSkill,
  HskTypingQuestion,
} from '../../utils/hskExam';

/** Phương án chữ: 'A|今天|jīntiān'. */
export function textOptions(...items: string[]): HskOption[] {
  return items.map((raw) => {
    const [id, zh, pinyin] = raw.split('|');
    return { id, zh, pinyin };
  });
}

/** Phương án hình: pics('plane', 'tea', 'milk') → A, B, C. */
export function pics(...keys: HskPictureKey[]): HskOption[] {
  return keys.map((picture, i) => ({ id: String.fromCharCode(65 + i), picture }));
}

export function judge(
  id: string,
  skill: HskSkill,
  fields: Omit<HskJudgeQuestion, 'id' | 'skill' | 'kind'>
): HskJudgeQuestion {
  return { id, skill, kind: 'judge', ...fields };
}

export function choice(
  id: string,
  skill: HskSkill,
  fields: Omit<HskChoiceQuestion, 'id' | 'skill' | 'kind'>
): HskChoiceQuestion {
  return { id, skill, kind: 'choice', ...fields };
}

export function order(id: string, tokens: string[], answers: string[], explanationVi: string): HskOrderQuestion {
  return { id, skill: 'writing', kind: 'order', tokens, answers, explanationVi };
}

export function typing(
  id: string,
  stemPinyin: string,
  answers: string[],
  explanationVi: string,
  stemZh?: string
): HskTypingQuestion {
  return { id, skill: 'writing', kind: 'typing', stemPinyin, stemZh, answers, explanationVi };
}
