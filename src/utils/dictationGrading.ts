const IGNORED = /[\s，。！？、；：“”‘’,.!?;:"'()（）《》—…·]/gu;

export interface DictationCharResult {
  char: string;
  ok: boolean;
}

export interface DictationGrade {
  /** 0–100 */
  score: number;
  expected: DictationCharResult[];
}

/** Chấm chính tả theo LCS ký tự, bỏ qua dấu câu và khoảng trắng. */
export function gradeDictation(expectedText: string, typed: string): DictationGrade {
  const exp = Array.from(expectedText.replace(IGNORED, ''));
  const got = Array.from(typed.replace(IGNORED, ''));
  const n = exp.length;
  const m = got.length;
  if (n === 0) return { score: m === 0 ? 100 : 0, expected: [] };
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = exp[i] === got[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const okIdx = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (exp[i] === got[j]) {
      okIdx.add(i);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const lcs = okIdx.size;
  const score = Math.round((2 * lcs * 100) / (n + m));
  return { score, expected: exp.map((char, k) => ({ char, ok: okIdx.has(k) })) };
}
