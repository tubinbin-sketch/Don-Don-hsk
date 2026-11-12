/**
 * Danh sách model AI, theo thứ tự thử (model đầu lỗi thì thử model kế tiếp).
 *
 * Mặc định là các model đang được nhà cung cấp hỗ trợ tại thời điểm cập nhật
 * (11/2026). Khi một model bị ngừng, đổi biến môi trường là xong, không cần
 * sửa code:
 *   GEMINI_CHAT_MODELS / GEMINI_FAST_MODELS / GEMINI_MODELS
 *   ANTHROPIC_CHAT_MODELS / ANTHROPIC_FAST_MODELS / CLAUDE_MODELS
 * Mỗi biến là danh sách cách nhau bằng dấu phẩy và THAY cho danh sách mặc định.
 * Các biến một-model cũ (GEMINI_CHAT_MODEL, ANTHROPIC_MODEL…) vẫn dùng được và
 * được thử trước tiên.
 */
export type AiTask = 'chat' | 'fast';

export const DEFAULT_GEMINI_CHAT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];
export const DEFAULT_GEMINI_FAST_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
];
export const DEFAULT_ANTHROPIC_CHAT_MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5'];
export const DEFAULT_ANTHROPIC_FAST_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5'];

const MODEL_ID = /^[a-z0-9][a-z0-9._-]{1,80}$/i;

export function parseModelList(raw: string | undefined): string[] {
  return (raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => MODEL_ID.test(item));
}

function chain(singles: Array<string | undefined>, lists: Array<string | undefined>, defaults: string[]) {
  const preferred = singles.map((m) => m?.trim()).filter((m): m is string => Boolean(m && MODEL_ID.test(m)));
  const configured = lists.map(parseModelList).find((list) => list.length > 0);
  return Array.from(new Set([...preferred, ...(configured ?? defaults)]));
}

export function geminiModelChain(task: AiTask, env: NodeJS.ProcessEnv = process.env): string[] {
  return chain(
    [task === 'chat' ? env.GEMINI_CHAT_MODEL : env.GEMINI_FAST_MODEL, env.GEMINI_MODEL],
    [task === 'chat' ? env.GEMINI_CHAT_MODELS : env.GEMINI_FAST_MODELS, env.GEMINI_MODELS],
    task === 'chat' ? DEFAULT_GEMINI_CHAT_MODELS : DEFAULT_GEMINI_FAST_MODELS
  );
}

export function anthropicModelChain(task: AiTask, env: NodeJS.ProcessEnv = process.env): string[] {
  return chain(
    [task === 'chat' ? env.ANTHROPIC_CHAT_MODEL : env.ANTHROPIC_FAST_MODEL, env.ANTHROPIC_MODEL],
    [task === 'chat' ? env.ANTHROPIC_CHAT_MODELS : env.ANTHROPIC_FAST_MODELS, env.CLAUDE_MODELS],
    task === 'chat' ? DEFAULT_ANTHROPIC_CHAT_MODELS : DEFAULT_ANTHROPIC_FAST_MODELS
  );
}
