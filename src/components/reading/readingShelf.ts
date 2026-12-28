import { GENRE_LABELS, READING_PASSAGES, TIER_LABELS, type ReadingPassage, type ReadingTier } from '../../data/readingLibrary';
import { foldForSearch } from '../../utils/globalSearch';

export const genres = Array.from(new Set(READING_PASSAGES.map(p => p.genre)));
export const tiers = Object.keys(TIER_LABELS) as ReadingTier[];

const titles = READING_PASSAGES.map(p => ({
  passage: p,
  text: foldForSearch([p.title, p.titleVi, p.author, GENRE_LABELS[p.genre], ...p.levels.map(n => 'HSK' + n)].join(' ')),
}));

export function readingShelf(params: URLSearchParams) {
  const tier = tiers.find(t => t === params.get('cap')) ?? '';
  const genre = genres.find(g => g === params.get('loai')) ?? '';
  const query = params.get('tim') ?? '';
  const terms = foldForSearch(query).replace(/\bhsk\s+(\d)/g, 'hsk$1').split(' ').filter(Boolean);
  const list = titles.filter(({ passage, text }) =>
    (!tier || passage.tier === tier) && (!genre || passage.genre === genre)
    && terms.every(term => text.includes(term))
  ).map(({ passage }) => passage);
  return { tier, genre, query, list };
}

// Reuse the local vocabulary illustrations. New readings still get a genre cover.
const artwork: Record<string, string> = {
  'truyen-xiao-mao-mai-yu': 'cat', 'truyen-mi-lu': 'map', 'hoi-thoai-lam-quen': 'student',
  'hoi-thoai-mua-trai-cay': 'banana', 'hoi-thoai-goi-mon': 'noodles',
  'doan-van-tet-nguyen-dan': 'family_home', 'doan-van-di-xe-dap': 'bicycle',
  'tho-tinh-da-tu': 'moon', 'tho-xuan-hieu': 'flower', 'tho-dang-quan-tuoc-lau': 'study-landscape',
  'tho-man-nong': 'farmer', 'tho-tuyet-cu-do-phu': 'bird', 'tu-bo-toan-tu-truong-giang': 'boat',
  'tu-thuy-dieu-ca-dau': 'moon', 'thanh-ngu-thu-chu-dai-tu': 'rabbit',
  'thanh-ngu-khac-chu-cau-kiem': 'boat', 'van-xuoi-sang-mua-thu': 'window',
  'lit-jiang-xue': 'snow', 'lit-xiang-si': 'tree', 'lit-you-zi-yin': 'mom',
  'lit-wang-lushan-pubu': 'study-landscape', 'lit-huanghelou-song-menghaoran': 'boat',
  'lit-feng-qiao-ye-bo': 'stars', 'lit-wang-yang-bu-lao': 'sheep', 'lit-sai-weng-shi-ma': 'horse',
  'lit-lunyu-xue-er': 'read', 'lit-xun-yin-zhe': 'tree', 'lit-tao-hua-yuan-opening': 'flower',
  'hen-gio-goi-dien': 'phone', 'coc-cua-ai': 'cup', 'ao-do-tren-anh': 'camera',
  'chuyen-tau-buoi-sang': 'station', 'nhan-hang-o-ky-tuc-xa': 'bag', 'doi-sach-cu': 'classroom',
  'doi-lich-phong-van': 'watch', 'hen-nhau-ngay-mua': 'umbrella', 'phu-de-cho-bo-phim': 'tv',
  'ban-do-quan-an': 'map', 'luu-giu-tieng-rao': 'reporter', 'mot-dong-y-kien': 'write',
};

const genreCovers = {
  'truyen-ngan': 'read', 'hoi-thoai': 'student', 'doan-van': 'desk', 'tho-duong': 'study-landscape',
  'tong-tu': 'moon', 'thanh-ngu': 'pen', 'van-xuoi': 'tree',
} as const;

export function readingCover(p: ReadingPassage) {
  const name = artwork[p.id] ?? genreCovers[p.genre];
  const folder = name === 'study-landscape' || name === 'family_home' ? '' : 'words/';
  return '/illustrations/' + folder + name + '.webp';
}
