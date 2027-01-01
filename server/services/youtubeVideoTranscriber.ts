/**
 * Phụ đề cho video YouTube không có phụ đề (hoặc máy chủ không tải được phụ đề):
 * gửi link YouTube cho Gemini để mô hình nghe tiếng của video, chép lại lời thoại
 * kèm mốc thời gian, dịch sang tiếng Trung giản thể và tiếng Việt.
 *
 * Gemini API nhận link YouTube công khai như một phần `fileData` của yêu cầu.
 * Video riêng tư, không công khai hoặc giới hạn độ tuổi sẽ không xử lý được.
 * Pinyin không lấy từ mô hình: phía gọi tạo pinyin bằng pinyin-pro (enrichSubtitleCuesLocally).
 */
import { callGeminiModel, getGeminiClient, getGeminiCallOverrideForTesting, parseModelJson } from './geminiAiService';
import { sanitizeForLog } from './storeAndGradingService';

/** Video dài hơn giới hạn này không gửi cho Gemini, để giữ chi phí và thời gian xử lý. */
export const MAX_TRANSCRIBE_DURATION_SEC = 10 * 60;
/** Hàm /api trên Vercel dừng sau 60 giây (vercel.json), nên lần chép phải xong trước đó. */
export const TRANSCRIBE_TIMEOUT_MS = 40_000;
/** Số câu tối đa giữ lại từ một lần chép. */
export const MAX_TRANSCRIBED_CUES = 240;

export interface TranscribedCue {
  startTime: number;
  endTime: number;
  /** Câu tiếng Trung giản thể. Nếu video nói tiếng Trung thì là lời gốc. */
  text: string;
  /** Lời gốc khi video không nói tiếng Trung. */
  sourceText?: string;
  translationVi: string;
}

export interface TranscriptionResult {
  /** Mã ngôn ngữ nói trong video theo mô hình, ví dụ "zh", "vi", "en". */
  spokenLanguage: string;
  cues: TranscribedCue[];
}

const HANZI = /[㐀-鿿]/;

function buildPrompt(durationSec: number | undefined): string {
  const durationLine = durationSec ? `Video dài khoảng ${Math.round(durationSec)} giây.` : '';
  return `Hãy nghe phần âm thanh của video này và chép lại lời nói hoặc lời hát thật trong video. ${durationLine}
Yêu cầu:
1. Chỉ chép những gì thật sự được nói hoặc hát. Không thêm, không tóm tắt, không bịa câu.
2. Chia thành từng câu ngắn (tối đa khoảng 20 chữ Hán mỗi câu), mỗi câu có startTime và endTime tính bằng giây, khớp với lúc câu đó được nói.
3. "text": câu bằng tiếng Trung giản thể. Nếu video nói tiếng Trung, chép đúng lời gốc. Nếu video nói ngôn ngữ khác, dịch sát nghĩa sang tiếng Trung giản thể tự nhiên.
4. "sourceText": lời gốc khi video không nói tiếng Trung. Bỏ trống nếu video nói tiếng Trung.
5. "translationVi": dịch câu đó sang tiếng Việt.
6. Nếu video không có lời nói hoặc lời hát (chỉ có nhạc nền, tiếng động), trả về "cues": [].
Chỉ trả về một đối tượng JSON: {"spokenLanguage": "zh", "cues": [{"startTime": 0.0, "endTime": 2.4, "text": "...", "sourceText": "", "translationVi": "..."}]}`;
}

function toSeconds(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(':').map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** Kiểm tra và làm sạch kết quả của mô hình. Bỏ câu thiếu chữ Hán, mốc thời gian sai hoặc ngoài thời lượng video. */
export function sanitizeTranscription(raw: unknown, durationSec?: number): TranscriptionResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { spokenLanguage?: unknown; cues?: unknown };
  if (!Array.isArray(obj.cues)) return null;
  const limit = durationSec && durationSec > 0 ? durationSec + 2 : Number.POSITIVE_INFINITY;

  const cues: TranscribedCue[] = [];
  let lastStart = -1;
  for (const item of obj.cues.slice(0, MAX_TRANSCRIBED_CUES)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const text = typeof c.text === 'string' ? c.text.trim() : '';
    const start = toSeconds(c.startTime);
    let end = toSeconds(c.endTime);
    if (!text || !HANZI.test(text) || start === null || start < 0 || start > limit) continue;
    if (start < lastStart) continue;
    if (end === null || end <= start) end = start + 2;
    end = Math.min(end, limit);
    lastStart = start;
    const sourceText = typeof c.sourceText === 'string' ? c.sourceText.trim() : '';
    cues.push({
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
      text,
      sourceText: sourceText && sourceText !== text ? sourceText : undefined,
      translationVi: typeof c.translationVi === 'string' ? c.translationVi.trim() : '',
    });
  }
  if (cues.length === 0) return null;
  const spokenLanguage =
    typeof obj.spokenLanguage === 'string' && obj.spokenLanguage.trim()
      ? obj.spokenLanguage.trim().toLowerCase()
      : 'unknown';
  return { spokenLanguage, cues };
}

/**
 * Trả về phụ đề đã chép, hoặc null khi không có Gemini, video quá dài,
 * mô hình không xử lý được video, hoặc video không có lời.
 */
export async function transcribeYouTubeVideoWithGemini(params: {
  videoId: string;
  durationSec?: number;
  /** Thời gian chờ tối đa. Phía gọi truyền thời gian còn lại của yêu cầu. */
  timeoutMs?: number;
}): Promise<TranscriptionResult | null> {
  const { videoId, durationSec } = params;
  const timeoutMs = Math.min(params.timeoutMs ?? TRANSCRIBE_TIMEOUT_MS, TRANSCRIBE_TIMEOUT_MS);
  if (timeoutMs < 8_000) return null;
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  if (durationSec && durationSec > MAX_TRANSCRIBE_DURATION_SEC) return null;

  const client = getGeminiClient();
  if (!client && !getGeminiCallOverrideForTesting()) return null;

  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('transcribe_timeout')), timeoutMs);
    });
    const call = callGeminiModel(client as never, 'chat', {
      contents: [
        {
          role: 'user',
          parts: [
            { fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}` } },
            { text: buildPrompt(durationSec) },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        maxOutputTokens: 16_384,
        temperature: 0.1,
      },
    });
    const { response } = await Promise.race([call, timeout]).finally(() => clearTimeout(timer));
    // Không cắt theo durationSec: khi máy chủ không đọc được thời lượng, đó chỉ là giá trị ước đoán.
    return sanitizeTranscription(parseModelJson<unknown>(response?.text, null));
  } catch (err) {
    console.warn(
      '[video-transcribe] Gemini could not transcribe',
      videoId,
      sanitizeForLog(err).slice(0, 160)
    );
    return null;
  }
}
