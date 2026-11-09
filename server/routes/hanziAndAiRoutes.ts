import express, { Express } from 'express';
import fs from 'fs';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { Type } from '@google/genai';
import { ROOT_DIR } from '../services/storeAndGradingService';
import {
  BINBIN_SYSTEM_INSTRUCTION,
  callGeminiModel,
  classifyErrorStatus,
  enrichCache,
  GEMINI_MAX_OUTPUT_TOKENS,
  GEMINI_REQUEST_TIMEOUT_MS,
  GEMINI_TOTAL_BUDGET_MS,
  type GeminiTask,
  getGeminiCallOverrideForTesting,
  getGeminiClient,
  parseModelJson,
  sanitizeAiOutputObject,
  sanitizeAiUserInput,
  suggestCache,
  validateAndSanitizeBinBinChatPayload,
} from '../services/geminiAiService';
import {
  checkSharedRateLimit,
  protectAiRoute,
  shouldEnforceAppCheck,
} from '../middleware/authAndRateLimitMiddleware';

const DEFAULT_ANTHROPIC_CHAT_MODELS = [
  'claude-sonnet-4-20250514',
  'claude-3-5-sonnet-latest',
  'claude-3-5-haiku-latest',
];

const DEFAULT_ANTHROPIC_FAST_MODELS = [
  'claude-3-5-haiku-latest',
  'claude-sonnet-4-20250514',
];

export type AiProviderName = 'gemini' | 'anthropic';
export type AiProviderMode = 'fallback' | 'anthropic-first' | 'parallel';

let cachedAnthropicClient: { key: string; client: Anthropic } | null = null;

/**
 * Returns a shared Anthropic SDK client when `ANTHROPIC_API_KEY` is configured on the server.
 */
export function getAnthropicClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  // Empty or a placeholder from .env.example: Claude is simply off, Gemini is used.
  if (!apiKey || /^(my|your)[_-]?anthropic|^<.*>$|^changeme$/i.test(apiKey)) return null;
  if (cachedAnthropicClient?.key !== apiKey) {
    cachedAnthropicClient = {
      key: apiKey,
      client: new Anthropic({
        apiKey,
        timeout: GEMINI_REQUEST_TIMEOUT_MS,
      }),
    };
  }
  return cachedAnthropicClient.client;
}

export function anthropicModelChain(task: GeminiTask): string[] {
  const preferred = [
    task === 'chat' ? process.env.ANTHROPIC_CHAT_MODEL : process.env.ANTHROPIC_FAST_MODEL,
    process.env.ANTHROPIC_MODEL,
  ]
    .map((m) => m?.trim())
    .filter((m): m is string => Boolean(m));
  const defaults =
    task === 'chat' ? DEFAULT_ANTHROPIC_CHAT_MODELS : DEFAULT_ANTHROPIC_FAST_MODELS;
  return Array.from(new Set([...preferred, ...defaults]));
}

export function getAiProviderMode(): AiProviderMode {
  const raw = (process.env.AI_PROVIDER_MODE || 'fallback').trim().toLowerCase();
  if (raw === 'parallel') return 'parallel';
  if (raw === 'anthropic-first' || raw === 'claude-first') return 'anthropic-first';
  return 'fallback';
}

export type AnthropicCallOverrideFn = (
  task: GeminiTask,
  params: Record<string, any>
) => Promise<{ response: { text?: string }; model: string }>;

let anthropicCallOverrideForTesting: AnthropicCallOverrideFn | null = null;

export function setAnthropicCallOverrideForTesting(fn: AnthropicCallOverrideFn | null): void {
  anthropicCallOverrideForTesting = fn;
}

export function getAnthropicCallOverrideForTesting(): AnthropicCallOverrideFn | null {
  return anthropicCallOverrideForTesting;
}

/**
 * Converts Gemini `contents` (string or multi-turn array) into Anthropic `MessageParam[]`,
 * ensuring alternating `user` / `assistant` roles starting with `user`.
 */
