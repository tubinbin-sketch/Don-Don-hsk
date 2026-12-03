import { Express, Request, Response } from 'express';
import { Type } from '@google/genai';
import { pinyin } from 'pinyin-pro';
import { adminDb } from '../services/storeAndGradingService';
import {
  BINBIN_SYSTEM_INSTRUCTION,
  getGeminiClient,
  parseModelJson,
  sanitizeAiOutputObject,
  sanitizeAiUserInput,
} from '../services/geminiAiService';
import {
  checkAndIncrementAiFirestoreQuota,
  checkSharedRateLimit,
  extractBearerToken,
  isTrustedRequestOrigin,
  isUserAuthorizedForAi,
  protectAiRoute,
  resolveClientIp,
  verifyFirebaseIdToken,
  verifyRequestAppCheck,
} from '../middleware/authAndRateLimitMiddleware';
import { callHybridAiModel } from './hanziAndAiRoutes';
import { isProviderConfigured } from '../services/aiGatewayService';
import {
  MAX_TRANSCRIBE_DURATION_SEC,
  transcribeYouTubeVideoWithGemini,
} from '../services/youtubeVideoTranscriber';

/** Hàm /api trên Vercel dừng sau 60 giây (vercel.json). Giữ lại một khoảng cho phần xử lý sau. */
const LESSON_ROUTE_BUDGET_MS = 54_000;
import {
  buildCuesFromCustomTranscript,
  buildSocialVideoLessonFallback,
  buildYouTubeVideoLesson,
  cleanSongOrVideoTitleCore,
  distributeCueTimestamps,
  VideoCaptionError,
  CURATED_OPENQUIZ_LESSONS,
  CURATED_OPENQUIZ_VIDEOS,
  enrichSubtitleCuesLocally,
  extractVideoWordSet,
  extractYouTubeVideoId,
  generateSentencePinyinWithPinyinPro,
  isForbiddenGenericTemplateSentence,
  OPENQUIZ_VIDEO_TOPICS,
  parseVideoUrl,
  SubtitleParser,
  translateSourceLineToChineseLocally,
  type ParsedSubtitleCue,
  type VideoLessonPayload,
  type VideoPlatform,
  type YouTubeVideoItem,
  YouTubeDiscoveryService,
} from '../../src/utils/don_don_hsk_youtube_openquiz_engine';
import { toSimplifiedHanzi } from '../../src/utils/shadowingAdvancedEngine';

const videoLessonMemoryCache = new Map<string, { expiresAt: number; payload: VideoLessonPayload }>();
const VIDEO_LESSON_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_VIDEO_LESSON_CACHE_ENTRIES = 200;

function setVideoLessonMemoryCache(videoId: string, payload: VideoLessonPayload): void {
  const now = Date.now();
  if (videoLessonMemoryCache.has(videoId)) {
    videoLessonMemoryCache.delete(videoId);
  } else if (videoLessonMemoryCache.size >= MAX_VIDEO_LESSON_CACHE_ENTRIES) {
    for (const [key, entry] of videoLessonMemoryCache) {
      if (entry.expiresAt <= now) {
        videoLessonMemoryCache.delete(key);
      }
    }
    while (videoLessonMemoryCache.size >= MAX_VIDEO_LESSON_CACHE_ENTRIES) {
      const oldestKey = videoLessonMemoryCache.keys().next().value;
      if (!oldestKey) break;
      videoLessonMemoryCache.delete(oldestKey);
    }
  }
  videoLessonMemoryCache.set(videoId, {
    expiresAt: now + VIDEO_LESSON_CACHE_TTL_MS,
    payload,
  });
}

async function loadCachedVideoLessonFromFirestore(
  videoId: string
): Promise<VideoLessonPayload | null> {
  const mem = videoLessonMemoryCache.get(videoId);
  if (
    mem &&
    mem.expiresAt > Date.now() &&
    !mem.payload.cues.some((c) => isForbiddenGenericTemplateSentence(c.text))
  ) {
    return mem.payload;
  }
  try {
    const snap = await adminDb.collection('videoLessons').doc(videoId).get();
    if (snap.exists) {
      const data = snap.data() as VideoLessonPayload | undefined;
      if (
        data &&
        data.videoId === videoId &&
        Array.isArray(data.cues) &&
        data.cues.length > 0 &&
        !data.cues.some((c) => isForbiddenGenericTemplateSentence(c.text))
      ) {
        setVideoLessonMemoryCache(videoId, data);
        return data;
      }
    }
  } catch {
    // Ignore Firestore offline/permission errors in test/sandbox environments
  }
  return null;
}

async function saveVideoLessonToFirestoreCache(payload: VideoLessonPayload): Promise<void> {
  setVideoLessonMemoryCache(payload.videoId, payload);
  try {
    await adminDb
      .collection('videoLessons')
      .doc(payload.videoId)
      .set(
        {
          ...payload,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
  } catch {
    // Non-fatal if Firestore is unavailable
  }
}

async function enrichCuesWithGeminiBatch(
  cues: ParsedSubtitleCue[],
  videoTitle: string
): Promise<ParsedSubtitleCue[]> {
  if (cues.length === 0) return [];
  const maxCuesToTranslate = Math.min(cues.length, 80);
  const chunkSize = 25;
  const byIdx = new Map<number, { pinyin?: string; translationVi?: string }>();

  try {
    const chunkPromises: Array<Promise<void>> = [];
    for (let start = 0; start < maxCuesToTranslate; start += chunkSize) {
      const slice = cues.slice(start, start + chunkSize);
      const promptLines = slice
        .map((c, offset) => `${start + offset}. ${sanitizeAiUserInput(c.text, 160)}`)
        .join('\n');

      chunkPromises.push(
        (async () => {
          const aiPromise = callHybridAiModel('fast', {
            contents: `Bạn là chuyên gia ngôn ngữ học tiếng Trung HSK. Hãy dịch tự nhiên, đầy đủ sang tiếng Việt và phiên âm Pinyin chuẩn ngữ cảnh cho từng câu phụ đề/lời bài hát của video "${sanitizeAiUserInput(
              videoTitle,
              120
            )}":\n${promptLines}`,
            config: {
              systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        index: { type: Type.INTEGER },
                        pinyin: { type: Type.STRING },
                        translationVi: { type: Type.STRING },
                      },
                      required: ['index', 'pinyin', 'translationVi'],
                    },
                  },
                },
                required: ['items'],
              },
            },
          });

          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('ai_batch_translate_timeout')), 5500)
          );

          const { response } = await Promise.race([aiPromise, timeoutPromise]);
          const parsed = sanitizeAiOutputObject(
            parseModelJson(response.text || '{}', ['items'])
          ) as {
            items?: Array<{ index?: number; pinyin?: string; translationVi?: string }>;
          };

          if (Array.isArray(parsed?.items)) {
            for (const item of parsed.items) {
              if (typeof item?.index === 'number') {
                byIdx.set(item.index, item);
              }
            }
          }
        })()
      );
    }

    await Promise.allSettled(chunkPromises);

    if (byIdx.size > 0) {
      const merged = cues.map((cue, idx) => {
        const aiItem = byIdx.get(idx);
        const proArray = pinyin(cue.text || '', { toneType: 'symbol', type: 'array' });
        const proPinyin =
          generateSentencePinyinWithPinyinPro(cue.text || '').fullPinyin ||
          proArray.join(' ').trim();
        return {
          ...cue,
          pinyin: proPinyin || aiItem?.pinyin?.trim() || cue.pinyin,
          translationVi: aiItem?.translationVi?.trim() || cue.translationVi,
          isAutoTranslatedLocally: aiItem?.translationVi?.trim()
            ? false
            : cue.isAutoTranslatedLocally,
        };
      });
      return enrichSubtitleCuesLocally(merged);
    }
  } catch {
    // Fallback to local enrichment when Gemini/Anthropic is unavailable
  }
  return enrichSubtitleCuesLocally(cues);
}

interface ScrapedSocialMetadata {
  resolvedUrl: string;
  title?: string;
  description?: string;
  author?: string;
  thumbnailUrl?: string;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .trim();
}

function extractMetaTagContent(html: string, attrValue: string): string | undefined {
  const regex1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${attrValue}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const m1 = regex1.exec(html);
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);

  const regex2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${attrValue}["']`,
    'i'
  );
  const m2 = regex2.exec(html);
  if (m2?.[1]) return decodeHtmlEntities(m2[1]);
  return undefined;
}

