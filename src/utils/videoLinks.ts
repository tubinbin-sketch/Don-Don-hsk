export type VideoPlatform = 'youtube' | 'douyin' | 'xiaohongshu';

export interface ParsedVideoUrlResult {
  platform: VideoPlatform;
  videoId: string;
  normalizedUrl: string;
  isShort: boolean;
  extractedCaptionText?: string;
}

function cleanMobileShareCaption(rawInput: string, matchedUrl: string): string {
  const withoutUrl = rawInput.replace(matchedUrl, ' ');
  return withoutUrl
    .replace(/\b\d+\.\d+\s*[A-Za-z@#*:/]+/g, ' ')
    .replace(
      /复制打开抖音[，,、\s]*看看|复制此链接[，,、\s]*打开[^\s，。！？]*|打开抖音搜索|直接打开|长按复制此条消息|打开小红书|小红书分享|来自小红书|发布了一篇小红书笔记|快来看吧/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export const platformNames = { youtube: 'YouTube', douyin: 'Douyin', xiaohongshu: 'Xiaohongshu' } as const;

/** Accept a shared post, including the copy supplied by the mobile app. */
export function parseVideoUrl(input: string): ParsedVideoUrlResult | null {
  const raw = input?.trim();
  if (!raw || raw.length > 10000) return null;
  if (/^[\w-]{11}$/.test(raw)) {
    return { platform: 'youtube', videoId: raw, normalizedUrl: 'https://www.youtube.com/watch?v=' + raw, isShort: false };
  }

  const match = raw.match(/(?:^|[^\w./:@-])((?:https?:\/\/|(?:(?:www|m|v)\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com|douyin\.com|iesdouyin\.com|xiaohongshu\.com|xhslink\.com)\/)[^\s"'<>，。！？、；：【】《》]+)/i);
  if (!match) return null;
  const link = match[1].replace(/[.!?,;:)）]+$/, '');
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(link) ? link : 'https://' + link);
  } catch { return null; }
  if (url.username || url.password || url.port || link.includes('\\')) return null;
  url.protocol = 'https:';
  const { hostname, pathname, searchParams } = url;
  const domain = (name: string) => hostname === name || hostname.endsWith('.' + name);
  const extractedCaptionText = cleanMobileShareCaption(raw, match[1])
    .replace(/复制本条信息打开.*|直接观看视频.*|^\d+\.\d+\s*/g, '')
    .replace(/^[：，。！【\s]+|[，。！】\s]+$/g, '') || undefined;

  if (domain('youtube.com') || domain('youtube-nocookie.com') || domain('youtu.be')) {
    const id = domain('youtu.be') ? pathname.slice(1).split('/')[0] :
      pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)(?:\/|$)/i)?.[1] || searchParams.get('v');
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const isShort = pathname.startsWith('/shorts/');
    return { platform: 'youtube', videoId: id, isShort, extractedCaptionText,
      normalizedUrl: 'https://www.youtube.com/' + (isShort ? 'shorts/' : 'watch?v=') + id };
  }
  const common = { isShort: true, normalizedUrl: url.href, extractedCaptionText };
  if (domain('douyin.com') || domain('iesdouyin.com')) {
    const id = pathname.match(/^\/(?:share\/)?(?:video|note)\/(\d{8,24})\/?$/)?.[1]
      || searchParams.get('modal_id')?.match(/^\d{8,24}$/)?.[0]
      || (hostname === 'v.douyin.com' && pathname.match(/^\/([\w-]{4,64})\/?$/)?.[1]);
    if (id) return { ...common, platform: 'douyin', videoId: 'dy_' + id };
  }
  if (domain('xiaohongshu.com') || domain('xhslink.com')) {
    const id = domain('xhslink.com') ? pathname.match(/^\/(?:[a-zA-Z]\/)?([\w-]{4,64})\/?$/)?.[1] :
      pathname.match(/^\/(?:explore|discovery\/item|items|user\/profile\/[\w-]+)\/([\w-]{5,64})\/?$/)?.[1];
    if (id) return { ...common, platform: 'xiaohongshu', videoId: 'xhs_' + id };
  }
  return null;
}
