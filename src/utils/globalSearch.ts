/**
 * Tìm kiếm chung cho ô tìm trên thanh trên cùng: trang và tính năng của web,
 * từ trong bài học, bài đọc Shadowing. Từ điển được tra riêng (bất đồng bộ)
 * qua dictionaryClient, vì kho từ nạp trong worker.
 *
 * So khớp không phân biệt dấu và hoa thường: "on tap" khớp "Ôn tập",
 * "wennuan" khớp "wēn nuǎn".
 */
import { hasHanzi, stripDiacritics } from './dictionarySearch';

export interface SitePage {
  id: string;
  title: string;
  subtitle: string;
  path: string;
  keywords: string[];
  /** Chỉ hiện khi người dùng được vào khu giáo viên. */
  teacherOnly?: boolean;
}

export const SITE_PAGES: SitePage[] = [
  {
    id: 'home',
    title: 'Tổng quan',
    subtitle: 'Tiến độ, nhiệm vụ hôm nay, chuỗi ngày học',
    path: '/',
    keywords: ['trang chu', 'tien do', 'thong ke', 'nhiem vu', 'chuoi ngay', 'dashboard'],
  },
  {
    id: 'lesson',
    title: 'Bài học · Học từ',
    subtitle: 'Thẻ từ vựng, nghĩa, ví dụ, chiết tự, ngữ pháp',
    path: '/hoc',
    keywords: ['tu vung', 'hoc tu', 'slide', 'bai giang', 'chiet tu', 'ngu phap', 'tu di kem'],
  },
  {
    id: 'writing',
    title: 'Bài học · Viết chữ',
    subtitle: 'Thứ tự nét, tập tô, viết tự do',
    path: '/viet-chu',
    keywords: ['luyen viet', 'net', 'thu tu net', 'tap to', 'viet tay', 'mi tu cach'],
  },
  {
    id: 'dictionary',
    title: 'Tra cứu & dịch',
    subtitle: 'Từ điển HSK, dịch Trung – Việt, học qua liên kết video',
    path: '/tu-dien',
    keywords: ['tu dien', 'dictionary', 'tra tu', 'tra nghia', 'viet tay', 'han viet', 'pinyin', 'dich cau', 'douyin', 'xiaohongshu', 'youtube'],
  },
  {
    id: 'flashcard',
    title: 'Flashcard',
    subtitle: 'Ôn từ theo lịch nhắc lại, sổ lỗi sai',
    path: '/flashcard',
    keywords: ['on tap', 'the', 'srs', 'ghi nho', 'nhac lai', 'so loi sai'],
  },
  {
    id: 'shadowing',
    title: 'Shadowing · Câu theo cấp',
    subtitle: 'Nghe mẫu, nhại lại, chấm phát âm theo HSK 1–6',
    path: '/shadowing',
    keywords: ['nghe nhai', 'phat am', 'luyen noi', 'cham diem', 'doc theo', 'nghe chay'],
  },
  {
    id: 'shadowing-passage',
    title: 'Shadowing · Bài đọc & văn thơ',
    subtitle: 'Thơ Đường, văn xuôi, bài đọc theo trình độ',
    path: '/shadowing?che-do=passage',
    keywords: ['bai doc', 'van tho', 'tho duong', 'doc hieu'],
  },
  {
    id: 'shadowing-todaii',
    title: 'Shadowing · Bản tin & hội thoại',
    subtitle: 'Tin ngắn và hội thoại có phân vai',
    path: '/shadowing?che-do=todaii',
    keywords: ['ban tin', 'hoi thoai', 'phan vai', 'tin tuc', 'news'],
  },
  {
    id: 'shadowing-video',
    title: 'Shadowing · Video & Shorts',
    subtitle: 'Học qua video YouTube có phụ đề, nghe chép, Shorts',
    path: '/shadowing?che-do=video',
    keywords: ['video', 'youtube', 'shorts', 'phu de', 'nghe chep'],
  },
  {
    id: 'practice-tones',
    title: 'Luyện nghe thanh điệu',
    subtitle: 'Nghe từng âm, ghép hai âm và ôn lại câu sai',
    path: '/luyen-tap/phan-xa-thanh',
    keywords: ['luyen tap', 'bon thanh', '4 thanh', 'phan xa thanh', 'tone', '声调'],
  },
  {
    id: 'practice-hskk',
    title: 'Luyện nói HSKK',
    subtitle: 'Nghe nhắc lại, mô tả tranh và trả lời câu hỏi mở',
    path: '/luyen-tap/luyen-thi-hskk',
    keywords: ['thi noi', 'khau ngu', 'hoi mo', '45 giay'],
  },
  {
    id: 'practice-builder',
    title: 'Luyện tập · Ghép câu',
    subtitle: 'Sắp xếp từ thành câu đúng',
    path: '/luyen-tap/ghep-cau',
    keywords: ['luyen tap', 'ghep cau', 'sap xep', 'trat tu tu'],
  },
  {
    id: 'practice-quiz',
    title: 'Luyện tập · Trắc nghiệm nhanh',
    subtitle: 'Câu hỏi nhanh để tự kiểm tra',
    path: '/luyen-tap/trac-nghiem',
    keywords: ['luyen tap', 'trac nghiem', 'kiem tra', 'quiz'],
  },
  {
    id: 'homework',
    title: 'Bài tập được giao',
    subtitle: 'Bài giáo viên giao cho lớp',
    path: '/bai-tap',
    keywords: ['bai tap', 'bai ve nha', 'nop bai', 'giao bai'],
  },
  {
    id: 'leaderboard',
    title: 'Bảng xếp hạng',
    subtitle: 'Thứ hạng trong lớp',
    path: '/bai-tap/leaderboard',
    keywords: ['xep hang', 'thu hang', 'diem lop', 'leaderboard'],
  },
  {
    id: 'teacher-builder',
    title: 'Soạn bài giảng',
    subtitle: 'Khu giáo viên: soạn thẻ từ cho lớp',
    path: '/giao-vien/soan-bai',
    keywords: ['giao vien', 'soan bai', 'tao bai'],
    teacherOnly: true,
  },
  {
    id: 'teacher-classroom',
    title: 'Quản lý lớp',
    subtitle: 'Khu giáo viên: học viên, giao bài, điểm',
    path: '/giao-vien',
    keywords: ['giao vien', 'lop hoc', 'hoc vien', 'quan ly lop'],
    teacherOnly: true,
  },
];