const ALLOWED_SOCIAL_METADATA_HOSTS = [
  'youtube.com',
  'youtu.be',
  'douyin.com',
  'iesdouyin.com',
  'xiaohongshu.com',
  'xhslink.com',
  'tiktok.com',
];

export function isAllowedSocialMetadataUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!host) return false;
    // Block IP literals, localhost, and internal metadata endpoints
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    return ALLOWED_SOCIAL_METADATA_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

async function fetchSocialPageMetadata(targetUrl: string): Promise<ScrapedSocialMetadata> {
  if (!isAllowedSocialMetadataUrl(targetUrl)) {
    return { resolvedUrl: targetUrl };
  }
  try {
    let currentUrl = targetUrl;
    let response: globalThis.Response | null = null;
    for (let hop = 0; hop <= 3; hop++) {
      if (!isAllowedSocialMetadataUrl(currentUrl)) {
        return { resolvedUrl: targetUrl };
      }
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
          'Accept-Language': 'zh-CN,zh;q=0.9,vi;q=0.8,en;q=0.7',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(1800),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl).toString();
        if (!isAllowedSocialMetadataUrl(nextUrl)) {
          return { resolvedUrl: currentUrl };
        }
        currentUrl = nextUrl;
        continue;
      }
      break;
    }

    const resolvedUrl = currentUrl || targetUrl;
    if (!response || !response.ok) {
      return { resolvedUrl };
    }
    const html = (await response.text()).slice(0, 180_000);
    const ogTitle =
      extractMetaTagContent(html, 'og:title') ||
      extractMetaTagContent(html, 'twitter:title');
    const titleTagMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const rawPageTitle = titleTagMatch?.[1] ? decodeHtmlEntities(titleTagMatch[1]) : undefined;
    const cleanTitle = (ogTitle || rawPageTitle || '')
      .replace(/\s*[-|_|–]\s*(抖音|小红书|Douyin|Xiaohongshu|YouTube).*$/i, '')
      .trim();

    const ogDescription =
      extractMetaTagContent(html, 'og:description') ||
      extractMetaTagContent(html, 'description') ||
      extractMetaTagContent(html, 'twitter:description');
    const ogImage =
      extractMetaTagContent(html, 'og:image') ||
      extractMetaTagContent(html, 'twitter:image');
    const author =
      extractMetaTagContent(html, 'og:site_name') ||
      extractMetaTagContent(html, 'author');

    return {
      resolvedUrl,
      title: cleanTitle || undefined,
      description: ogDescription || undefined,
      author: author || undefined,
      thumbnailUrl: ogImage || undefined,
    };
  } catch {
    return { resolvedUrl: targetUrl };
  }
}

/**
 * Dịch các câu phụ đề hoặc lời bài hát gốc phi tiếng Trung (ví dụ tiếng Việt `vi` hoặc tiếng Anh `en`)
 * sang tiếng Trung giản thể (`text`), sinh Pinyin chuẩn ngữ cảnh (`pinyin-pro`) và giữ nguyên nghĩa tiếng Việt sát nghĩa gốc (`translationVi`).
 */
async function translateNonChineseCuesToChineseWithGemini(
  cues: ParsedSubtitleCue[],
  videoTitle: string,
  channelName?: string,
  canUseAi: boolean = true
): Promise<ParsedSubtitleCue[]> {
  if (cues.length === 0) return [];
  const maxCues = Math.min(cues.length, 90);
  const chunkSize = 25;
  const byIdx = new Map<number, { textZh?: string; pinyin?: string; translationVi?: string }>();

  if (canUseAi) {
    try {
      const chunkPromises: Array<Promise<void>> = [];
      for (let start = 0; start < maxCues; start += chunkSize) {
        const slice = cues.slice(start, start + chunkSize);
        const promptLines = slice
          .map(
            (c, offset) =>
              `${start + offset}. ${sanitizeAiUserInput(c.sourceText || c.translationVi || c.text, 180)}`
          )
          .join('\n');

        chunkPromises.push(
          (async () => {
            const aiPromise = callHybridAiModel('fast', {
              contents: `Bạn là dịch giả âm nhạc và phụ đề song ngữ Trung - Việt chuyên nghiệp.
Dưới đây là lời bài hát / phụ đề gốc của video "${sanitizeAiUserInput(videoTitle, 140)}" (${sanitizeAiUserInput(channelName || '', 80)}).
Hãy dịch SÁT NGHĨA TỪNG CÂU GỐC sang tiếng Trung giản thể tự nhiên (textZh), phiên âm Pinyin có dấu chuẩn ngữ cảnh (pinyin), và giữ nguyên lời tiếng Việt gốc (hoặc dịch sát nghĩa sang tiếng Việt nếu câu gốc là ngôn ngữ khác) ở trường translationVi.
Ví dụ: "Có ai hẹn hò cùng em chưa?" -> textZh: "有人和你约会了吗？", translationVi: "Có ai hẹn hò cùng em chưa?".
TUYỆT ĐỐI KHÔNG tự bịa nội dung khác hoặc thêm câu mẫu học tiếng Trung:\n${promptLines}`,
              config: {
                systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          index: { type: Type.INTEGER },
                          textZh: { type: Type.STRING },
                          pinyin: { type: Type.STRING },
                          translationVi: { type: Type.STRING },
                        },
                        required: ['index', 'textZh', 'pinyin', 'translationVi'],
                      },
                    },
                  },
                  required: ['items'],
                },
              },
            });

            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('translate_source_cues_timeout')), 6500)
            );
            const { response } = await Promise.race([aiPromise, timeoutPromise]);
            const parsed = sanitizeAiOutputObject(
              parseModelJson(response.text || '{}', ['items'])
            ) as {
              items?: Array<{
                index?: number;
                textZh?: string;
                pinyin?: string;
                translationVi?: string;
              }>;
            };
            if (Array.isArray(parsed?.items)) {
              for (const item of parsed.items) {
                if (typeof item?.index === 'number' && item.textZh?.trim()) {
                  byIdx.set(item.index, item);
                }
              }
            }
          })()
        );
      }
      await Promise.allSettled(chunkPromises);
    } catch {
      // Fallback to local line translator below
    }
  }

  const merged: ParsedSubtitleCue[] = cues.map((cue, idx) => {
    const aiItem = byIdx.get(idx);
    const rawSource = cue.sourceText || cue.translationVi || cue.text;
    const localTrans = translateSourceLineToChineseLocally(rawSource);
    const finalZh =
      aiItem?.textZh?.trim() ||
      (/[\u4e00-\u9fff]/.test(cue.text) ? cue.text : localTrans?.textZh || cue.text);
    const proArray = pinyin(finalZh || '', { toneType: 'symbol', type: 'array' });
    const proPinyin =
      generateSentencePinyinWithPinyinPro(finalZh || '').fullPinyin ||
      proArray.join(' ').trim();
    const finalVi =
      aiItem?.translationVi?.trim() ||
      cue.translationVi ||
      localTrans?.translationVi ||
      rawSource;

    return {
      ...cue,
      text: finalZh,
      sourceText: cue.sourceText || rawSource,
      pinyin: proPinyin || aiItem?.pinyin?.trim() || cue.pinyin,
      translationVi: finalVi,
      isAutoTranslatedLocally: !aiItem?.textZh,
    };
  });

  // Câu nào vẫn chưa có chữ Hán (AI lỗi, từ điển cục bộ không dịch được) thì bỏ: hiện câu
  // tiếng Việt/Anh vào dòng chữ Hán làm pinyin bị tách thành từng chữ cái.
  const withChinese = merged.filter((c) => /[\u4e00-\u9fff]/.test(c.text || ''));
  if (withChinese.length < Math.ceil(merged.length / 2)) return [];
  return enrichSubtitleCuesLocally(withChinese);
}

/**
 * Tra cứu lời bài hát thực tế (có đồng bộ thời gian LRC hoặc plain lyrics) từ LRCLIB API công khai
 * theo tiêu đề video và tên ca sĩ/kênh (ví dụ: "CÓ AI HẸN HÒ CÙNG EM CHƯA - QUÂN A.P").
 */