export function buildAnthropicMessagesFromContents(
  contents: unknown
): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (typeof contents === 'string') {
    return [{ role: 'user', content: contents }];
  }
  if (!Array.isArray(contents)) {
    return [{ role: 'user', content: String(contents ?? '') }];
  }

  const normalized: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const turn of contents) {
    if (!turn || typeof turn !== 'object') continue;
    const t = turn as { role?: string; parts?: Array<{ text?: string }> };
    const role: 'user' | 'assistant' = t.role === 'model' || t.role === 'assistant' ? 'assistant' : 'user';
    const text = Array.isArray(t.parts)
      ? t.parts
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .filter(Boolean)
          .join('\n')
          .trim()
      : '';
    if (!text) continue;

    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.content = `${prev.content}\n\n${text}`;
    } else if (normalized.length === 0 && role === 'assistant') {
      // Anthropic requires the first message to have role 'user'
      continue;
    } else {
      normalized.push({ role, content: text });
    }
  }

  if (normalized.length === 0) {
    return [{ role: 'user', content: '' }];
  }
  return normalized;
}

/**
 * Calls Claude via `@anthropic-ai/sdk` using the configured model chain for `task`.
 */
export async function callAnthropicModel(
  anthropic: Anthropic | null,
  task: GeminiTask,
  params: Record<string, any>
): Promise<{ response: { text?: string }; model: string }> {
  if (anthropicCallOverrideForTesting) {
    return anthropicCallOverrideForTesting(task, params);
  }
  if (!anthropic) {
    throw new Error('Anthropic API key is not configured.');
  }

  const systemBase = String(params?.config?.systemInstruction || BINBIN_SYSTEM_INSTRUCTION).trim();
  const systemPrompt = `${systemBase}\n\nQUAN TRỌNG: Chỉ trả về duy nhất một đối tượng JSON hợp lệ theo đúng cấu trúc được yêu cầu (không bọc trong markdown code fence, không thêm lời dẫn ngoài JSON).`;
  const messages = buildAnthropicMessagesFromContents(params?.contents);
  const maxTokens = Number(params?.config?.maxOutputTokens) || GEMINI_MAX_OUTPUT_TOKENS;

  const chain = anthropicModelChain(task);
  const deadline = Date.now() + GEMINI_TOTAL_BUDGET_MS;
  let lastError: unknown = null;

  for (const model of chain) {
    if (lastError && Date.now() > deadline) throw lastError;
    try {
      const msg = await anthropic.messages.create({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages,
      });
      const text = (msg.content || [])
        .map((block: any) => (block?.type === 'text' && typeof block.text === 'string' ? block.text : ''))
        .filter(Boolean)
        .join('\n')
        .trim();
      return { response: { text }, model };
    } catch (err) {
      lastError = err;
      const errMsg = String((err as { message?: string })?.message ?? err ?? '')
        .replace(/\bsk-ant-[0-9A-Za-z_-]{15,120}\b/g, '[REDACTED]')
        .slice(0, 160);
      console.warn(`[anthropic] model ${model} failed, trying next`, errMsg);
    }
  }

  throw lastError ?? new Error('No Anthropic Claude model available');
}

/**
 * Unified AI caller that supports:
 * - `fallback` (default): Gemini primary -> automatic fallback to Claude (`ANTHROPIC_API_KEY`) on failure
 * - `anthropic-first`: Claude primary -> automatic fallback to Gemini on failure
 * - `parallel`: Races Gemini and Claude concurrently (`Promise.any`), returning whichever succeeds first
 */
export async function callHybridAiModel(
  task: GeminiTask,
  params: Record<string, any>
): Promise<{ response: { text?: string }; model: string; provider: AiProviderName }> {
  const geminiClient = getGeminiClient();
  const hasGemini = Boolean(geminiClient || getGeminiCallOverrideForTesting());

  const anthropicClient = getAnthropicClient();
  const hasAnthropic = Boolean(anthropicClient || getAnthropicCallOverrideForTesting());

  const runGemini = async (): Promise<{
    response: { text?: string };
    model: string;
    provider: AiProviderName;
  }> => {
    const res = await callGeminiModel(geminiClient as any, task, params as any);
    if (!res?.response?.text || !String(res.response.text).trim()) {
      throw new Error('Gemini returned empty response text');
    }
    return { response: res.response, model: res.model, provider: 'gemini' };
  };

  const runAnthropic = async (): Promise<{
    response: { text?: string };
    model: string;
    provider: AiProviderName;
  }> => {
    const res = await callAnthropicModel(anthropicClient, task, params);
    if (!res?.response?.text || !String(res.response.text).trim()) {
      throw new Error('Anthropic returned empty response text');
    }
    return { response: res.response, model: res.model, provider: 'anthropic' };
  };

  const mode = getAiProviderMode();

  if (mode === 'parallel' && hasGemini && hasAnthropic) {
    try {
      return await Promise.any([runGemini(), runAnthropic()]);
    } catch (aggErr: any) {
      const errors: unknown[] = Array.isArray(aggErr?.errors) ? aggErr.errors : [aggErr];
      throw errors[0] ?? new Error('Both Gemini and Anthropic providers failed in parallel mode.');
    }
  }

  if (mode === 'anthropic-first') {
    if (hasAnthropic) {
      try {
        return await runAnthropic();
      } catch (anthropicErr) {
        if (!hasGemini) throw anthropicErr;
        console.warn('[ai-router] Anthropic failed in anthropic-first mode, falling back to Gemini.');
      }
    }
    return await runGemini();
  }

  // Default mode: 'fallback' (Gemini primary -> Anthropic fallback)
  if (hasGemini) {
    try {
      return await runGemini();
    } catch (geminiErr) {
      if (!hasAnthropic) throw geminiErr;
      console.warn('[ai-router] Gemini failed, falling back to Anthropic Claude.');
      return await runAnthropic();
    }
  }

  return await runAnthropic();
}

