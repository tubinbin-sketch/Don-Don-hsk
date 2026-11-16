import { Express, Request, Response } from 'express';
import { Type } from '@google/genai';
import { adminDb } from '../services/storeAndGradingService';
import {
  BINBIN_SYSTEM_INSTRUCTION,
  getAiDailyLimit,
  parseModelJson,
  sanitizeAiOutputObject,
  sanitizeAiUserInput,
} from '../services/geminiAiService';
import {
  checkAndIncrementAiFirestoreQuota,
  checkSharedRateLimit,
  extractBearerToken,
  isUserAuthorizedForAi,
  protectAiRoute,
  resolveClientIp,
  verifyFirebaseIdToken,
  verifyRequestAppCheck,
} from '../middleware/authAndRateLimitMiddleware';
import { callHybridAiModel } from './hanziAndAiRoutes';
import {
  buildYouTubeVideoLesson,
  VideoCaptionError,
  CURATED_OPENQUIZ_LESSONS,
  CURATED_OPENQUIZ_VIDEOS,
  enrichSubtitleCuesLocally,
  extractVideoWordSet,
  extractYouTubeVideoId,
  OPENQUIZ_VIDEO_TOPICS,
  type ParsedSubtitleCue,
  type VideoLessonPayload,
  type YouTubeVideoItem,
  YouTubeDiscoveryService,
} from '../../src/utils/don_don_hsk_youtube_openquiz_engine';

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
  if (mem && mem.expiresAt > Date.now()) {
    return mem.payload;
  }
  try {
    const snap = await adminDb.collection('videoLessons').doc(videoId).get();
    if (snap.exists) {
      const data = snap.data() as VideoLessonPayload | undefined;
      if (data && data.videoId === videoId && Array.isArray(data.cues) && data.cues.length > 0) {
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
  const batchSlice = cues.slice(0, 16);
  try {
    const promptLines = batchSlice
      .map((c, idx) => `${idx}. ${sanitizeAiUserInput(c.text, 160)}`)
      .join('\n');

    const { response } = await callHybridAiModel('fast', {
      contents: `Bạn là chuyên gia ngôn ngữ học tiếng Trung HSK. Hãy dịch và phiên âm Pinyin chuẩn ngữ cảnh cho các câu phụ đề của video "${sanitizeAiUserInput(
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

    const parsed = sanitizeAiOutputObject(
      parseModelJson(response.text || '{}', ['items'])
    ) as {
      items?: Array<{ index?: number; pinyin?: string; translationVi?: string }>;
    };

    if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
      const byIdx = new Map<number, { pinyin?: string; translationVi?: string }>();
      for (const item of parsed.items) {
        if (typeof item?.index === 'number') {
          byIdx.set(item.index, item);
        }
      }
      const merged = cues.map((cue, idx) => {
        const aiItem = byIdx.get(idx);
        return {
          ...cue,
          pinyin: aiItem?.pinyin?.trim() || cue.pinyin,
          translationVi: aiItem?.translationVi?.trim() || cue.translationVi,
        };
      });
      return enrichSubtitleCuesLocally(merged);
    }
  } catch {
    // Fallback to local enrichment when Gemini/Anthropic is unavailable
  }
  return enrichSubtitleCuesLocally(cues);
}

export function registerYouTubeOpenQuizRoutes(app: Express): void {
  /**
   * 1. GET /api/youtube/lesson?urlOrId=...
   * Extracts videoId, fetches YouTube captionTracks (ANDROID_VR, WEB_EMBEDDED_PLAYER, IOS) & SponsorBlock segments,
   * enriches Pinyin + Vietnamese meaning + HSK words + Tone Sandhi hints, and caches in Firestore `videoLessons/{videoId}`.
   */
  app.get('/api/youtube/lesson', async (req: Request, res: Response) => {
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
        200
      );
      const videoId = extractYouTubeVideoId(rawUrlOrId);
      if (!videoId) {
        res.status(400).json({
          error:
            'Link hoặc mã video YouTube không hợp lệ. Hỗ trợ watch?v=, youtu.be/, /shorts/, /embed/ hoặc ID 11 ký tự.',
        });
        return;
      }

      // 1. Check Curated OpenQuiz Lessons first for instant zero-latency response
      if (CURATED_OPENQUIZ_LESSONS[videoId]) {
        res.json(CURATED_OPENQUIZ_LESSONS[videoId]);
        return;
      }

      // 2. Check Firestore / Memory Cache
      const cached = await loadCachedVideoLessonFromFirestore(videoId);
      if (cached) {
        res.json(cached);
        return;
      }

      // 3. Build lesson from YouTube InnerTube + SponsorBlock
      const rawLesson = await buildYouTubeVideoLesson(videoId);

      // Gate paid AI batch enrichment behind verified authentication + AI authorization + quota
      const bearerToken = extractBearerToken(
        typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
      );
      let canUseAiEnrichment = false;
      if (bearerToken) {
        try {
          const verifiedUser = await verifyFirebaseIdToken(bearerToken);
          if (verifiedUser?.uid) {
            const authorized = await isUserAuthorizedForAi(verifiedUser);
            if (authorized) {
              const quota = await checkAndIncrementAiFirestoreQuota(
                verifiedUser.uid,
                getAiDailyLimit()
              );
              canUseAiEnrichment = quota.allowed;
            }
          }
        } catch {
          canUseAiEnrichment = false;
        }
      }

      const enrichedCues = canUseAiEnrichment
        ? await enrichCuesWithGeminiBatch(rawLesson.cues, rawLesson.title)
        : enrichSubtitleCuesLocally(rawLesson.cues);
      const wordSet = extractVideoWordSet(enrichedCues);
      const topWords = wordSet.slice(0, 4).map((w) => w.word);

      const finalLesson: VideoLessonPayload = {
        ...rawLesson,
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

      if (canUseAiEnrichment) {
        await saveVideoLessonToFirestoreCache(finalLesson);
      } else {
        setVideoLessonMemoryCache(finalLesson.videoId, finalLesson);
      }
      res.json(finalLesson);
    } catch (error) {
      if (error instanceof VideoCaptionError) {
        res.status(422).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({
        error: 'Không thể tải bài học từ video YouTube này.',
      });
    }
  });

  /**
   * 2. GET /api/youtube/feed?topic=...&shorts=true|false&hskLevel=...&lucky=true|false
   * Searches and recommends Chinese learning videos & Shorts across 16 OpenQuiz topics + "I'm Feeling Lucky".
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

      const topicMeta =
        OPENQUIZ_VIDEO_TOPICS.find(
          (t) =>
            t.id.toLowerCase() === topicParam.toLowerCase() ||
            t.labelVi.toLowerCase() === topicParam.toLowerCase()
        ) || OPENQUIZ_VIDEO_TOPICS[0];

      // Filter curated catalog first
      let curatedMatches: YouTubeVideoItem[] = CURATED_OPENQUIZ_VIDEOS.filter((v) => {
        if (onlyShorts && !v.isShort) return false;
        if (
          topicMeta.id !== 'All' &&
          v.topicTag?.toLowerCase() !== topicMeta.id.toLowerCase()
        ) {
          return false;
        }
        if (hskLevel >= 1 && hskLevel <= 6 && v.estimatedHskLevel) {
          return Math.abs(v.estimatedHskLevel - hskLevel) <= 1;
        }
        return true;
      });

      if (curatedMatches.length === 0) {
        curatedMatches = CURATED_OPENQUIZ_VIDEOS.filter((v) =>
          onlyShorts ? v.isShort : true
        );
      }

      // Optionally discover additional videos via Piped API when a specific query/topic is requested
      let remoteMatches: YouTubeVideoItem[] = [];
      if (req.query.liveSearch === 'true') {
        remoteMatches = await YouTubeDiscoveryService.searchChineseVideos(
          topicMeta.queryZh,
          onlyShorts
        );
      }

      const seenIds = new Set<string>();
      const items: YouTubeVideoItem[] = [];
      for (const item of [...curatedMatches, ...remoteMatches]) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        items.push(item);
      }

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