async function fetchRealSongLyricsFromLrclib(params: {
  title?: string;
  channelName?: string;
  durationSec?: number;
  canUseAi: boolean;
}): Promise<ParsedSubtitleCue[] | null> {
  // E2E/CI: không gọi trang lời bài hát bên ngoài để kết quả kiểm thử ổn định.
  if (process.env.DISABLE_EXTERNAL_LOOKUPS === '1') return null;
  const rawTitle = (params.title || '').trim();
  if (!rawTitle || rawTitle.length < 2) return null;

  const cleanedCore = cleanSongOrVideoTitleCore(rawTitle);
  const cleanChannel = (params.channelName || '')
    .replace(/\b(?:official|channel|music|entertainment|vevo|topic)\b/gi, '')
    .trim();

  // Tiêu đề kiểu "[Vietsub] Đồng thoại - Quang Lương | 童话 - 光良": phần chữ Hán là tên gốc của bài hát.
  const chineseTitleQuery = (rawTitle.match(/[\u4e00-\u9fff]+/g) || []).join(' ').trim();

  const queries = Array.from(
    new Set(
      [
        chineseTitleQuery,
        cleanedCore && cleanChannel ? `${cleanedCore} ${cleanChannel}` : '',
        cleanedCore,
        rawTitle
          .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
          .replace(/\s*[|｜]\s*.*$/g, '')
          .trim(),
      ].filter((q) => q.length >= 2)
    )
  );

  for (const q of queries) {
    try {
      const res = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
        {
          headers: { 'User-Agent': 'DonDonHSK/2.0 (https://dondonhsk.app)' },
          signal: AbortSignal.timeout(2500),
        }
      );
      if (!res.ok) continue;
      const list = (await res.json()) as Array<{
        trackName?: string;
        artistName?: string;
        duration?: number;
        syncedLyrics?: string;
        plainLyrics?: string;
      }>;
      if (!Array.isArray(list) || list.length === 0) continue;

      // Ưu tiên bản có mốc thời gian, rồi bản ít chữ phồn thể nhất (web học bằng chữ giản thể).
      const traditionalCount = (text?: string) =>
        Array.from(text || '').filter((ch) => toSimplifiedHanzi(ch) !== ch).length;
      const pickLeastTraditional = (items: typeof list) =>
        items.sort(
          (a, b) =>
            traditionalCount(a.syncedLyrics || a.plainLyrics) -
            traditionalCount(b.syncedLyrics || b.plainLyrics)
        )[0];
      const best =
        pickLeastTraditional(
          list.filter((item) => item.syncedLyrics && item.syncedLyrics.trim().length > 20)
        ) ||
        pickLeastTraditional(
          list.filter((item) => item.plainLyrics && item.plainLyrics.trim().length > 20)
        );
      if (!best) continue;

      let rawCues: ParsedSubtitleCue[] = [];
      if (best.syncedLyrics && best.syncedLyrics.trim().length > 20) {
        rawCues = SubtitleParser.parseLrc(best.syncedLyrics);
      }
      if (rawCues.length === 0 && best.plainLyrics) {
        const lines = best.plainLyrics
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length >= 2);
        rawCues = distributeCueTimestamps(
          lines.map((line, idx) => ({
            id: `cue-${idx}`,
            index: idx,
            text: line,
          })),
          // best.duration là độ dài bài hát thật; độ dài từ danh sách đề xuất có thể sai (ví dụ 0:48 cho bài 4 phút).
          best.duration || params.durationSec || 180
        );
      }
      rawCues = rawCues.map((c) => ({ ...c, text: toSimplifiedHanzi(c.text || '') }));

      if (rawCues.length === 0) continue;

      const hasChineseChars = rawCues.some((c) => /[\u4e00-\u9fff]/.test(c.text));
      if (hasChineseChars) {
        return params.canUseAi
          ? await enrichCuesWithGeminiBatch(rawCues, rawTitle)
          : enrichSubtitleCuesLocally(rawCues);
      }

      // Lời bài hát gốc là tiếng Việt hoặc tiếng Anh -> Dịch sát nghĩa từng câu sang chữ Hán + Pinyin + giữ nguyên lời Việt gốc
      const prepared = rawCues.map((c, idx) => ({
        ...c,
        id: `cue-${idx}`,
        index: idx,
        sourceText: c.text,
        translationVi: c.text,
      }));
      return await translateNonChineseCuesToChineseWithGemini(
        prepared,
        rawTitle,
        params.channelName,
        params.canUseAi
      );
    } catch {
      // Thử truy vấn tiếp theo
    }
  }
  return null;
}

/**
 * Bước 2: Khi video là MV ca nhạc hoặc video không có CC:
 * 1. Thử lấy lời bài hát thật từ LRCLIB (nếu là bài hát có lời công khai).
 * 2. Gọi Gemini API kết hợp Google Search grounding (`googleSearch`) để truy vấn chính xác
 *    lời bài hát / nội dung lời thoại gốc của tác phẩm từ tiêu đề + tên kênh,
 *    sau đó dịch sát nghĩa từng câu sang tiếng Trung (Chữ Hán + Pinyin chuẩn `pinyin-pro`)
 *    và giữ nguyên nghĩa tiếng Việt sát nghĩa gốc (tuyệt đối không tự bịa lời mẫu học tiếng Trung).
 */