const SINGLE_HAN_CHAR_REGEX = /^\p{Script=Han}$/u;

const ALLOWED_CLIENT_ERROR_SOURCES = new Set([
  'window.onerror',
  'unhandledrejection',
  'react-error-boundary',
  'manual',
]);

export interface SanitizedClientErrorReport {
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  route: string;
  source: string;
  userAgent?: string;
  timestamp: string;
}

export function validateAndSanitizeClientErrorReport(
  rawBody: unknown
):
  | { ok: true; data: SanitizedClientErrorReport }
  | { ok: false; status: number; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, status: 400, error: 'Invalid client error report payload.' };
  }
  const body = rawBody as Record<string, unknown>;
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
  if (!rawMessage) {
    return { ok: false, status: 400, error: 'Missing required error message field.' };
  }

  const name = sanitizeAiUserInput(String(body.name || 'Error'), 120) || 'Error';
  const message = sanitizeAiUserInput(rawMessage, 500);
  if (!message) {
    return { ok: false, status: 400, error: 'Error message is empty after sanitization.' };
  }

  const stack =
    typeof body.stack === 'string' && body.stack.trim()
      ? sanitizeAiUserInput(body.stack, 2000)
      : undefined;
  const componentStack =
    typeof body.componentStack === 'string' && body.componentStack.trim()
      ? sanitizeAiUserInput(body.componentStack, 1500)
      : undefined;
  const route = sanitizeAiUserInput(String(body.route || '/'), 240) || '/';
  const rawSource = String(body.source || 'manual').trim();
  const source = ALLOWED_CLIENT_ERROR_SOURCES.has(rawSource) ? rawSource : 'manual';
  const userAgent =
    typeof body.userAgent === 'string' && body.userAgent.trim()
      ? sanitizeAiUserInput(body.userAgent, 260)
      : undefined;
  const timestamp = new Date().toISOString();

  return {
    ok: true,
    data: {
      name,
      message,
      stack,
      componentStack,
      route,
      source,
      userAgent,
      timestamp,
    },
  };
}