/** Gọn chuỗi để so khớp: bỏ dấu, chữ thường, gộp khoảng trắng. */
export function foldForSearch(text: string): string {
  return stripDiacritics(text).replace(/\s+/g, ' ').trim();
}

/** Mọi từ của câu tìm đều phải có trong chuỗi. Trả về điểm (0 = không khớp). */
function matchScore(query: string, title: string, rest: string): number {
  const words = query.split(' ').filter(Boolean);
  if (words.length === 0) return 0;
  const t = foldForSearch(title);
  const all = `${t} ${foldForSearch(rest)}`;
  const compactAll = all.replace(/\s+/g, '');
  const ok = words.every((w) => all.includes(w) || compactAll.includes(w));
  if (!ok) return 0;
  if (t.startsWith(query)) return 3;
  if (t.includes(query)) return 2;
  return 1;
}

export interface LessonWordLike {
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
}

export interface PassageLike {
  id: string;
  title: string;
  titleVi: string;
  author?: string;
  lines: { hanzi: string }[];
}

export interface SiteSearchResults {
  pages: SitePage[];
  /** Vị trí trong danh sách thẻ từ của bài học, để mở đúng thẻ. */
  lessonWords: { index: number; word: LessonWordLike }[];
  passages: PassageLike[];
}

export const EMPTY_SITE_RESULTS: SiteSearchResults = { pages: [], lessonWords: [], passages: [] };

export function searchSite({
  query,
  slides,
  passages,
  includeTeacher,
  limitPerGroup = 4,
}: {
  query: string;
  slides: LessonWordLike[];
  passages: PassageLike[];
  includeTeacher: boolean;
  limitPerGroup?: number;
}): SiteSearchResults {
  const raw = query.trim();
  if (!raw) return EMPTY_SITE_RESULTS;
  const q = foldForSearch(raw);
  const isHanzi = hasHanzi(raw);

  const pages = isHanzi
    ? []
    : SITE_PAGES.filter((p) => includeTeacher || !p.teacherOnly)
        .map((p) => ({ p, s: matchScore(q, p.title, `${p.subtitle} ${p.keywords.join(' ')}`) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, limitPerGroup)
        .map((x) => x.p);

  const lessonWords = slides
    .map((word, index) => {
      const s = isHanzi
        ? word.hanzi.includes(raw)
          ? word.hanzi === raw
            ? 3
            : 2
          : 0
        : matchScore(q, word.pinyin, `${word.hanViet} ${word.meaning}`);
      return { index, word, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limitPerGroup)
    .map(({ index, word }) => ({ index, word }));

  const passageHits = passages
    .filter((p) =>
      isHanzi
        ? p.title.includes(raw) ||
          (p.author || '').includes(raw) ||
          p.lines.some((l) => l.hanzi.includes(raw))
        : matchScore(q, p.titleVi, p.author || '') > 0
    )
    .slice(0, limitPerGroup);

  return { pages, lessonWords, passages: passageHits };
}