async function generateSocialLessonCuesWithAi(params: {
  platform: VideoPlatform;
  title?: string;
  description?: string;
  channelName?: string;
  customTranscriptText?: string;
  durationSec?: number;
  hskLevel: number;
}): Promise<{
  titleZh?: string;
  titleVi?: string;
  cues?: Array<{
    text: string;
    sourceText?: string;
    pinyin: string;
    translationVi: string;
    startTime?: number;
    endTime?: number;
  }>;
} | null> {
  const safeTitle = sanitizeAiUserInput(params.title || '', 240);
  const safeDesc = sanitizeAiUserInput(params.description || '', 800);
  const safeChannel = sanitizeAiUserInput(params.channelName || '', 120);
  const safeCaption = sanitizeAiUserInput(params.customTranscriptText || '', 1200);
  const targetDurationSec = Math.max(12, Math.round(Number(params.durationSec) || 40));

  const contextText = [safeTitle, safeChannel, safeDesc, safeCaption]
    .filter(Boolean)
    .join(' | ');
  if (!contextText) return null;

  // 2A. Thử tra cứu lời bài hát thật qua LRCLIB trước nếu người dùng chưa dán customTranscriptText
  if (!safeCaption && safeTitle) {
    const lrclibCues = await fetchRealSongLyricsFromLrclib({
      title: safeTitle,
      channelName: safeChannel,
      durationSec: targetDurationSec,
      canUseAi: true,
    });
    if (lrclibCues && lrclibCues.length > 0) {
      return {
        titleZh: safeTitle,
        titleVi: `Lời bài hát & phụ đề song ngữ: ${safeTitle}`,
        cues: lrclibCues.map((c) => ({
          text: c.text,
          sourceText: c.sourceText,
          pinyin: c.pinyin || generateSentencePinyinWithPinyinPro(c.text).fullPinyin,
          translationVi: c.translationVi || c.sourceText || '',
          startTime: c.startTime ?? Number((c.startMs / 1000).toFixed(2)),
          endTime: c.endTime ?? Number((c.endMs / 1000).toFixed(2)),
        })),
      };
    }
  }

  // 2B. Gọi Gemini API với Google Search grounding (`tools: [{ googleSearch: {} }]`)
  // để tìm đúng lời bài hát / nội dung lời thoại thật của video/bài hát đó và dịch sát nghĩa từng câu
  const promptText = `Bạn là chuyên gia tra cứu lời bài hát (Lyrics) và dịch thuật phụ đề song ngữ Trung – Việt.
Thông tin video / MV ca nhạc trên ${params.platform.toUpperCase()} (thời lượng: ${targetDurationSec} giây):
- Tiêu đề gốc: "${safeTitle || 'Chưa rõ tiêu đề'}"
- Kênh / Ca sĩ / Tác giả: "${safeChannel || 'Chưa rõ'}"
- Mô tả / Caption đính kèm: "${safeDesc || safeCaption || ''}"

NHIỆM VỤ BẮT BUỘC:
1. Hãy dùng Google Search để tìm ĐÚNG lời bài hát gốc (lyrics) hoặc nội dung lời thoại thật của tác phẩm "${safeTitle}" (${safeChannel}), hoặc trích xuất từ mô tả/caption đính kèm ở trên.
2. Dịch SÁT NGHĨA TỪNG CÂU GỐC sang tiếng Trung giản thể tự nhiên (trường "text"), kèm Pinyin có dấu chuẩn ngữ cảnh (trường "pinyin"), và giữ nguyên lời gốc tiếng Việt / dịch sát nghĩa tiếng Việt của câu đó (trường "translationVi").
   - Ví dụ: Nếu bài hát có câu "Có ai hẹn hò cùng em chưa?" -> text: "有人和你约会了吗？", pinyin: "yǒu rén hé nǐ yuē huì le ma", translationVi: "Có ai hẹn hò cùng em chưa?".
3. CẤM TUYỆT ĐỐI việc tự bịa ra các câu mẫu chung chung về việc học tiếng Trung hoặc miêu tả chung chung như "前奏轻轻响起...", "音乐没有国界...", "注意歌词里的连读...", "今天我们一起来了解...".
4. Nếu tác phẩm này hoàn toàn KHÔNG có lời bài hát công khai và mô tả/caption cũng không có lời thoại thực tế để dịch, hãy trả về "foundRealTranscript": false và mảng "cues": [].
5. Chia mốc thời gian startTime và endTime (giây, từ 0 đến ${targetDurationSec}) khớp với tổng thời lượng ${targetDurationSec} giây.
Trả về duy nhất một đối tượng JSON hợp lệ theo cấu trúc:
{"foundRealTranscript": true, "titleZh": "...", "titleVi": "...", "cues": [{"startTime": 0, "endTime": 4, "text": "...", "pinyin": "...", "translationVi": "..."}]}`;

  try {
    let rawResponseText = '';
    const geminiClient = getGeminiClient();

    if (geminiClient) {
      try {
        const searchPromise = geminiClient.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
            tools: [{ googleSearch: {} }],
          },
        });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('gemini_search_grounding_timeout')), 8500)
        );
        const searchResp = await Promise.race([searchPromise, timeoutPromise]);
        rawResponseText = searchResp.text || '';
      } catch {
        // Nếu googleSearch grounding gặp lỗi mạng/quota, chuyển sang callHybridAiModel bên dưới
      }
    }

    if (!rawResponseText) {
      const aiCallPromise = callHybridAiModel('fast', {
        contents: promptText,
        config: {
          systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              foundRealTranscript: { type: Type.BOOLEAN },
              titleZh: { type: Type.STRING },
              titleVi: { type: Type.STRING },
              cues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    startTime: { type: Type.NUMBER },
                    endTime: { type: Type.NUMBER },
                    text: { type: Type.STRING },
                    pinyin: { type: Type.STRING },
                    translationVi: { type: Type.STRING },
                  },
                  required: ['text', 'pinyin', 'translationVi'],
                },
              },
            },
            required: ['cues'],
          },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('ai_script_timeout')), 6500)
      );
      const { response } = await Promise.race([aiCallPromise, timeoutPromise]);
      rawResponseText = response.text || '';
    }

    const jsonMatch = /\{[\s\S]*\}/.exec(rawResponseText);
    const jsonCandidate = jsonMatch ? jsonMatch[0] : rawResponseText;

    const parsed = sanitizeAiOutputObject(
      parseModelJson(jsonCandidate || '{}', ['cues'])
    ) as {
      foundRealTranscript?: boolean;
      titleZh?: string;
      titleVi?: string;
      cues?: Array<{
        startTime?: number;
        endTime?: number;
        text?: string;
        pinyin?: string;
        translationVi?: string;
      }>;
    };

    if (parsed?.foundRealTranscript === false) {
      return {
        titleZh: parsed.titleZh?.trim(),
        titleVi: parsed.titleVi?.trim(),
        cues: [],
      };
    }

    if (Array.isArray(parsed?.cues) && parsed.cues.length > 0) {
      const validCues = parsed.cues
        .filter(
          (c) =>
            typeof c?.text === 'string' &&
            c.text.trim().length > 0 &&
            !isForbiddenGenericTemplateSentence(c.text)
        )
        .map((c) => ({
          text: String(c.text).trim(),
          pinyin: String(c.pinyin || '').trim(),
          translationVi: String(c.translationVi || '').trim(),
          startTime: typeof c.startTime === 'number' ? c.startTime : undefined,
          endTime: typeof c.endTime === 'number' ? c.endTime : undefined,
        }));
      if (validCues.length > 0) {
        return {
          titleZh: parsed.titleZh?.trim(),
          titleVi: parsed.titleVi?.trim(),
          cues: validCues,
        };
      }
    }
  } catch {
    // Graceful fallback when offline or AI times out
  }
  return null;
}

/**
 * Fail-closed AI permission gate for optional AI enrichment on video routes.
 * Paid LLM calls (transcription, Google Search grounding, batch translation) are
 * strictly limited to authenticated, authorized users (teachers or enrolled students)
 * who pass multi-instance Firestore AI quota (`aiUsage` + `ai_minute`).
 * Unauthenticated callers fall back to zero-cost local subtitle enrichment.
 */
/** Có ít nhất một khóa AI thật được cấu hình trên server. */
export function hasAnyAiProviderKey(): boolean {
  return (['gemini', 'anthropic', 'groq'] as const).some((p) => isProviderConfigured(p));
}

async function checkOptionalAiPermission(req: Request): Promise<boolean> {
  const bearerToken = extractBearerToken(
    typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
  );
  if (!bearerToken) return false;
  try {
    const verifiedUser = await verifyFirebaseIdToken(bearerToken);
    if (!verifiedUser?.uid) return false;
    const hintClassId = String(
      (req.body && typeof req.body === 'object' ? (req.body as { classId?: unknown }).classId : '') ||
        req.headers['x-hanu-class-id'] ||
        ''
    ).trim();
    if (!(await isUserAuthorizedForAi(verifiedUser, hintClassId))) {
      return false;
    }
    const quota = await checkAndIncrementAiFirestoreQuota(verifiedUser.uid);
    return quota.allowed;
  } catch {
    return false;
  }
}