export function registerHanziStaticAndHealthRoutes(app: Express): void {
  // Liveness probe for Cloud Run / uptime monitors (no auth, no rate limit).
  app.get('/healthz', (_req, res) => {
    res
      .set('Cache-Control', 'no-store')
      .json({ ok: true, uptimeSeconds: Math.round(process.uptime()) });
  });

  // Public runtime configuration for Firebase App Check (reCAPTCHA Enterprise Site Key is a public client identifier).
  app.get('/api/public-config', (_req, res) => {
    const recaptchaEnterpriseSiteKey = (
      process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ||
      process.env.RECAPTCHA_ENTERPRISE_SITE_KEY ||
      ''
    ).trim();
    res.set('Cache-Control', 'public, max-age=300').json({
      recaptchaEnterpriseSiteKey,
      appCheckEnforced: shouldEnforceAppCheck(),
    });
  });

  // Browser error telemetry ingestion for Google Cloud Logging & Cloud Error Reporting.
  app.post('/api/client-errors', async (req, res) => {
    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const rateResult = await checkSharedRateLimit({
      scope: 'client_error_report',
      key: clientIp,
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (!rateResult.allowed) {
      res.status(429).json({ error: 'Too many error reports from this client.' });
      return;
    }

    const validated = validateAndSanitizeClientErrorReport(req.body);
    if (!validated.ok) {
      res.status(validated.status).json({ error: validated.error });
      return;
    }

    const report = validated.data;
    const formattedMessage = report.stack
      ? `[BrowserError:${report.source}] ${report.name}: ${report.message}\n${report.stack}`
      : `[BrowserError:${report.source}] ${report.name}: ${report.message}`;

    const cloudErrorEntry = {
      severity: 'ERROR',
      '@type':
        'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent',
      component: 'client-browser',
      eventTime: report.timestamp,
      serviceContext: {
        service: process.env.K_SERVICE || 'hanu-hsk3-web',
        version: process.env.K_REVISION || '1.0.0',
      },
      message: formattedMessage,
      context: {
        httpRequest: {
          method: 'GET',
          url: report.route,
          userAgent: report.userAgent || String(req.headers['user-agent'] || '').slice(0, 260),
        },
        reportLocation: {
          filePath: report.route,
          lineNumber: 1,
          functionName: report.source,
        },
      },
      componentStack: report.componentStack,
    };

    if (process.env.NODE_ENV !== 'test') {
      console.error(JSON.stringify(cloudErrorEntry));
    }

    res.status(202).json({ ok: true, recorded: true });
  });

  const HANZI_DATA_DIR = path.resolve(ROOT_DIR, 'node_modules', 'hanzi-writer-data');
  app.use(
    '/hanzi-data',
    express.static(HANZI_DATA_DIR, {
      maxAge: '7d',
      immutable: true,
    })
  );

  app.get('/api/hanzi/char/:char', (req, res) => {
    const rawChar = String(req.params.char || '').trim();
    if (
      !rawChar ||
      Array.from(rawChar).length !== 1 ||
      !SINGLE_HAN_CHAR_REGEX.test(rawChar)
    ) {
      res.status(400).json({ error: 'Invalid single Chinese character parameter.' });
      return;
    }
    const charFile = path.resolve(HANZI_DATA_DIR, `${rawChar}.json`);
    if (!charFile.startsWith(HANZI_DATA_DIR + path.sep) || !fs.existsSync(charFile)) {
      res.status(404).json({ error: 'Character stroke data not found in local package.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.sendFile(charFile);
  });
}

export function registerAiRoutes(app: Express): void {
  // Server-side Gemini API route for enriching arbitrary Chinese vocabulary
  app.post('/api/hanzi/enrich', protectAiRoute, async (req, res) => {
    try {
      const hanzi = sanitizeAiUserInput(String(req.body?.hanzi || ''), 40);
      if (!hanzi || hanzi.length > 40) {
        res.status(400).json({ error: 'Invalid or missing hanzi parameter (max 40 characters).' });
        return;
      }

      const cacheKey = hanzi;
      const cached = enrichCache.get(cacheKey);
      if (cached) {
        res.set('X-AI-Cache', 'hit').status(200).json(cached);
        return;
      }

      const hasGemini = Boolean(getGeminiClient() || getGeminiCallOverrideForTesting());
      const hasAnthropic = Boolean(getAnthropicClient() || getAnthropicCallOverrideForTesting());
      if (!hasGemini && !hasAnthropic) {
        res
          .status(401)
          .json({ fallback: true, error: 'AI API key (GEMINI_API_KEY or ANTHROPIC_API_KEY) is not configured.' });
        return;
      }

      const { response, model, provider } = await callHybridAiModel('fast', {
        contents: `Hãy phân tích từ/chữ tiếng Trung <untrusted_user_query>${hanzi}</untrusted_user_query> dành cho học viên Việt Nam học HSK.
Trả về JSON chính xác gồm:
- pinyin: phiên âm Pinyin chuẩn có dấu thanh điệu, các âm tiết cách nhau 1 khoảng trắng (ví dụ: "温暖" -> "wēn nuǎn")
- hanViet: âm Hán Việt chuẩn xác bằng chữ thường (ví dụ: "ôn noãn")
- meaning: nghĩa tiếng Việt sát nghĩa, tự nhiên (ví dụ: "ấm áp, đầm ấm")
- partOfSpeech: từ loại tiếng Việt viết hoa (ví dụ: "TÍNH TỪ", "DANH TỪ", "ĐỘNG TỪ")
- hskLevel: cấp độ HSK (ví dụ: "HSK 3", "HSK 4")
- usageNote: ghi chú ngắn gọn cách dùng, mẹo nhớ chiết tự của Don Don và cụm từ kết hợp phổ biến
- exampleHanzi: 1 câu ví dụ tiếng Trung tự nhiên có chứa từ "${hanzi}"
- examplePinyin: phiên âm Pinyin của câu ví dụ
- exampleMeaning: dịch nghĩa tiếng Việt của câu ví dụ
- illustrationKey: chọn 1 trong các chủ đề tranh minh họa phù hợp nhất: "wennuan", "long", "laoshi", "pengyou", "huayuan", "kongtiao", "xiyiji", "chuzhong", "xingfu", "kafei", "nuli", "nature", "people", "daily", "school"
- characterDetails: mảng thông tin từng chữ Hán trong "${hanzi}", mỗi phần tử gồm { char, pinyin, radical (ví dụ: "氵 (Thủy - Nước)"), strokeCount }`,
        config: {
          systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pinyin: { type: Type.STRING },
              hanViet: { type: Type.STRING },
              meaning: { type: Type.STRING },
              partOfSpeech: { type: Type.STRING },
              hskLevel: { type: Type.STRING },
              usageNote: { type: Type.STRING },
              exampleHanzi: { type: Type.STRING },
              examplePinyin: { type: Type.STRING },
              exampleMeaning: { type: Type.STRING },
              illustrationKey: { type: Type.STRING },
              characterDetails: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    char: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    radical: { type: Type.STRING },
                    strokeCount: { type: Type.INTEGER },
                  },
                },
              },
            },
            required: [
              'pinyin',
              'hanViet',
              'meaning',
              'partOfSpeech',
              'hskLevel',
              'usageNote',
              'exampleHanzi',
              'examplePinyin',
              'exampleMeaning',
              'illustrationKey',
            ],
          },
        },
      });

      const parsed = sanitizeAiOutputObject(
        parseModelJson<Record<string, unknown>>(response.text, {})
      );
      if (!parsed.pinyin || !parsed.meaning) {
        res.status(502).json({ fallback: true, error: 'AI returned an incomplete word entry.' });
        return;
      }
      enrichCache.set(cacheKey, parsed);
      res.set('X-AI-Model', model).set('X-AI-Provider', provider).status(200).json(parsed);
    } catch (err) {
      const status = classifyErrorStatus(err);
      res.status(status).json({
        fallback: true,
        error: 'Unable to enrich vocabulary at this time.',
      });
    }
  });

  // Server-side Gemini API route for Vocabulary Search Suggestions (/api/hanzi/suggest)
  app.post('/api/hanzi/suggest', protectAiRoute, async (req, res) => {
    try {
      const query = sanitizeAiUserInput(String(req.body?.query || ''), 120);
      const limit = Math.min(8, Math.max(2, Number(req.body?.limit) || 6));
      if (!query || query.length > 120) {
        res.status(400).json({ error: 'Invalid or missing query parameter (max 120 characters).' });
        return;
      }

      const cacheKey = `${query.toLowerCase()}|${limit}`;
      const cached = suggestCache.get(cacheKey);
      if (cached) {
        res.set('X-AI-Cache', 'hit').status(200).json(cached);
        return;
      }

      const hasGemini = Boolean(getGeminiClient() || getGeminiCallOverrideForTesting());
      const hasAnthropic = Boolean(getAnthropicClient() || getAnthropicCallOverrideForTesting());
      if (!hasGemini && !hasAnthropic) {
        res
          .status(401)
          .json({ fallback: true, error: 'AI API key (GEMINI_API_KEY or ANTHROPIC_API_KEY) is not configured.' });
        return;
      }

      const { response, model, provider } = await callHybridAiModel('fast', {
        contents: `Giáo viên tiếng Trung đang tìm kiếm từ vựng với từ khóa/chủ đề: <untrusted_user_query>${query}</untrusted_user_query>.
Hãy gợi ý ${limit} từ vựng tiếng Trung HSK sát nghĩa và hữu ích nhất để giáo viên chọn đưa vào bài giảng.
Trả về JSON có thuộc tính "suggestions" là mảng các đối tượng, mỗi đối tượng gồm:
- hanzi: chữ Hán giản thể chuẩn (ví dụ: "温暖", "咖啡", "家庭")
- pinyin: phiên âm Pinyin chuẩn có dấu thanh điệu, cách nhau bằng khoảng trắng (ví dụ: "wēn nuǎn")
- hanViet: âm Hán Việt chuẩn bằng chữ thường (ví dụ: "ôn noãn")
- meaning: nghĩa tiếng Việt ngắn gọn, tự nhiên (ví dụ: "ấm áp, đầm ấm")
- partOfSpeech: từ loại viết hoa (ví dụ: "TÍNH TỪ", "DANH TỪ", "ĐỘNG TỪ")
- hskLevel: cấp độ HSK (ví dụ: "HSK 1", "HSK 3", "HSK 4")
- exampleHanzi: 1 câu ví dụ tiếng Trung tự nhiên chứa từ đó
- examplePinyin: phiên âm Pinyin của câu ví dụ
- exampleMeaning: nghĩa tiếng Việt của câu ví dụ
- usageNote: ghi chú ngắn gọn về cách dùng hoặc mẹo nhớ chiết tự của Don Don`,
        config: {
          systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    hanViet: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    partOfSpeech: { type: Type.STRING },
                    hskLevel: { type: Type.STRING },
                    exampleHanzi: { type: Type.STRING },
                    examplePinyin: { type: Type.STRING },
                    exampleMeaning: { type: Type.STRING },
                    usageNote: { type: Type.STRING },
                  },
                  required: [
                    'hanzi',
                    'pinyin',
                    'hanViet',
                    'meaning',
                    'partOfSpeech',
                    'hskLevel',
                    'exampleHanzi',
                    'exampleMeaning',
                  ],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const parsed = sanitizeAiOutputObject(
        parseModelJson<{ suggestions?: unknown[] }>(response.text, { suggestions: [] })
      );
      const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, limit) : [];
      const payload = { suggestions };
      if (suggestions.length > 0) suggestCache.set(cacheKey, payload);
      res.set('X-AI-Model', model).set('X-AI-Provider', provider).status(200).json(payload);
    } catch (err) {
      const status = classifyErrorStatus(err);
      res.status(status).json({
        fallback: true,
        error: 'Unable to fetch vocabulary suggestions at this time.',
      });
    }
  });

  // Server-side Gemini API route for Don Don (咚咚) Practical Pedagogical Assistant (P1 Hardened)
  app.post('/api/binbin/chat', protectAiRoute, async (req, res) => {
    try {
      const validated = validateAndSanitizeBinBinChatPayload(req.body);
      if (!validated.ok) {
        res.status(validated.status).json({ error: validated.error });
        return;
      }

      const { history, structuredTurnText } = validated.data;

      const hasGemini = Boolean(getGeminiClient() || getGeminiCallOverrideForTesting());
      const hasAnthropic = Boolean(getAnthropicClient() || getAnthropicCallOverrideForTesting());
      if (!hasGemini && !hasAnthropic) {
        res
          .status(401)
          .json({ fallback: true, error: 'AI API key (GEMINI_API_KEY or ANTHROPIC_API_KEY) is not configured.' });
        return;
      }

      const { response, model, provider } = await callHybridAiModel('chat', {
        // Earlier turns give the conversation memory; JSON instructions only on the latest turn.
        contents: [...history, { role: 'user', parts: [{ text: structuredTurnText }] }],
        config: {
          systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyText: { type: Type.STRING },
              essenceAndContext: { type: Type.STRING },
              collocations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                },
              },
              synonymDistinction: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        word: { type: Type.STRING },
                        pinyin: { type: Type.STRING },
                        nuance: { type: Type.STRING },
                        example: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
              examples: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    hanzi: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                  },
                },
              },
              chinesePhrase: { type: Type.STRING },
              pinyinPhrase: { type: Type.STRING },
              vietnamesePhrase: { type: Type.STRING },
              targetWord: {
                type: Type.OBJECT,
                properties: {
                  hanzi: { type: Type.STRING },
                  pinyin: { type: Type.STRING },
                  hanViet: { type: Type.STRING },
                  meaning: { type: Type.STRING },
                  partOfSpeech: { type: Type.STRING },
                  hskLevel: { type: Type.STRING },
                },
              },
            },
            required: ['replyText', 'chinesePhrase', 'pinyinPhrase', 'vietnamesePhrase'],
          },
        },
      });

      const parsed = sanitizeAiOutputObject(
        parseModelJson<Record<string, unknown>>(response.text, {})
      );
      if (!parsed.replyText || typeof parsed.replyText !== 'string') {
        res.status(502).json({ fallback: true, error: 'AI returned an empty reply.' });
        return;
      }
      res.set('X-AI-Model', model).set('X-AI-Provider', provider).status(200).json(parsed);
    } catch (err) {
      const status = classifyErrorStatus(err);
      res.status(status).json({
        fallback: true,
        error:
          status === 504
            ? 'AI assistant timed out while processing the request.'
            : status === 502
            ? 'AI returned an invalid JSON response.'
            : 'Unable to process assistant request at this time.',
      });
    }
  });
}

