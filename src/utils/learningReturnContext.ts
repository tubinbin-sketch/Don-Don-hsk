export interface LearningReturnContext {
  /** Đường dẫn cơ sở (VD: /shadowing, /hoc, /tu-dien) */
  route: string;
  /** Đường dẫn đầy đủ kèm query string (VD: /shadowing?che-do=passage&bai=tho-tinh-da-tu&cau=2) */
  path: string;
  /** Mã bài học / bài đọc / video / slide đang mở */
  itemId?: string;
  /** Mốc thời gian đang phát video (giây) nếu quay về từ Video Hub */
  timestamp?: number;
  /** Chỉ số câu đang luyện (0-based) nếu quay về từ Shadowing / Video */
  sentenceIndex?: number;
  /** Nhãn thân thiện hiển thị trên nút quay lại (VD: Bài đọc Shadowing) */
  label: string;
  /** Ngữ cảnh phụ ngắn gọn (VD: 静夜思 · Câu 2) */
  subtitle?: string;
  /** Thời điểm lưu ngữ cảnh */
  savedAt: number;
}

const STORAGE_KEY_RETURN_CONTEXT = 'hanmengyang_return_context_v1';
export const RETURN_CONTEXT_EVENT = 'hanu_return_context_updated';

let memoryFallback: LearningReturnContext | null = null;

function dispatchChange(ctx: LearningReturnContext | null) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(RETURN_CONTEXT_EVENT, { detail: ctx }));
  } catch {
    // ignore event errors in non-DOM test environments
  }
}

export function buildReturnPath(
  ctx: Pick<LearningReturnContext, 'path' | 'route' | 'itemId' | 'timestamp' | 'sentenceIndex'>
): string {
  const basePath = ctx.path || ctx.route || '/';
  const [pathname, rawSearch = ''] = basePath.split('?');
  const params = new URLSearchParams(rawSearch);

  if (pathname === '/shadowing') {
    if (ctx.itemId && !params.has('bai') && !params.has('video')) {
      if (params.get('che-do') === 'video') {
        params.set('video', ctx.itemId);
      } else {
        params.set('bai', ctx.itemId);
      }
    }
    if (typeof ctx.sentenceIndex === 'number' && ctx.sentenceIndex >= 0 && !params.has('cau')) {
      params.set('cau', String(ctx.sentenceIndex));
    }
    if (typeof ctx.timestamp === 'number' && ctx.timestamp > 0 && !params.has('t')) {
      params.set('t', String(Math.floor(ctx.timestamp)));
    }
  } else if (pathname === '/hoc' && ctx.itemId && !params.has('slide')) {
    params.set('slide', ctx.itemId);
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function saveLearningReturnContext(
  ctx: Omit<LearningReturnContext, 'savedAt' | 'route'> & { route?: string }
): LearningReturnContext {
  const rawRoute = ctx.route || ctx.path.split('?')[0] || '/';
  const normalizedPath = buildReturnPath({
    route: rawRoute,
    path: ctx.path,
    itemId: ctx.itemId,
    timestamp: ctx.timestamp,
    sentenceIndex: ctx.sentenceIndex,
  });

  const entry: LearningReturnContext = {
    route: rawRoute,
    path: normalizedPath,
    itemId: ctx.itemId,
    timestamp: ctx.timestamp,
    sentenceIndex: ctx.sentenceIndex,
    label: ctx.label,
    subtitle: ctx.subtitle,
    savedAt: Date.now(),
  };
  memoryFallback = entry;
  try {
    sessionStorage.setItem(STORAGE_KEY_RETURN_CONTEXT, JSON.stringify(entry));
  } catch {
    // ignore storage errors
  }
  dispatchChange(entry);
  return entry;
}

export function getLearningReturnContext(): LearningReturnContext | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_RETURN_CONTEXT);
    if (!raw) return memoryFallback;
    const parsed = JSON.parse(raw) as Partial<LearningReturnContext>;
    if (parsed && typeof parsed.path === 'string' && typeof parsed.label === 'string') {
      return {
        route: parsed.route || parsed.path.split('?')[0] || '/',
        path: parsed.path,
        itemId: parsed.itemId,
        timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : undefined,
        sentenceIndex: typeof parsed.sentenceIndex === 'number' ? parsed.sentenceIndex : undefined,
        label: parsed.label,
        subtitle: parsed.subtitle,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      };
    }
  } catch {
    // fall through to memory fallback
  }
  return memoryFallback;
}

export function clearLearningReturnContext(): void {
  memoryFallback = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY_RETURN_CONTEXT);
  } catch {
    // ignore storage errors
  }
  dispatchChange(null);
}