export function registerYouTubeOpenQuizRoutes(app: Express): void {
  /**
   * 1. GET /api/youtube/lesson?urlOrId=...
   * Multi-platform aware: extracts YouTube / Douyin / Xiaohongshu videoId, fetches YouTube captionTracks
   * or falls back to metadata/AI script so it never fails on videos without public CC.
   */
  app.get('/api/youtube/lesson', async (req: Request, res: Response) => {
    const routeStartedAt = Date.now();
    try {
      const appCheckValid = await verifyRequestAppCheck(req);
      if (!appCheckValid) {
        res.status(401).json({ error: 'Xác thực Firebase App Check không hợp lệ.' });
        return;
      }

      const rateRes = await checkSharedRateLimit({
        scope: 'youtube_api',
        key: resolveClientIp(req),
        maxRequests: 60,
        windowMs: 60_000,
      });
      if (!rateRes.allowed) {
        res.status(rateRes.httpStatus || 429).json({
          error: rateRes.error || 'Quá nhiều yêu cầu tải bài học video. Vui lòng thử lại sau 1 phút.',
        });
        return;
      }

      const rawUrlOrId = sanitizeAiUserInput(
        String(req.query.urlOrId || req.query.videoId || '').trim(),
        500
      );
      const customTranscriptText = sanitizeAiUserInput(
        String(req.query.customTranscript || '').trim(),
        2000
      );
      const hskLevel = Math.min(6, Math.max(1, Number(req.query.hskLevel) || 3));
      const topicTag = sanitizeAiUserInput(String(req.query.topic || 'Education').trim(), 40);

      const parsedUrl = parseVideoUrl(rawUrlOrId);
      if (!parsedUrl) {
        res.status(400).json({
          error:
            'Link video không hợp lệ. Hỗ trợ YouTube (watch, youtu.be, shorts), Douyin (v.douyin.com, douyin.com) và Xiaohongshu (xiaohongshu.com, xhslink.com).',
        });
        return;
      }

      const videoId = parsedUrl.videoId;

      // 1. Check Curated OpenQuiz Lessons first for instant zero-latency response (unless customTranscript is passed)
      if (!customTranscriptText && CURATED_OPENQUIZ_LESSONS[videoId]) {
        res.json({
          ...CURATED_OPENQUIZ_LESSONS[videoId],
          platform: 'youtube',
          sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
        return;
      }

      // 2. Check Firestore / Memory Cache (unless customTranscript is passed)
      if (!customTranscriptText) {
        const cached = await loadCachedVideoLessonFromFirestore(videoId);
        if (cached) {
          res.json(cached);
          return;
        }
      }

      // 3. Build lesson from YouTube or Social fallback (Zero-Error Pipeline)
      let rawLesson: VideoLessonPayload;
      if (parsedUrl.platform === 'douyin' || parsedUrl.platform === 'xiaohongshu') {
        const meta = await fetchSocialPageMetadata(parsedUrl.normalizedUrl);
        rawLesson = buildSocialVideoLessonFallback({
          platform: parsedUrl.platform,
          videoId: parsedUrl.videoId,
          sourceUrl: meta.resolvedUrl || parsedUrl.normalizedUrl,
          title: meta.title || parsedUrl.extractedCaptionText,
          description: [parsedUrl.extractedCaptionText, meta.description].filter(Boolean).join('\n'),
          author: meta.author,
          thumbnailUrl: meta.thumbnailUrl,
          customTranscriptText: customTranscriptText || undefined,
          hskLevel,
          topicTag,
        });
      } else {
        rawLesson = await buildYouTubeVideoLesson(rawUrlOrId, {
          strictCaptions: false,
          customTranscriptText: customTranscriptText || undefined,
          hskLevel,
          topicTag,
        });
      }

      const canUseAiEnrichment = await checkOptionalAiPermission(req);

      let enrichedCues = rawLesson.cues.filter(
        (c) => !isForbiddenGenericTemplateSentence(c.text)
      );
      let finalTitle = rawLesson.title;
      let finalTitleVi = rawLesson.titleVi;
      let requiresManualTranscript = Boolean(rawLesson.requiresManualTranscript);
      let lessonDurationSec = rawLesson.durationSec;
      let transcribedFromAudioFinal = false;
      let manualTranscriptReason: VideoLessonPayload['manualTranscriptReason'];

      if (rawLesson.requiresSourceTrackTranslation && enrichedCues.length > 0) {
        // Bước 1B: Video có phụ đề CC gốc trên YouTube bằng tiếng Việt (vi) hoặc tiếng Anh (en)
        // -> Dịch sát nghĩa từng câu gốc sang chữ Hán + Pinyin chuẩn ngữ cảnh + giữ nguyên mốc thời gian thật
        enrichedCues = await translateNonChineseCuesToChineseWithGemini(
          enrichedCues,
          rawLesson.title,
          rawLesson.channelName,
          canUseAiEnrichment
        );
        requiresManualTranscript = enrichedCues.length === 0;
      } else if (rawLesson.isAiGeneratedScript) {
        // Bước 2A: Video YouTube không có CC (hoặc máy chủ không tải được CC)
        // -> Gemini nghe chính video và chép lời kèm mốc thời gian thật.
        let transcribedFromAudio = false;
        if (
          canUseAiEnrichment &&
          (rawLesson.platform || 'youtube') === 'youtube' &&
          !customTranscriptText
        ) {
          const transcription = await transcribeYouTubeVideoWithGemini({
            videoId: rawLesson.videoId,
            durationSec: rawLesson.durationSec,
            timeoutMs: LESSON_ROUTE_BUDGET_MS - (Date.now() - routeStartedAt),
          });
          if (!transcription) {
            manualTranscriptReason =
              (rawLesson.durationSec || 0) > MAX_TRANSCRIBE_DURATION_SEC ? 'too_long' : 'ai_failed';
          }
          if (transcription) {
            enrichedCues = enrichSubtitleCuesLocally(
              transcription.cues.map((c, idx) => ({
                id: `cue-${idx}`,
                index: idx,
                startMs: Math.round(c.startTime * 1000),
                endMs: Math.round(c.endTime * 1000),
                startTime: c.startTime,
                endTime: c.endTime,
                text: c.text,
                sourceText: c.sourceText,
                translationVi: c.translationVi,
              }))
            );
            transcribedFromAudio = true;
            transcribedFromAudioFinal = true;
            requiresManualTranscript = false;
            const lastEnd = transcription.cues[transcription.cues.length - 1].endTime;
            if (lastEnd > (rawLesson.durationSec || 0)) lessonDurationSec = Math.ceil(lastEnd);
          }
        }
        // Bước 2B: Không chép được từ âm thanh -> Tra cứu lời bài hát thực tế (LRCLIB) + Gemini Google Search Grounding
        if (!canUseAiEnrichment) manualTranscriptReason = 'ai_unavailable';
        if (transcribedFromAudio) {
          // Đã có phụ đề với mốc thời gian thật, không cần phân bổ lại.
        } else if (canUseAiEnrichment && Date.now() - routeStartedAt < LESSON_ROUTE_BUDGET_MS - 10_000) {
          const aiGenerated = await generateSocialLessonCuesWithAi({
            platform: rawLesson.platform || 'youtube',
            title: rawLesson.title,
            description:
              rawLesson.description || parsedUrl.extractedCaptionText || '',
            channelName: rawLesson.channelName,
            customTranscriptText: customTranscriptText || undefined,
            durationSec: rawLesson.durationSec,
            hskLevel,
          });
          if (aiGenerated?.cues && aiGenerated.cues.length > 0) {
            if (aiGenerated.titleZh) finalTitle = aiGenerated.titleZh;
            if (aiGenerated.titleVi) finalTitleVi = aiGenerated.titleVi;
            const timedCues = distributeCueTimestamps(
              aiGenerated.cues.map((c, idx) => ({
                id: `cue-${idx}`,
                index: idx,
                startTime: c.startTime,
                endTime: c.endTime,
                text: c.text,
                sourceText: c.sourceText,
                pinyin: c.pinyin,
                translationVi: c.translationVi,
              })),
              rawLesson.durationSec
            );
            enrichedCues = enrichSubtitleCuesLocally(timedCues);
            requiresManualTranscript = false;
          } else if (aiGenerated && Array.isArray(aiGenerated.cues) && aiGenerated.cues.length === 0 && enrichedCues.length === 0) {
            requiresManualTranscript = true;
          }
        }
        if (transcribedFromAudio) {
          // Giữ mốc thời gian từ âm thanh.
        } else if (enrichedCues.length > 0) {
          enrichedCues = enrichSubtitleCuesLocally(
            distributeCueTimestamps(enrichedCues, rawLesson.durationSec)
          );
          requiresManualTranscript = false;
        } else {
          requiresManualTranscript = true;
        }
      } else if (canUseAiEnrichment && enrichedCues.length > 0) {
        enrichedCues = await enrichCuesWithGeminiBatch(enrichedCues, rawLesson.title);
      } else if (enrichedCues.length > 0) {
        enrichedCues = enrichSubtitleCuesLocally(enrichedCues);
      }

      const wordSet = extractVideoWordSet(enrichedCues);
      const topWords = wordSet.slice(0, 4).map((w) => w.word);

      const finalLesson: VideoLessonPayload = {
        ...rawLesson,
        durationSec: lessonDurationSec,
        ...(transcribedFromAudioFinal
          ? { transcribedFromAudio: true, isAiGeneratedScript: false, requiresSourceTrackTranslation: false }
          : {}),
        title: finalTitle,
        titleVi: requiresManualTranscript
          ? finalTitleVi || 'Video này chưa có lời thoại/CC tự động — Hãy dán lời bài hát hoặc lời thoại gốc'
          : // Bản dựng tạm có thể gắn câu "chưa có lời thoại"; bỏ đi khi đã có phụ đề.
            finalTitleVi && !finalTitleVi.startsWith('Video này chưa có lời thoại')
            ? finalTitleVi
            : undefined,
        requiresManualTranscript,
        manualTranscriptReason: requiresManualTranscript ? manualTranscriptReason : undefined,
        cues: enrichedCues,
        aiSpeakingPrompts:
          rawLesson.aiSpeakingPrompts && rawLesson.aiSpeakingPrompts.length > 0
            ? rawLesson.aiSpeakingPrompts
            : [
                {
                  id: `prompt-${videoId}-1`,
                  questionZh:
                    '看完这段视频后，请用视频里的生词说一说你的想法。',
                  questionPinyin:
                    'Kànwán zhè duàn shìpín hòu, qǐng yòng shìpín lǐ de shēngcí shuō yī shuō nǐ de xiǎngfǎ.',
                  questionVi:
                    'Sau khi xem xong video này, hãy dùng các từ mới trong video để chia sẻ suy nghĩ của bạn.',
                  targetWords: topWords.length > 0 ? topWords : ['学习', '汉语'],
                  sampleAnswerZh: `我从视频里学到了“${topWords.slice(0, 2).join('”和“') || '汉语'}”，非常实用。`,
                  sampleAnswerVi:
                    'Tôi đã học được các từ vựng mới rất thiết thực từ đoạn video này.',
                },
              ],
      };

      if (canUseAiEnrichment && finalLesson.cues.length > 0) {
        await saveVideoLessonToFirestoreCache(finalLesson);
      } else if (finalLesson.cues.length > 0) {
        setVideoLessonMemoryCache(finalLesson.videoId, finalLesson);
      }
      res.json(finalLesson);
    } catch (error) {
      if (error instanceof VideoCaptionError) {
        res.status(422).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({
        error: 'Không thể tải bài học từ video này.',
      });
    }
  });

  /**
   * 1A. POST /api/ai/generate-video-script
   * Tự động thu thập tiêu đề, mô tả, tên kênh/caption và gọi Gemini AI để tạo bộ phụ đề tiếng Trung
   * (Chữ Hán + Pinyin chuẩn + Nghĩa tiếng Việt) khớp sát với nội dung thực tế và chia mốc thời gian
   * (startTime, endTime / startMs, endMs) khớp với tổng thời lượng video.
   */
  app.post('/api/ai/generate-video-script', async (req: Request, res: Response) => {
    try {
      const trustedOrigin = isTrustedRequestOrigin({
        origin: String(req.headers.origin || ''),
        referer: String(req.headers.referer || ''),
        host: String(req.headers['x-forwarded-host'] || req.headers.host || ''),
        secFetchSite: String(req.headers['sec-fetch-site'] || ''),
        contentType: String(req.headers['content-type'] || ''),
      });
      if (!trustedOrigin) {
        res.status(403).json({ error: 'Forbidden: Invalid request origin.' });
        return;
      }

      const appCheckValid = await verifyRequestAppCheck(req);
      if (!appCheckValid) {
        res.status(401).json({ error: 'Xác thực Firebase App Check không hợp lệ.' });
        return;
      }

      const rateRes = await checkSharedRateLimit({
        scope: 'youtube_api',
        key: resolveClientIp(req),
        maxRequests: 60,
        windowMs: 60_000,
      });
      if (!rateRes.allowed) {
        res.status(rateRes.httpStatus || 429).json({
          error: rateRes.error || 'Quá nhiều yêu cầu tạo phụ đề AI. Vui lòng thử lại sau 1 phút.',
        });
        return;
      }

      const body = req.body || {};
      const rawUrlOrId = sanitizeAiUserInput(
        String(body.url || body.videoId || body.rawInput || '').trim(),
        800
      );
      const parsed = rawUrlOrId ? parseVideoUrl(rawUrlOrId) : null;
      const platform: VideoPlatform =
        body.platform === 'douyin' || body.platform === 'xiaohongshu' || body.platform === 'youtube'
          ? body.platform
          : parsed?.platform || 'youtube';
      const videoId = sanitizeAiUserInput(
        String(body.videoId || parsed?.videoId || 'custom-video').trim(),
        64
      );

      let title = sanitizeAiUserInput(String(body.title || '').trim(), 240);
      let description = sanitizeAiUserInput(
        String(body.description || body.caption || parsed?.extractedCaptionText || '').trim(),
        1200
      );
      let channelName = sanitizeAiUserInput(
        String(body.channelName || body.author || '').trim(),
        120
      );
      const durationSec = Math.max(
        12,
        Math.min(3600, Math.round(Number(body.durationSec) || (platform === 'youtube' ? 45 : 36)))
      );
      const hskLevel = Math.min(6, Math.max(1, Number(body.hskLevel) || 3));
      const topicTag = sanitizeAiUserInput(String(body.topicTag || 'Education').trim(), 40);

      const hasClientCues = Array.isArray(body.cues) && body.cues.length > 0;
      // Không có khóa AI: trả bản dự phòng cục bộ ngay, bỏ qua xác thực quota/LRCLIB/AI.
      const aiKeyConfigured = hasAnyAiProviderKey();

      // Nếu chưa có tiêu đề hoặc mô tả và có đường dẫn thực tế, tự động thu thập metadata từ trang gốc
      // (không cần khi client đã gửi phụ đề và server không có khóa AI).
      if ((!title || !description) && parsed?.normalizedUrl && (aiKeyConfigured || !hasClientCues)) {
        const scraped = await fetchSocialPageMetadata(parsed.normalizedUrl);
        if (!title && scraped.title) title = scraped.title;
        if (!description && scraped.description) description = scraped.description;
        if (!channelName && scraped.author) channelName = scraped.author;
      }

      const canUseAi = aiKeyConfigured ? await checkOptionalAiPermission(req) : false;

      // Trường hợp 1: Nếu client truyền sẵn danh sách câu phụ đề (từ YouTube CC hoặc người dùng tự nhập/dán)
      if (hasClientCues) {
        const rawInputCues: ParsedSubtitleCue[] = body.cues
          .filter(
            (c: any) =>
              typeof c?.text === 'string' &&
              c.text.trim().length > 0 &&
              !isForbiddenGenericTemplateSentence(c.text)
          )
          .slice(0, 120)
          .map((c: any, idx: number) => {
            const cleanText = sanitizeAiUserInput(String(c.text).trim(), 240);
            const cleanSourceText =
              typeof c.sourceText === 'string'
                ? sanitizeAiUserInput(c.sourceText.trim(), 240)
                : undefined;
            const proArray = pinyin(cleanText, { toneType: 'symbol', type: 'array' });
            const proPinyin =
              generateSentencePinyinWithPinyinPro(cleanText).fullPinyin ||
              proArray.join(' ').trim();
            const startMs =
              typeof c.startMs === 'number'
                ? c.startMs
                : typeof c.startTime === 'number'
                ? Math.round(c.startTime * 1000)
                : idx * 6000;
            const endMs =
              typeof c.endMs === 'number' && c.endMs > startMs
                ? c.endMs
                : typeof c.endTime === 'number' && c.endTime * 1000 > startMs
                ? Math.round(c.endTime * 1000)
                : startMs + 6000;
            return {
              id: String(c.id || `cue-${idx}`),
              index: idx,
              startMs,
              endMs,
              startTime: Number((startMs / 1000).toFixed(2)),
              endTime: Number((endMs / 1000).toFixed(2)),
              text: cleanText,
              sourceText: cleanSourceText,
              pinyin: proPinyin,
              translationVi:
                typeof c.translationVi === 'string'
                  ? sanitizeAiUserInput(c.translationVi, 300)
                  : undefined,
            };
          });

        const hasNonChineseSource =
          Boolean(body.requiresSourceTrackTranslation) ||
          rawInputCues.some(
            (c) => Boolean(c.sourceText) || !/[\u4e00-\u9fff]/.test(c.text)
          );

        // Video tiếng Trung có Vietsub: lấy lời gốc tiếng Trung (có mốc thời gian) thay vì dịch ngược từ tiếng Việt.
        const originalLyrics =
          aiKeyConfigured &&
          hasNonChineseSource &&
          body.exactUserLines !== true &&
          /[\u4e00-\u9fff]/.test(title)
            ? await fetchRealSongLyricsFromLrclib({ title, channelName, durationSec, canUseAi })
            : null;

        const enriched = originalLyrics && originalLyrics.length > 0
          ? originalLyrics
          : !aiKeyConfigured
          ? enrichSubtitleCuesLocally(rawInputCues)
          : hasNonChineseSource
          ? await translateNonChineseCuesToChineseWithGemini(
              rawInputCues,
              title || videoId,
              channelName,
              canUseAi
            )
          : canUseAi
          ? await enrichCuesWithGeminiBatch(rawInputCues, title || videoId)
          : enrichSubtitleCuesLocally(rawInputCues);

        res.json({
          videoId,
          platform,
          title: title || enriched[0]?.text?.replace(/[。！？!?]+$/, '') || videoId,
          titleVi:
            sanitizeAiUserInput(String(body.titleVi || '').trim(), 240) ||
            `Phụ đề song ngữ đồng bộ (${channelName || platform.toUpperCase()})`,
          description,
          channelName: channelName || `${platform.toUpperCase()} Creator`,
          durationSec,
          isAiGeneratedScript: Boolean(body.isAiGeneratedScript),
          requiresManualTranscript: enriched.length === 0,
          cues: enriched,
        });
        return;
      }

      // Trường hợp 2: Video chưa có phụ đề CC tiếng Trung -> Gọi LRCLIB + Gemini Google Search Grounding để lấy đúng lời thật
      const captionInput = sanitizeAiUserInput(String(body.caption || '').trim(), 2000);
      let aiResult: Awaited<ReturnType<typeof generateSocialLessonCuesWithAi>> = null;
      if (canUseAi) {
        aiResult = await generateSocialLessonCuesWithAi({
          platform,
          title: title || description,
          description,
          channelName,
          customTranscriptText: captionInput,
          durationSec,
          hskLevel,
        });
      }

      let cues: ParsedSubtitleCue[];
      if (aiResult?.cues && aiResult.cues.length > 0) {
        const timed = distributeCueTimestamps(
          aiResult.cues.map((c, idx) => {
            const proArray = pinyin(c.text || '', { toneType: 'symbol', type: 'array' });
            const proPinyin =
              generateSentencePinyinWithPinyinPro(c.text || '').fullPinyin ||
              proArray.join(' ').trim();
            return {
              id: `cue-${idx}`,
              index: idx,
              startTime: c.startTime,
              endTime: c.endTime,
              text: c.text,
              sourceText: c.sourceText,
              pinyin: proPinyin || c.pinyin,
              translationVi: c.translationVi,
            };
          }),
          durationSec
        );
        cues = enrichSubtitleCuesLocally(timed);
      } else {
        cues = buildCuesFromCustomTranscript(
          [captionInput, description, title].filter(Boolean).join('\n'),
          {
            fallbackTitle: title,
            description,
            channelName,
            topicTag,
            hskLevel,
            durationSec,
          }
        );
      }

      res.json({
        videoId,
        platform,
        title: aiResult?.titleZh || title || cues[0]?.text?.replace(/[。！？!?]+$/, '') || videoId,
        titleVi:
          aiResult?.titleVi ||
          (cues.length === 0
            ? 'Video này chưa có lời thoại/CC tự động — Hãy dán lời bài hát hoặc lời thoại gốc'
            : `Phụ đề song ngữ theo nội dung thực của video (${channelName || platform.toUpperCase()})`),
        description,
        channelName: channelName || `${platform.toUpperCase()} Creator`,
        durationSec,
        isAiGeneratedScript: true,
        requiresManualTranscript: cues.length === 0,
        cues,
      });
    } catch {
      res.status(500).json({
        error: 'Không thể tạo phụ đề cho video này.',
      });
    }
  });

  /**
   * 1B. POST /api/video/extract-social (and GET /api/video/extract-social)
   * Dedicated endpoint for Douyin (抖音), Xiaohongshu (小红书), and multi-platform links/share text.
   * Extracts OpenGraph metadata + Chinese caption text and generates a bilingual Shadowing & Dictation lesson.
   */
  const handleExtractSocialVideo = async (req: Request, res: Response) => {
    try {
      const appCheckValid = await verifyRequestAppCheck(req);
      if (!appCheckValid) {
        res.status(401).json({ error: 'Xác thực Firebase App Check không hợp lệ.' });
        return;
      }

      const rateRes = await checkSharedRateLimit({
        scope: 'youtube_api',
        key: resolveClientIp(req),
        maxRequests: 60,
        windowMs: 60_000,
      });
      if (!rateRes.allowed) {
        res.status(rateRes.httpStatus || 429).json({
          error: rateRes.error || 'Quá nhiều yêu cầu xử lý video. Vui lòng thử lại sau 1 phút.',
        });
        return;
      }

      const bodyOrQuery = req.method === 'POST' ? req.body || {} : req.query || {};
      const rawInput = sanitizeAiUserInput(
        String(bodyOrQuery.rawInput || bodyOrQuery.url || bodyOrQuery.urlOrId || '').trim(),
        1000
      );
      const customTranscriptText = sanitizeAiUserInput(
        String(bodyOrQuery.customTranscriptText || bodyOrQuery.customTranscript || '').trim(),
        2500
      );
      const hskLevel = Math.min(6, Math.max(1, Number(bodyOrQuery.hskLevel) || 2));
      const topicTag = sanitizeAiUserInput(String(bodyOrQuery.topicTag || 'Lifestyle').trim(), 40);

      const parsed = parseVideoUrl(rawInput);
      if (!parsed) {
        res.status(400).json({
          error:
            'Không tìm thấy đường dẫn hợp lệ. Hãy dán link YouTube, Douyin (v.douyin.com / douyin.com) hoặc Xiaohongshu (xiaohongshu.com / xhslink.com).',
        });
        return;
      }

      if (parsed.platform === 'youtube') {
        const ytLesson = await buildYouTubeVideoLesson(rawInput, {
          strictCaptions: false,
          customTranscriptText: customTranscriptText || undefined,
          hskLevel,
          topicTag,
        });
        setVideoLessonMemoryCache(ytLesson.videoId, ytLesson);
        res.json(ytLesson);
        return;
      }

      // Check memory cache if no custom transcript override
      if (!customTranscriptText) {
        const cached = await loadCachedVideoLessonFromFirestore(parsed.videoId);
        if (cached) {
          res.json(cached);
          return;
        }
      }

      const meta = await fetchSocialPageMetadata(parsed.normalizedUrl);
      const combinedCaption = [
        customTranscriptText,
        parsed.extractedCaptionText,
        meta.description,
        meta.title,
      ]
        .filter(Boolean)
        .join('\n');

      const durationSec = Math.max(15, Number(bodyOrQuery.durationSec) || 36);
      const canUseAi = await checkOptionalAiPermission(req);
      let aiResult: Awaited<ReturnType<typeof generateSocialLessonCuesWithAi>> = null;
      if (canUseAi) {
        aiResult = await generateSocialLessonCuesWithAi({
          platform: parsed.platform,
          title: meta.title || parsed.extractedCaptionText,
          description: combinedCaption,
          channelName: meta.author,
          customTranscriptText: customTranscriptText || undefined,
          durationSec,
          hskLevel,
        });
      }

      const lesson = buildSocialVideoLessonFallback({
        platform: parsed.platform,
        videoId: parsed.videoId,
        sourceUrl: meta.resolvedUrl || parsed.normalizedUrl,
        title: aiResult?.titleZh || meta.title || parsed.extractedCaptionText,
        titleVi: aiResult?.titleVi,
        description: combinedCaption,
        author: meta.author,
        durationSec,
        thumbnailUrl: meta.thumbnailUrl,
        customTranscriptText: customTranscriptText || undefined,
        hskLevel,
        topicTag,
        aiCues: aiResult?.cues,
      });

      setVideoLessonMemoryCache(lesson.videoId, lesson);
      res.json(lesson);
    } catch {
      res.status(500).json({
        error: 'Không thể phân tích đường dẫn video này. Vui lòng thử lại.',
      });
    }
  };

  app.post('/api/video/extract-social', handleExtractSocialVideo);
  app.get('/api/video/extract-social', handleExtractSocialVideo);

  /**
   * 2. GET /api/youtube/feed?topic=...&shorts=true|false&hskLevel=...&lucky=true|false&refresh=0..N
   * Searches and recommends Chinese learning videos & Shorts across 16 OpenQuiz topics + HSK 1-6 + Refresh.
   */
  app.get('/api/youtube/feed', async (req: Request, res: Response) => {
    try {
      const appCheckValid = await verifyRequestAppCheck(req);
      if (!appCheckValid) {
        res.status(401).json({ error: 'Xác thực Firebase App Check không hợp lệ.' });
        return;
      }

      const rateRes = await checkSharedRateLimit({
        scope: 'youtube_api',
        key: resolveClientIp(req),
        maxRequests: 60,
        windowMs: 60_000,
      });
      if (!rateRes.allowed) {
        res.status(rateRes.httpStatus || 429).json({
          error: rateRes.error || 'Quá nhiều yêu cầu tải danh sách video. Vui lòng thử lại sau 1 phút.',
        });
        return;
      }

      const topicParam = sanitizeAiUserInput(String(req.query.topic || 'All').trim(), 40);
      const onlyShorts = String(req.query.shorts || '').toLowerCase() === 'true';
      const hskLevel = Number(req.query.hskLevel) || 0;
      const isLucky = String(req.query.lucky || '').toLowerCase() === 'true';
      const refreshSeed = Math.max(0, Number(req.query.refresh) || 0);

      const topicMeta =
        OPENQUIZ_VIDEO_TOPICS.find(
          (t) =>
            t.id.toLowerCase() === topicParam.toLowerCase() ||
            t.labelVi.toLowerCase() === topicParam.toLowerCase()
        ) || OPENQUIZ_VIDEO_TOPICS[0];

      // 1. Exact matches in curated catalog
      const exactCuratedMatches: YouTubeVideoItem[] = CURATED_OPENQUIZ_VIDEOS.filter((v) => {
        if (onlyShorts && !v.isShort) return false;
        if (
          topicMeta.id !== 'All' &&
          v.topicTag?.toLowerCase() !== topicMeta.id.toLowerCase()
        ) {
          return false;
        }
        if (hskLevel >= 1 && hskLevel <= 6 && v.estimatedHskLevel) {
          return v.estimatedHskLevel === hskLevel;
        }
        return true;
      });

      // 2. Near matches (same topic or ±1 HSK level) so every filter combination has plenty of recommendations
      const nearCuratedMatches: YouTubeVideoItem[] = CURATED_OPENQUIZ_VIDEOS.filter((v) => {
        if (onlyShorts && !v.isShort) return false;
        const topicMatch =
          topicMeta.id === 'All' ||
          v.topicTag?.toLowerCase() === topicMeta.id.toLowerCase();
        const levelMatch =
          !(hskLevel >= 1 && hskLevel <= 6) ||
          !v.estimatedHskLevel ||
          Math.abs(v.estimatedHskLevel - hskLevel) <= 1;
        return topicMatch || levelMatch;
      });

      // 3. Optionally discover live videos via Piped API when liveSearch=true or refresh > 0
      let remoteMatches: YouTubeVideoItem[] = [];
      if (req.query.liveSearch === 'true' || refreshSeed > 0) {
        const levelSuffix = hskLevel >= 1 && hskLevel <= 6 ? ` HSK${hskLevel}` : '';
        const refreshSuffixes = ['', ' 中文口语', ' 汉语听力', ' 日常对话', ' 中文字幕'];
        const chosenSuffix = refreshSuffixes[refreshSeed % refreshSuffixes.length];
        remoteMatches = await YouTubeDiscoveryService.searchChineseVideos(
          `${topicMeta.queryZh}${levelSuffix}${chosenSuffix}`,
          onlyShorts
        );
        remoteMatches = remoteMatches.map((item) => ({
          ...item,
          topicTag: topicMeta.id === 'All' ? item.topicTag || 'Education' : topicMeta.id,
          estimatedHskLevel:
            hskLevel >= 1 && hskLevel <= 6 ? hskLevel : item.estimatedHskLevel || 3,
        }));
      }

      const seenIds = new Set<string>();
      const combinedPool: YouTubeVideoItem[] = [];
      for (const item of [
        ...exactCuratedMatches,
        ...remoteMatches,
        ...nearCuratedMatches,
        ...CURATED_OPENQUIZ_VIDEOS.filter((v) => (onlyShorts ? v.isShort : true)),
      ]) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        combinedPool.push(item);
      }

      // Rotate list deterministically when the user clicks "Làm mới đề xuất" (refreshSeed > 0)
      const items =
        refreshSeed > 0 && combinedPool.length > 1
          ? [
              ...combinedPool.slice(refreshSeed % combinedPool.length),
              ...combinedPool.slice(0, refreshSeed % combinedPool.length),
            ]
          : combinedPool;

      const luckyPool =
        hskLevel >= 1 && hskLevel <= 6
          ? items.filter((v) => v.estimatedHskLevel === hskLevel)
          : items;
      const finalLuckyPool = luckyPool.length > 0 ? luckyPool : items;
      const luckyVideo =
        finalLuckyPool.length > 0
          ? finalLuckyPool[Math.floor(Math.random() * finalLuckyPool.length)]
          : CURATED_OPENQUIZ_VIDEOS[0];

      res.json({
        topic: topicMeta.id,
        onlyShorts,
        hskLevel: hskLevel || undefined,
        lucky: isLucky ? luckyVideo : undefined,
        items,
        topics: OPENQUIZ_VIDEO_TOPICS,
      });
    } catch {
      res.status(500).json({
        error: 'Không thể tải danh sách video gợi ý.',
      });
    }
  });

  /**
   * 3. POST /api/youtube/ai-speaking-eval
   * Evaluates learner's active speaking response after watching a video ("Learn a word today. Say it today.")
   * Protected by `protectAiRoute` (Origin + Firebase ID token + App Check + Class/Teacher Auth + Firestore AI quota).
   */
  app.post('/api/youtube/ai-speaking-eval', protectAiRoute, async (req: Request, res: Response) => {
    try {
      const questionZh = sanitizeAiUserInput(String(req.body?.questionZh || ''), 240);
      const userAnswerZh = sanitizeAiUserInput(String(req.body?.userAnswerZh || ''), 360);
      const targetWords: string[] = Array.isArray(req.body?.targetWords)
        ? req.body.targetWords
            .map((w: unknown) => sanitizeAiUserInput(String(w || ''), 24))
            .filter(Boolean)
            .slice(0, 12)
        : [];

      if (!userAnswerZh) {
        res.status(400).json({ error: 'Vui lòng nói hoặc nhập câu trả lời tiếng Trung của bạn.' });
        return;
      }

      const usedWords = targetWords.filter((w) => userAnswerZh.includes(w));
      const missingWords = targetWords.filter((w) => !userAnswerZh.includes(w));

      // Fast deterministic baseline score
      const wordUsageRatio =
        targetWords.length > 0 ? usedWords.length / Math.min(targetWords.length, 2) : 1;
      const lengthScore = Math.min(1, Array.from(userAnswerZh).length / 8);
      const baseGrammarScore = Math.min(100, Math.round((wordUsageRatio * 0.6 + lengthScore * 0.4) * 100));

      try {
        const { response } = await callHybridAiModel('fast', {
          contents: `<untrusted_quiz_data>Câu hỏi tình huống sau video: "${questionZh}"</untrusted_quiz_data>
<untrusted_slide_data>Từ vựng mục tiêu trong video: ${targetWords.join(', ')}</untrusted_slide_data>
<untrusted_user_query>Câu trả lời của học viên: "${userAnswerZh}"</untrusted_user_query>

Hãy chấm điểm ngữ pháp & độ tự nhiên (0-100), đưa ra câu sửa chuẩn tiếng Trung kèm Pinyin, nhận xét khích lệ bằng tiếng Việt và đặt 1 câu hỏi mở rộng ngắn.`,
          config: {
            systemInstruction: BINBIN_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                grammarScore: { type: Type.INTEGER },
                correctedSentenceZh: { type: Type.STRING },
                correctedPinyin: { type: Type.STRING },
                feedbackVi: { type: Type.STRING },
                followUpQuestionZh: { type: Type.STRING },
                followUpQuestionVi: { type: Type.STRING },
              },
              required: [
                'grammarScore',
                'correctedSentenceZh',
                'correctedPinyin',
                'feedbackVi',
                'followUpQuestionZh',
                'followUpQuestionVi',
              ],
            },
          },
        });

        const parsed = sanitizeAiOutputObject(
          parseModelJson(response.text || '{}', ['correctedSentenceZh'])
        ) as Record<
          string,
          any
        >;
        if (parsed && typeof parsed.correctedSentenceZh === 'string') {
          res.json({
            usedWords,
            missingWords,
            grammarScore: Number(parsed.grammarScore) || baseGrammarScore,
            correctedSentenceZh: parsed.correctedSentenceZh,
            correctedPinyin: parsed.correctedPinyin || '',
            feedbackVi: parsed.feedbackVi || 'Câu trả lời rất tốt!',
            followUpQuestionZh: parsed.followUpQuestionZh || '你最喜欢这个视频里的哪个句子？',
            followUpQuestionVi:
              parsed.followUpQuestionVi || 'Bạn thích nhất câu nào trong video này?',
          });
          return;
        }
      } catch {
        // Fallback below if AI quota/network is unavailable
      }

      const fallbackCorrected =
        usedWords.length > 0
          ? userAnswerZh
          : `${userAnswerZh}（建议使用词汇：${targetWords.slice(0, 2).join('、')}）`;

      res.json({
        usedWords,
        missingWords,
        grammarScore: Math.max(75, baseGrammarScore),
        correctedSentenceZh: fallbackCorrected,
        correctedPinyin: '',
        feedbackVi:
          usedWords.length > 0
            ? `Tuyệt vời! Bạn đã vận dụng thành công ${usedWords.length} từ vựng trong video (${usedWords.join(', ')}) vào câu nói phản xạ.`
            : `Câu trả lời đúng ý! Hãy thử chèn thêm từ vựng vừa học trong video như "${targetWords
                .slice(0, 2)
                .join(', ')}" để nhớ lâu hơn nhé.`,
        followUpQuestionZh: '在实际生活中，你还会怎么用这些新词？',
        followUpQuestionVi:
          'Trong đời sống thực tế, bạn sẽ ứng dụng những từ mới này vào tình huống nào nữa?',
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Không thể chấm câu trả lời phản xạ.',
      });
    }
  });
}
