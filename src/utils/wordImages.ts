/**
 * Ảnh minh họa cho từ đang tra.
 *
 * Nguồn: Wikipedia tiếng Trung (API công khai, có CORS). Dùng đúng chữ Hán làm
 * tên trang nên từ cụ thể ("熊猫", "自行车") có ảnh sát nghĩa, còn từ trừu tượng
 * thường không có trang hoặc không có ảnh — khi đó trả về null để giao diện
 * dùng tranh cục bộ. Ảnh Wikipedia phải ghi công, nên hàm này
 * lấy luôn tác giả và giấy phép của đúng tệp ảnh đó.
 *
 * Kết quả (kể cả "không có ảnh") được nhớ trong localStorage 30 ngày để không
 * gọi mạng lại và để tra từ vẫn chạy khi offline.
 */

export interface WordImage {
  /** Ảnh đã co nhỏ, dùng để hiển thị. */
  url: string;
  /** Tác giả, đã bỏ thẻ HTML. */
  author: string;
  license: string;
  /** Trang mô tả tệp trên Wikimedia, để người xem kiểm tra nguồn. */
  pageUrl: string;
}

interface CacheRecord {
  at: number;
  image: WordImage | null;
}

const CACHE_KEY = 'hanu_word_images_v1';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHED = 400;
const TIMEOUT_MS = 4500;
const WIKI_API = 'https://zh.wikipedia.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

const memory = new Map<string, WordImage | null>();
const inflight = new Map<string, Promise<WordImage | null>>();

function readCache(): Record<string, CacheRecord> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, CacheRecord>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCache(store: Record<string, CacheRecord>): void {
  try {
    const keys = Object.keys(store);
    if (keys.length > MAX_CACHED) {
      // Bỏ những mục cũ nhất để localStorage không phình ra.
      keys
        .sort((a, b) => (store[a]?.at || 0) - (store[b]?.at || 0))
        .slice(0, keys.length - MAX_CACHED)
        .forEach((key) => delete store[key]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(store));
  } catch {
    // Hết dung lượng hoặc bị chặn: chỉ là không nhớ được, không phải lỗi.
  }
}

function cachedImage(word: string): { hit: boolean; image: WordImage | null } {
  if (memory.has(word)) return { hit: true, image: memory.get(word) ?? null };
  const record = readCache()[word];
  if (record && Date.now() - record.at < TTL_MS) {
    memory.set(word, record.image);
    return { hit: true, image: record.image };
  }
  return { hit: false, image: null };
}

function remember(word: string, image: WordImage | null): void {
  memory.set(word, image);
  const store = readCache();
  store[word] = { at: Date.now(), image };
  writeCache(store);
}

function stripHtml(text: string): string {
  return (text || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getJson(url: string): Promise<unknown | null> {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), TIMEOUT_MS)
    : (null as unknown as ReturnType<typeof setTimeout>);
  try {
    const response = await fetch(url, {
      signal: controller?.signal,
      // API công khai, không gửi kèm cookie hay thông tin người học.
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface WikiPage {
  thumbnail?: { source?: string };
  pageimage?: string;
  missing?: string;
}

async function findThumbnail(word: string): Promise<{ url: string; file: string } | null | undefined> {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'pageimages',
    piprop: 'thumbnail|name',
    pithumbsize: '640',
    titles: word,
    redirects: '1',
    format: 'json',
    formatversion: '2',
    origin: '*',
  });
  const data = (await getJson(`${WIKI_API}?${params}`)) as { query?: { pages?: WikiPage[] } } | null;
  // Network failures and rate limits are transient, not 30-day negative results.
  if (!data?.query?.pages) return undefined;
  const page = data.query.pages[0];
  const url = page?.thumbnail?.source;
  if (!page || page.missing || !url) return null;
  // Wikimedia also serves thumbnail paths on thumb.wikimedia.org. Use the
  // equivalent upload host already allowed by the site's img-src policy.
  return {
    url: url.replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/'),
    file: page.pageimage || '',
  };
}

interface CommonsInfo {
  imageinfo?: Array<{
    descriptionurl?: string;
    extmetadata?: Record<string, { value?: string }>;
  }>;
}

async function findCredit(file: string): Promise<{ author: string; license: string; pageUrl: string }> {
  const fallback = {
    author: 'Wikimedia Commons',
    license: 'xem trang nguồn',
    pageUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  };
  if (!file) return { ...fallback, pageUrl: 'https://commons.wikimedia.org/' };
  const params = new URLSearchParams({
    action: 'query',
    titles: `File:${file}`,
    prop: 'imageinfo',
    iiprop: 'extmetadata|url',
    format: 'json',
    formatversion: '2',
    origin: '*',
  });
  const data = (await getJson(`${COMMONS_API}?${params}`)) as { query?: { pages?: CommonsInfo[] } } | null;
  const info = data?.query?.pages?.[0]?.imageinfo?.[0];
  const meta = info?.extmetadata || {};
  return {
    author: stripHtml(meta.Artist?.value || '') || fallback.author,
    license: stripHtml(meta.LicenseShortName?.value || '') || fallback.license,
    pageUrl: info?.descriptionurl || fallback.pageUrl,
  };
}

/**
 * Ảnh minh họa cho một từ, hoặc null khi không có ảnh phù hợp / đang offline.
 * Không bao giờ ném lỗi: giao diện vẫn dùng được khi mất mạng.
 */
export async function fetchWordImage(word: string): Promise<WordImage | null> {
  const clean = (word || '').trim();
  if (!clean) return null;

  const cached = cachedImage(clean);
  if (cached.hit) return cached.image;

  const existing = inflight.get(clean);
  if (existing) return existing;

  const task = (async () => {
    const found = await findThumbnail(clean);
    if (found === undefined) return null;
    if (!found) {
      remember(clean, null);
      return null;
    }
    const credit = await findCredit(found.file);
    const image: WordImage = { url: found.url, ...credit };
    remember(clean, image);
    return image;
  })()
    .catch(() => null)
    .finally(() => inflight.delete(clean));

  inflight.set(clean, task);
  return task;
}

/** Ảnh đã nhớ sẵn, dùng để hiện ngay không chờ mạng. */
export function peekWordImage(word: string): WordImage | null {
  return cachedImage((word || '').trim()).image;
}

/** Dùng trong test để bắt đầu lại từ trạng thái trống. */
export function clearWordImageCache(): void {
  memory.clear();
  inflight.clear();
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // không sao
  }
}
