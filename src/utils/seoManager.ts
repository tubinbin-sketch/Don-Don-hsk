import { useEffect } from 'react';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: string;
  ogType?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export const SITE_NAME = '汉萌羊 HSK';
export const DEFAULT_ORIGIN = 'https://don-don-hsk.vercel.app';

export function resolveSiteOrigin(envSiteUrl?: string): string {
  const configuredRaw =
    typeof envSiteUrl === 'string'
      ? envSiteUrl.trim()
      : typeof import.meta !== 'undefined' &&
        typeof (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL === 'string'
      ? String((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL).trim()
      : '';
  if (configuredRaw) {
    try {
      const parsed = new URL(configuredRaw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid VITE_SITE_URL and fall back below
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return DEFAULT_ORIGIN;
}

export const PRIVATE_ROUTE_PREFIXES = [
  '/giao-vien',
  '/admin',
  '/bai-tap',
  '/ho-so',
  '/cai-dat',
  '/api',
];

export function isPrivateSeoRoute(pathname: string): boolean {
  return PRIVATE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function getRouteSeoMeta(pathname: string): RouteSeoMeta {
  if (pathname === '/gioi-thieu') {
    return {
      title: `${SITE_NAME} — Nền tảng học tiếng Trung HSK 1–6 thông minh & quản lý lớp học`,
      description:
        'Học tiếng Trung HSK bài bản với Flashcard SRS, luyện viết chữ Hán 米字格, Shadowing, luyện đề, trợ giảng AI 墩墩 và nền tảng quản lý lớp học cho giáo viên.',
      canonicalPath: '/gioi-thieu',
      robots: 'index, follow',
      ogType: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: SITE_NAME,
          alternateName: 'DonDon HSK',
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web, PWA',
          inLanguage: ['vi', 'zh-CN'],
          description:
            'Nền tảng học tiếng Trung HSK 1–6 tích hợp Flashcard SRS, luyện viết nét chữ Hán, Shadowing, từ điển HSK và quản lý lớp học.',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: `Lộ trình học tiếng Trung HSK 1–6 trên ${SITE_NAME}`,
          description:
            'Hệ thống luyện từ vựng, ngữ pháp, đọc hiểu, nghe, nói Shadowing, luyện viết chữ Hán và luyện đề theo lộ trình HSK 1–6.',
          provider: {
            '@type': 'Organization',
            name: SITE_NAME,
          },
          inLanguage: 'vi',
        },
      ],
    };
  }

  if (pathname === '/tu-dien') {
    return {
      title: `Từ điển HSK 1–6 có Pinyin, Hán Việt & Thứ tự nét — ${SITE_NAME}`,
      description:
        'Tra cứu từ vựng tiếng Trung HSK 1–6 theo chữ Hán, Pinyin hoặc nghĩa tiếng Việt, kèm ví dụ thực tế, phân tách bộ thủ và luyện viết.',
      canonicalPath: '/tu-dien',
      robots: 'index, follow',
    };
  }

  if (pathname === '/bang-gia') {
    return {
      title: `Gói học & Giải pháp Lớp học tiếng Trung — ${SITE_NAME}`,
      description:
        `So sánh gói Tự học miễn phí, gói Pro cho học viên và giải pháp Giáo viên / Trung tâm tiếng Trung trên ${SITE_NAME}.`,
      canonicalPath: '/bang-gia',
      robots: 'index, follow',
    };
  }

  if (pathname === '/huong-dan') {
    return {
      title: `Hướng dẫn sử dụng — ${SITE_NAME}`,
      description:
        'Hướng dẫn từng bước bắt đầu học tiếng Trung HSK, ôn tập Flashcard SRS, luyện viết chữ Hán và sử dụng lớp học trực tuyến.',
      canonicalPath: '/huong-dan',
      robots: 'index, follow',
    };
  }

  if (pathname === '/dieu-khoan') {
    return {
      title: `Điều khoản sử dụng & Chính sách dịch vụ — ${SITE_NAME}`,
      description:
        `Điều khoản sử dụng, quy định tài khoản, chính sách gói đăng ký, hoàn tiền và quyền xóa dữ liệu tại ${SITE_NAME}.`,
      canonicalPath: '/dieu-khoan',
      robots: 'index, follow',
    };
  }

  if (pathname === '/chinh-sach-rieng-tu') {
    return {
      title: `Chính sách quyền riêng tư — ${SITE_NAME}`,
      description:
        `Cách ${SITE_NAME} thu thập, bảo vệ, đồng bộ và cho phép người dùng xuất hoặc xóa dữ liệu học tập cá nhân.`,
      canonicalPath: '/chinh-sach-rieng-tu',
      robots: 'index, follow',
    };
  }

  if (isPrivateSeoRoute(pathname)) {
    const titleMap: Array<[string, string]> = [
      ['/giao-vien/soan-bai', `Soạn bài giảng — ${SITE_NAME}`],
      ['/giao-vien', `Quản lý lớp học — ${SITE_NAME}`],
      ['/admin', `Bảng điều khiển Quản trị — ${SITE_NAME}`],
      ['/bai-tap', `Bài tập lớp học — ${SITE_NAME}`],
      ['/ho-so', `Hồ sơ học viên — ${SITE_NAME}`],
      ['/cai-dat', `Cài đặt tài khoản — ${SITE_NAME}`],
    ];
    const matched = titleMap.find(([prefix]) => pathname.startsWith(prefix));
    return {
      title: matched ? matched[1] : `Khu vực cá nhân — ${SITE_NAME}`,
      description: `Khu vực học tập và quản lý lớp học riêng tư của người dùng ${SITE_NAME}.`,
      canonicalPath: pathname,
      robots: 'noindex, nofollow',
    };
  }

  const publicStudyTitles: Array<[string, string, string]> = [
    [
      '/',
      `Tổng quan học tập HSK — ${SITE_NAME}`,
      'Kế hoạch học tiếng Trung hôm nay, tiến độ HSK 1–6, ôn tập Flashcard SRS và theo dõi điểm yếu cá nhân.',
    ],
    [
      '/hoc',
      `Bài học & Luyện viết chữ Hán — ${SITE_NAME}`,
      'Học từ vựng HSK theo slide, xem ví dụ ngữ cảnh và luyện viết thứ tự nét chữ Hán.',
    ],
    [
      '/flashcard',
      `Flashcard SRS ôn từ vựng HSK — ${SITE_NAME}`,
      'Ôn tập từ vựng tiếng Trung theo thuật toán lặp lại ngắt quãng SM-2 và sổ từ dễ quên.',
    ],
    [
      '/shadowing',
      `Luyện nghe nói Shadowing & Văn học Trung Hoa — ${SITE_NAME}`,
      'Luyện nghe đọc theo câu tiếng Trung HSK, video hội thoại và tác phẩm văn học Trung Hoa chọn lọc.',
    ],
    [
      '/chinh-ta',
      `Luyện chính tả nghe tiếng Trung — ${SITE_NAME}`,
      'Nghe câu tiếng Trung theo cấp độ, gõ lại bằng chữ Hán và được chấm từng ký tự.',
    ],
    [
      '/doc',
      `Đọc tiếng Trung theo cấp độ HSK — ${SITE_NAME}`,
      'Bài đọc ngắn HSK 1–6 theo cấp độ và chủ đề, có pinyin, dịch nghĩa và chạm chữ để tra từ.',
    ],
    [
      '/van-hoc',
      `Thư viện Ngữ pháp HSK & Văn học Trung Hoa — ${SITE_NAME}`,
      'Đọc thơ Đường và thành ngữ Trung Hoa (Public Domain) có Pinyin, dịch nghĩa, giải thích văn hóa và cấu trúc ngữ pháp HSK.',
    ],
    [
      '/luyen-tap',
      `Luyện đề & Kỹ năng HSK 1–6 — ${SITE_NAME}`,
      'Luyện đề mô phỏng HSK 1–6, ghép câu, trắc nghiệm nhanh và kho đề cá nhân.',
    ],
    [
      '/dang-nhap',
      `Đăng nhập — ${SITE_NAME}`,
      'Đăng nhập tài khoản học viên hoặc giáo viên để đồng bộ dữ liệu học tiếng Trung HSK.',
    ],
  ];

  const found = publicStudyTitles.find(([prefix]) =>
    prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (found) {
    return {
      title: found[1],
      description: found[2],
      canonicalPath: pathname,
      robots: pathname === '/dang-nhap' ? 'noindex, follow' : 'index, follow',
    };
  }

  return {
    title: `${SITE_NAME} — Học tiếng Trung HSK`,
    description: `Nền tảng học tiếng Trung HSK 1–6 và quản lý lớp học ${SITE_NAME}.`,
    canonicalPath: pathname,
    robots: 'noindex, follow',
  };
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

function upsertJsonLd(data?: Record<string, unknown> | Array<Record<string, unknown>>): void {
  if (typeof document === 'undefined') return;
  const scriptId = 'dondon-route-jsonld';
  const existing = document.getElementById(scriptId);
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing || document.createElement('script');
  script.id = scriptId;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(script);
  }
}

/**
 * Cập nhật động title, description, canonical, robots, OpenGraph, Twitter Card và JSON-LD
 * mỗi khi người dùng chuyển tuyến đường.
 */
export function usePageSeo(pathname: string, override?: Partial<RouteSeoMeta>): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const base = getRouteSeoMeta(pathname);
    const meta: RouteSeoMeta = { ...base, ...override };
    const origin = resolveSiteOrigin();
    const canonicalUrl = `${origin}${meta.canonicalPath}`;

    document.title = meta.title;
    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag('name', 'robots', meta.robots || 'index, follow');
    upsertCanonical(canonicalUrl);

    upsertMetaTag('property', 'og:site_name', SITE_NAME);
    upsertMetaTag('property', 'og:type', meta.ogType || 'website');
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);
    upsertMetaTag('property', 'og:url', canonicalUrl);

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);

    upsertJsonLd(meta.jsonLd);
  }, [pathname, override?.title, override?.description, override?.canonicalPath, override?.robots]);
}
