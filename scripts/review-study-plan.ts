// Optional editorial check. The only input is this fixed synthetic exercise.
// No learner data, application source, environment values or raw error logs.
import { getGeminiClient, callGeminiModel, sanitizeAiOutputObject, parseModelJson } from '../server/services/geminiAiService';

async function review() {
  const client = getGeminiClient();
  if (!client) return console.log('HSK-QA unavailable');
  const { response, model } = await callGeminiModel(client, 'chat', {
    contents: 'Bạn là trợ giảng cho người Việt học tiếng Trung. Hãy góp ý cụ thể cho lịch học HSK 2 trong 15 phút gồm ôn từ, nghe hội thoại và vận dụng. Chia số phút cụ thể, gợi ý khi chỉ còn một phút và cách chọn bài cho người hay sai phần nghe. Kiểm tra cách đọc 行 và 乐 trong 我去银行。 và 我喜欢听音乐。 Cho pinyin và nghĩa Việt hai câu. Chỉ trả JSON gồm ba chuỗi plan, lastMinute, reading. Mỗi chuỗi tối đa 200 ký tự, không dùng Markdown.',
    config: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 1600 },
  });
  const fields = sanitizeAiOutputObject(parseModelJson<Record<string, unknown>>(response.text, {}));
  for (const name of ['plan', 'lastMinute', 'reading']) {
    const field = fields[name];
    if (typeof field === 'string') console.log('HSK-QA', model, name, field.replace(/[\u0000-\u001f]/g, ' ').slice(0, 240));
  }
}

review().catch(() => console.log('HSK-QA unavailable'));
