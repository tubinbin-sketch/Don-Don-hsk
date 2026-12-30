/**
 * Tìm kiếm chung trên thanh công cụ và trang chủ điện thoại: trang và tính năng của web,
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
    title: 'Trang chủ',
    subtitle: 'Học tiếp và làm nhiệm vụ hôm nay',
    path: '/',
    keywords: ['tong quan', 'hoc tiep', 'nhiem vu', 'dashboard'],
  },
  {
    id: 'progress',
    title: 'Tiến độ học tập',
    subtitle: 'Lộ trình, lịch học, chuỗi ngày học và huy chương',
    path: '/?muc=tien-do',
    keywords: ['tien do', 'thong ke', 'thanh tich', 'ban do', 'streak', 'xp'],
  },
  {
    id: 'pictures',
    title: 'Học qua tranh',
    subtitle: 'Xem thẻ, đoán từ và nghe theo chủ đề',
    path: '/?tranh',
    keywords: ['tu vung qua tranh', 'the tranh', 'hoc qua hinh anh', 'bo tranh'],
  },
  {
    id: 'picture-library',
    title: 'Thư viện tranh',
    subtitle: 'Tìm tranh theo chủ đề, chữ Hán, pinyin hoặc nghĩa tiếng Việt',
    path: '/?tranh=thu-vien',
    keywords: ['tim tranh', 'thu vien anh', 'tra tranh', 'tu vung hinh anh'],
  },
  {
    id: 'daily-session',
    title: 'Buổi học hôm nay',
    subtitle: 'Luyện âm, ôn từ, viết chữ, hội thoại và kiểm tra',
    path: '/?muc=buoi-hoc',
    keywords: ['buoi hoc', '15 phut', 'hoc hang ngay', 'on lai loi sai', 'ket qua buoi hoc'],
  },
  {
    id: 'lesson',
    title: 'Bài học · Học từ',
    subtitle: 'Thẻ từ vựng, nghĩa, ví dụ, chiết tự, ngữ pháp',
    path: '/hoc',
    keywords: ['bai hoc', 'tu vung', 'hoc tu', 'hoc tu vung', 'slide', 'bai giang', 'chiet tu', 'tu di kem'],
  },
  {
    id: 'writing',
    title: 'Bài học · Viết chữ',
    subtitle: 'Thứ tự nét, tập tô, viết tự do',
    path: '/viet-chu',
    keywords: ['luyen viet chu han', 'luyen chu', 'viet chu', 'net', 'thu tu net', 'tap to', 'viet tay', 'mi tu cach'],
  },
  {
    id: 'dictionary',
    title: 'Tra từ và dịch',
    subtitle: 'Từ điển HSK, dịch Trung – Việt, học qua liên kết video',
    path: '/tu-dien',
    keywords: ['tu dien', 'dictionary', 'tra tu', 'tra cuu', 'tim tu', 'tra nghia', 'viet tay', 'han viet', 'pinyin', 'dich cau', 'douyin', 'xiaohongshu', 'youtube'],
  },
  {
    id: 'flashcard',
    title: 'Ôn Flashcard',
    subtitle: 'Ôn từ theo lịch nhắc lại, sổ lỗi sai',
    path: '/flashcard',
    keywords: ['on tap', 'the', 'on the', 'on tu vung', 'flash card', 'srs', 'ghi nho', 'nhac lai', 'so loi sai'],
  },
  {
    id: 'reading',
    title: 'Phòng đọc',
    subtitle: 'Đọc theo cấp độ, tra từ và trả lời câu hỏi',
    path: '/doc',
    keywords: ['bai doc', 'doc hieu', 'hoc doc', 'luyen doc', 'doc truyen', 'doc sach', 'reading', '阅读'],
  },
  {
    id: 'grammar',
    title: 'Ngữ pháp HSK',
    subtitle: 'Cấu trúc câu, ví dụ và bài tập theo cấp độ',
    path: '/van-hoc',
    keywords: ['ngu phap', 'ngu phap va van hoc', 'hoc ngu phap', 'mau cau', 'grammar', '语法'],
  },
  {
    id: 'literature',
    title: 'Văn học',
    subtitle: 'Thơ Đường, thành ngữ và văn cổ có bản dịch',
    path: '/van-hoc?muc=van-hoc',
    keywords: ['tho duong', 'thanh ngu', 'tac pham', 'van hoc trung quoc', 'literature'],
  },
  {
    id: 'dictation',
    title: 'Nghe chép chính tả',
    subtitle: 'Nghe mẫu và chép lại bằng chữ Hán',
    path: '/chinh-ta',
    keywords: ['nghe chep', 'viet chinh ta', 'luyen nghe', 'dictation', '听写'],
  },
  {
    id: 'shadowing',
    title: 'Nghe và nhắc lại',
    subtitle: 'Shadowing theo cấp độ HSK 1–6, chấm phát âm',
    path: '/shadowing',
    keywords: ['shadowing', 'cau theo cap', 'nghe nhai', 'phat am', 'hoc noi', 'nghe noi', 'luyen noi', 'cham diem', 'doc theo', 'nghe chay'],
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
    keywords: ['video', 'youtube', 'shorts', 'phu de', 'nghe chep video'],
  },
  {
    id: 'practice-picker',
    title: 'Bài luyện nhanh',
    subtitle: 'Chọn bài luyện từ, câu, nghe, nói hoặc viết',
    path: '/luyen-tap/chon-bai',
    keywords: ['luyen tap', 'chon bai', 'luyen nhanh', 'bai luyen'],
  },
  {
    id: 'practice',
    title: 'Luyện thi HSK',
    subtitle: 'Đề thi và bài luyện nghe, đọc, viết theo cấp độ',
    path: '/luyen-tap',
    keywords: ['hsk', 'thi thu hsk', 'on thi', 'luyen de hsk', 'kho de thi', 'ke sach', 'ky nang'],
  },
  {
    id: 'personal-exams',
    title: 'Đề cá nhân',
    subtitle: 'Tải đề lên và làm bài trên thiết bị này',
    path: '/luyen-tap/de-ca-nhan',
    keywords: ['tai de', 'de thi rieng', 'nhap de', 'pdf', 'mp3'],
  },
  {
    id: 'practice-tones',
    title: 'Luyện nghe thanh điệu',
    subtitle: 'Nghe từng âm, ghép hai âm và ôn lại câu sai',
    path: '/luyen-tap/phan-xa-thanh',
    keywords: ['luyen tap', 'hoc thanh dieu', 'thanh', 'bon thanh', '4 thanh', 'phan xa thanh', 'tone', '声调'],
  },
  {
    id: 'practice-hskk',
    title: 'Luyện nói HSKK',
    subtitle: 'Nghe nhắc lại, mô tả tranh và trả lời câu hỏi mở',
    path: '/luyen-tap/luyen-thi-hskk',
    keywords: ['hskk', 'luyen thi hskk', 'thi noi', 'khau ngu', 'hoi mo', '45 giay'],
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
    id: 'practice-cloze',
    title: 'Điền từ',
    subtitle: 'Chọn từ hoặc lượng từ phù hợp với câu',
    path: '/luyen-tap/dien-tu',
    keywords: ['dien vao cho trong', 'cloze'],
  },
  {
    id: 'practice-blind',
    title: 'Viết chữ mù',
    subtitle: 'Nhớ nét chữ Hán và dịch hai chiều',
    path: '/luyen-tap/viet-chu-mu',
    keywords: ['viet tu tri nho', 'viet mu', 'dich 2 chieu'],
  },
  {
    id: 'practice-writing',
    title: 'Chấm bài viết HSK',
    subtitle: 'Đặt câu với từ khóa và nhận góp ý ngữ pháp',
    path: '/luyen-tap/cham-viet-ai',
    keywords: ['cham viet', 'bai viet', 'dat cau', 'sua cau'],
  },
  {
    id: 'day-plan',
    title: 'Kế hoạch hôm nay',
    subtitle: 'Chọn thời gian học và bài luyện tiếp theo',
    path: '/?muc=ke-hoach',
    keywords: ['15 phut', 'thoi gian hoc', 'muc tieu phut', 'ke hoach hom nay'],
  },
  {
    id: 'quick-listen',
    title: 'Nghe nhanh',
    subtitle: 'Ôn tối đa 3 từ theo cấp HSK',
    path: '/?muc=gia-su&on=nghe',
    keywords: ['nghe nhanh', 'on nghe', 'nghe 1 phut', 'nghe tu hay sai'],
  },
  {
    id: 'dialogue',
    title: 'Hội thoại theo tình huống',
    subtitle: 'Nghe câu mẫu và tập trả lời trong cuộc trò chuyện',
    path: '/?muc=hoi-thoai',
    keywords: ['luyen hoi thoai', 'hoi thoai tinh huong', 'tinh huong', 'tap tra loi'],
  },
  {
    id: 'tutor',
    title: 'Gia sư cá nhân',
    subtitle: 'Ôn từ hay nhầm và đặt câu với AI',
    path: '/?muc=gia-su',
    keywords: ['gia su', 'gia su ai', 'ai chua cau', 'chua cau', 'sua cau ai', 'dat cau', 'on tu sai', 'on tu hay nham', 'tutor'],
  },
  {
    id: 'city-roleplay',
    title: 'Nhập vai 3D',
    subtitle: 'Nghe và đáp khi gọi món ở Bắc Kinh',
    path: '/shadowing?city=beijing',
    keywords: ['nhap vai', 'hoi thoai 3d', '3d', '3 d', 'goi mon', 'bac kinh', 'nghe va dap', 'roleplay'],
  },
  {
    id: 'studyroom',
    title: 'Học cùng bạn',
    subtitle: 'Tạo phòng hoặc tham gia phòng học',
    path: '/phong-hoc',
    keywords: ['hoc cung', 'hoc nhom', 'phong hoc', 'ma phong', 'dau nhanh'],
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
    id: 'profile',
    title: 'Hồ sơ và mục tiêu',
    subtitle: 'Thông tin cá nhân, cấp HSK và nhắc học',
    path: '/ho-so',
    keywords: ['tai khoan', 'muc tieu', 'nhac nho', 'profile'],
  },
  {
    id: 'settings',
    title: 'Cài đặt',
    subtitle: 'Giao diện, màu sắc và dữ liệu cá nhân',
    path: '/cai-dat',
    keywords: ['chu de', 'che do toi', 'theme', 'settings', 'quyen rieng tu'],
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

// Khác với pinyin, không nối các từ khi tìm tên tính năng.
const pageText = (value: string) => foldForSearch(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const pageIndex = SITE_PAGES.map(page => {
  const title = pageText(page.title);
  const aliases = page.keywords.map(pageText);
  const words = new Set([title, ...aliases, pageText(page.subtitle)].join(' ').split(' '));
  return { page, title, aliases, words };
});

export function searchPages(query: string, includeTeacher = false, limit = 4): SitePage[] {
  const q = pageText(query);
  if (!q || limit <= 0 || (q.length === 1 && hasHanzi(q))) return [];
  const level = /^(?:(?:luyen|on) )?(?:(?:de thi|de|thi thu|thi) )?hsk ?([1-6])$/.exec(q)?.[1];
  if (level) {
    return [{
      id: 'hsk-' + level,
      title: 'Luyện đề HSK ' + level,
      subtitle: 'Chọn đề thi hoặc luyện từng kỹ năng',
      path: '/luyen-tap/sach/' + level,
      keywords: [],
    }];
  }
  const tokens = q.split(' ');
  const matches = pageIndex
    .filter(({ page }) => includeTeacher || !page.teacherOnly)
    .map(({ page, title, aliases, words }) => {
      const score = title === q ? 5
        : aliases.includes(q) ? 4
        : title.startsWith(q) ? 3
        : title.includes(' ' + q) || aliases.some(alias => alias.startsWith(q)) ? 2
        : tokens.every(token => words.has(token)) ? 1 : 0;
      return { page, score };
    })
    .filter(hit => hit.score > 0)
    .sort((a, b) => b.score - a.score);
  // Có đúng tên thì bỏ kết quả chỉ trùng từ rời (ví dụ "điền từ" và "từ điển").
  const minScore = matches[0]?.score >= 4 ? 2 : 1;
  return matches.filter(hit => hit.score >= minScore)
    .slice(0, limit).map(hit => hit.page);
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

  const pages = searchPages(raw, includeTeacher, limitPerGroup);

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
