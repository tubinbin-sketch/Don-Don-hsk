/**
 * Personal Notebooks (`Sổ tay cá nhân`), Topic Vocabulary Decks (`Bộ từ theo chủ đề`),
 * and Community + AI Mnemonics (`Mẹo nhớ Cộng đồng & AI`) (`src/utils/notebooksAndTopics.ts`).
 */

import { pinyinReadingKey } from './pinyinSyllables';
import type { VocabSlide } from '../data/chineseData';

export interface PersonalNotebookItem {
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
  hskLevel: string;
  partOfSpeech?: string;
  exampleHanzi?: string;
  examplePinyin?: string;
  exampleMeaning?: string;
  addedAt: string;
}

export interface PersonalNotebook {
  id: string;
  name: string;
  description: string;
  iconKey: string;
  createdAt: string;
  words: PersonalNotebookItem[];
}

export interface TopicDeck {
  id: string;
  name: string;
  chineseTitle: string;
  description: string;
  badge: string;
  words: PersonalNotebookItem[];
}

export interface MnemonicEntry {
  id: string;
  hanzi: string;
  authorName: string;
  isAiGenerated: boolean;
  content: string;
  upvotes: number;
  upvotedByMe?: boolean;
  createdAt: string;
}

const STORAGE_KEY_NOTEBOOKS = 'hanu_personal_notebooks_v1';
const STORAGE_KEY_MNEMONICS = 'hanu_community_mnemonics_v1';

/**
 * Người mới chưa có sổ tay nào: trả về danh sách rỗng để giao diện hiện trạng
 * thái trống, thay vì dựng sẵn sổ mẫu trông như do người dùng tự tạo.
 */
const DEFAULT_NOTEBOOKS: PersonalNotebook[] = [];

export const PREBUILT_TOPIC_DECKS: TopicDeck[] = [
  {
    id: 'topic-life',
    name: 'Đời sống & Giao tiếp',
    chineseTitle: '日常生活',
    description: 'Từ vựng sinh hoạt gia đình, cảm xúc và giao tiếp hằng ngày',
    badge: 'HSK 1–3',
    words: [
      { hanzi: '温暖', pinyin: 'wēnnuǎn', hanViet: 'ôn noãn', meaning: 'ấm áp, đầm ấm', hskLevel: 'HSK 3', partOfSpeech: 'Tính từ', exampleHanzi: '春天的阳光非常温暖。', examplePinyin: 'Chūntiān de yángguāng fēicháng wēnnuǎn.', exampleMeaning: 'Ánh nắng mùa xuân vô cùng ấm áp.', addedAt: '2026-04-01' },
      { hanzi: '照顾', pinyin: 'zhàogù', hanViet: 'chiếu cố', meaning: 'chăm sóc, quan tâm', hskLevel: 'HSK 3', partOfSpeech: 'Động từ', exampleHanzi: '妈妈一直很细心地照顾我。', examplePinyin: 'Māma yīzhí hěn xìxīn de zhàogù wǒ.', exampleMeaning: 'Mẹ luôn chu đáo chăm sóc tôi.', addedAt: '2026-04-01' },
      { hanzi: '家庭', pinyin: 'jiātíng', hanViet: 'gia đình', meaning: 'gia đình, mái ấm', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '他生活在一个幸福的家庭里。', examplePinyin: 'Tā shēnghuó zài yí gè xìngfú de jiātíng lǐ.', exampleMeaning: 'Anh ấy sống trong một gia đình hạnh phúc.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-business',
    name: 'Thương mại & Tài chính',
    chineseTitle: '商务经贸',
    description: 'Ngân hàng, hợp tác kinh doanh, đàm phán và tài chính',
    badge: 'HSK 2–5',
    words: [
      { hanzi: '银行', pinyin: 'yínháng', hanViet: 'ngân hàng', meaning: 'ngân hàng', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '请问附近有中国银行吗？', examplePinyin: 'Qǐngwèn fùjìn yǒu Zhōngguó Yínháng ma?', exampleMeaning: 'Xin hỏi gần đây có Ngân hàng Trung Quốc không?', addedAt: '2026-04-01' },
      { hanzi: '合作', pinyin: 'hézuò', hanViet: 'hợp tác', meaning: 'hợp tác, cộng tác', hskLevel: 'HSK 3', partOfSpeech: 'Động từ', exampleHanzi: '希望我们下次还能愉快地合作。', examplePinyin: 'Xīwàng wǒmen xià cì hái néng yúkuài de hézuò.', exampleMeaning: 'Hy vọng lần sau chúng ta vẫn có thể hợp tác vui vẻ.', addedAt: '2026-04-01' },
      { hanzi: '经济', pinyin: 'jīngjì', hanViet: 'kinh tế', meaning: 'kinh tế', hskLevel: 'HSK 4', partOfSpeech: 'Danh từ', exampleHanzi: '近年来这里的经济发展得很快。', examplePinyin: 'Jìnnián lái zhèlǐ de jīngjì fāzhǎn de hěn kuài.', exampleMeaning: 'Mấy năm gần đây kinh tế nơi này phát triển rất nhanh.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-architecture',
    name: 'Kiến trúc & Đô thị',
    chineseTitle: '建筑与城市',
    description: 'Công trình kiến trúc cổ đại, di sản và quy hoạch không gian',
    badge: 'HSK 3–5',
    words: [
      { hanzi: '长城', pinyin: 'Chángchéng', hanViet: 'Trường Thành', meaning: 'Vạn Lý Trường Thành', hskLevel: 'HSK 3', partOfSpeech: 'Danh từ', exampleHanzi: '不到长城非好汉。', examplePinyin: 'Bú dào Chángchéng fēi hǎohàn.', exampleMeaning: 'Bất đáo Trường Thành phi hảo hán.', addedAt: '2026-04-01' },
      { hanzi: '花园', pinyin: 'huāyuán', hanViet: 'hoa viên', meaning: 'vườn hoa, công viên', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '花园里的花开得非常漂亮。', examplePinyin: 'Huāyuán lǐ de huā kāi de fēicháng piàoliang.', exampleMeaning: 'Hoa trong vườn nở vô cùng đẹp.', addedAt: '2026-04-01' },
      { hanzi: '城市', pinyin: 'chéngshì', hanViet: 'thành thị', meaning: 'thành phố, đô thị', hskLevel: 'HSK 3', partOfSpeech: 'Danh từ', exampleHanzi: '北京是一座历史悠久的城市。', examplePinyin: 'Běijīng shì yí zuò lìshǐ yōujiǔ de chéngshì.', exampleMeaning: 'Bắc Kinh là một thành phố có lịch sử lâu đời.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-music',
    name: 'Âm nhạc & Nghệ thuật',
    chineseTitle: '音乐艺术',
    description: 'Nhạc cụ truyền thống, thưởng thức âm nhạc và biểu diễn',
    badge: 'HSK 2–4',
    words: [
      { hanzi: '音乐', pinyin: 'yīnyuè', hanViet: 'âm nhạc', meaning: 'âm nhạc', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '我喜欢一边喝咖啡一边听古典音乐。', examplePinyin: 'Wǒ xǐhuan yìbiān hē kāfēi yìbiān tīng gǔdiǎn yīnyuè.', exampleMeaning: 'Tôi thích vừa uống cà phê vừa nghe nhạc cổ điển.', addedAt: '2026-04-01' },
      { hanzi: '艺术', pinyin: 'yìshù', hanViet: 'nghệ thuật', meaning: 'nghệ thuật', hskLevel: 'HSK 4', partOfSpeech: 'Danh từ', exampleHanzi: '中国书法是一门古老的艺术。', examplePinyin: 'Zhōngguó shūfǎ shì yì mén gǔlǎo de yìshù.', exampleMeaning: 'Thư pháp Trung Quốc là một môn nghệ thuật cổ xưa.', addedAt: '2026-04-01' },
      { hanzi: '唱歌', pinyin: 'chànggē', hanViet: 'xướng ca', meaning: 'ca hát, hát', hskLevel: 'HSK 2', partOfSpeech: 'Động từ', exampleHanzi: '她很喜欢和朋友一起去唱歌。', examplePinyin: 'Tā hěn xǐhuan hé péngyou yìqǐ qù chànggē.', exampleMeaning: 'Cô ấy rất thích đi hát cùng bạn bè.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-science',
    name: 'Khoa học & Học thuật',
    chineseTitle: '科学与学术',
    description: 'Từ điển, nghiên cứu ngôn ngữ, công nghệ và tư duy logic',
    badge: 'HSK 2–6',
    words: [
      { hanzi: '词典', pinyin: 'cídiǎn', hanViet: 'từ điển', meaning: 'từ điển', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '这是一本很好的汉越词典。', examplePinyin: 'Zhè shì yì běn hěn hǎo de Hànyuè cídiǎn.', exampleMeaning: 'Đây là một cuốn từ điển Hán - Việt rất hay.', addedAt: '2026-04-01' },
      { hanzi: '融会贯通', pinyin: 'rónghuì-guàntōng', hanViet: 'dung hội quán thông', meaning: 'hiểu thấu đáo và vận dụng linh hoạt', hskLevel: 'HSK 6', partOfSpeech: 'Thành ngữ', exampleHanzi: '学习语言要把词汇和语法融会贯通。', examplePinyin: 'Xuéxí yǔyán yào bǎ cíhuì hé yǔfǎ rónghuì-guàntōng.', exampleMeaning: 'Học ngôn ngữ cần dung hợp thấu suốt từ vựng và ngữ pháp.', addedAt: '2026-04-01' },
      { hanzi: '大学', pinyin: 'dàxué', hanViet: 'đại học', meaning: 'trường đại học', hskLevel: 'HSK 1', partOfSpeech: 'Danh từ', exampleHanzi: '他在河内大学学习中文。', examplePinyin: 'Tā zài Hénèi Dàxué xuéxí Zhōngwén.', exampleMeaning: 'Cậu ấy học tiếng Trung tại Đại học Hà Nội.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-sports',
    name: 'Thể thao & Sức khỏe',
    chineseTitle: '体育运动',
    description: 'Rèn luyện thể chất, thi đấu và tinh thần kiên trì',
    badge: 'HSK 1–4',
    words: [
      { hanzi: '坚持', pinyin: 'jiānchí', hanViet: 'kiên trì', meaning: 'kiên trì, bền bỉ', hskLevel: 'HSK 4', partOfSpeech: 'Động từ', exampleHanzi: '我每天都坚持跑步锻炼身体。', examplePinyin: 'Wǒ měitiān dōu jiānchí pǎobù duànliàn shēntǐ.', exampleMeaning: 'Mỗi ngày tôi đều kiên trì chạy bộ rèn luyện sức khỏe.', addedAt: '2026-04-01' },
      { hanzi: '运动', pinyin: 'yùndòng', hanViet: 'vận động', meaning: 'thể thao, vận động', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '每天运动半小时对身体很好。', examplePinyin: 'Měitiān yùndòng bàn xiǎoshí duì shēntǐ hěn hǎo.', exampleMeaning: 'Mỗi ngày vận động nửa tiếng rất tốt cho sức khỏe.', addedAt: '2026-04-01' },
      { hanzi: '跑步', pinyin: 'pǎobù', hanViet: 'bào bộ', meaning: 'chạy bộ', hskLevel: 'HSK 2', partOfSpeech: 'Động từ', exampleHanzi: '早上我常去公园跑步。', examplePinyin: 'Zǎoshang wǒ cháng qù gōngyuán pǎobù.', exampleMeaning: 'Buổi sáng tôi thường ra công viên chạy bộ.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-aviation',
    name: 'Du lịch & Hàng không',
    chineseTitle: '航空与旅行',
    description: 'Sân bay, chuyến bay, hành trình khám phá văn hóa',
    badge: 'HSK 2–4',
    words: [
      { hanzi: '旅行', pinyin: 'lǚxíng', hanViet: 'lữ hành', meaning: 'du lịch', hskLevel: 'HSK 2', partOfSpeech: 'Động từ', exampleHanzi: '今年暑假我们打算去中国旅行。', examplePinyin: 'Jīnnián shǔjià wǒmen dǎsuàn qù Zhōngguó lǚxíng.', exampleMeaning: 'Kỳ nghỉ hè năm nay chúng tôi dự định đi du lịch Trung Quốc.', addedAt: '2026-04-01' },
      { hanzi: '飞机', pinyin: 'fēijī', hanViet: 'phi cơ', meaning: 'máy bay', hskLevel: 'HSK 1', partOfSpeech: 'Danh từ', exampleHanzi: '我是坐飞机来北京的。', examplePinyin: 'Wǒ shì zuò fēijī lái Běijīng de.', exampleMeaning: 'Tôi đi máy bay tới Bắc Kinh.', addedAt: '2026-04-01' },
      { hanzi: '护照', pinyin: 'hùzhào', hanViet: 'hộ chiếu', meaning: 'hộ chiếu', hskLevel: 'HSK 3', partOfSpeech: 'Danh từ', exampleHanzi: '出国旅行别忘了带护照。', examplePinyin: 'Chūguó lǚxíng bié wàng le dài hùzhào.', exampleMeaning: 'Đi du lịch nước ngoài đừng quên mang hộ chiếu.', addedAt: '2026-04-01' },
    ],
  },
  {
    id: 'topic-math',
    name: 'Toán học & Tư duy',
    chineseTitle: '数学与逻辑',
    description: 'Phương pháp giải quyết vấn đề, kỳ thi và đánh giá',
    badge: 'HSK 2–4',
    words: [
      { hanzi: '考试', pinyin: 'kǎoshì', hanViet: 'khảo thí', meaning: 'kỳ thi, thi cử', hskLevel: 'HSK 2', partOfSpeech: 'Danh từ', exampleHanzi: '祝你明天的汉语考试取得好成绩！', examplePinyin: 'Zhù nǐ míngtiān de Hànyǔ kǎoshì qǔdé hǎo chéngjì!', exampleMeaning: 'Chúc bạn kỳ thi tiếng Trung ngày mai đạt kết quả tốt!', addedAt: '2026-04-01' },
      { hanzi: '数学', pinyin: 'shùxué', hanViet: 'số học', meaning: 'môn toán, toán học', hskLevel: 'HSK 3', partOfSpeech: 'Danh từ', exampleHanzi: '他对数学和逻辑很感兴趣。', examplePinyin: 'Tā duì shùxué hé luójí hěn gǎn xìngqù.', exampleMeaning: 'Cậu ấy rất hứng thú với toán học và tư duy logic.', addedAt: '2026-04-01' },
      { hanzi: '学习', pinyin: 'xuéxí', hanViet: 'học tập', meaning: 'học tập, học', hskLevel: 'HSK 1', partOfSpeech: 'Động từ', exampleHanzi: '每天坚持学习十五分钟。', examplePinyin: 'Měitiān jiānchí xuéxí shíwǔ fēnzhōng.', exampleMeaning: 'Mỗi ngày kiên trì học mười lăm phút.', addedAt: '2026-04-01' },
    ],
  },
];

export function loadPersonalNotebooks(): PersonalNotebook[] {
  if (typeof window === 'undefined') return DEFAULT_NOTEBOOKS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTEBOOKS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_NOTEBOOKS;
}

export function savePersonalNotebooks(notebooks: PersonalNotebook[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_NOTEBOOKS, JSON.stringify(notebooks));
    window.dispatchEvent(new CustomEvent('hanu_notebooks_updated'));
  } catch {
    // ignore
  }
}

export function createPersonalNotebook(name: string, description = ''): PersonalNotebook[] {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return loadPersonalNotebooks();
  const current = loadPersonalNotebooks();
  const next: PersonalNotebook = {
    id: `nb-${Date.now()}`,
    name: cleanName,
    description: description.trim() || 'Sổ tay từ vựng cá nhân',
    iconKey: 'bookmark',
    createdAt: new Date().toISOString().slice(0, 10),
    words: [],
  };
  const updated = [next, ...current];
  savePersonalNotebooks(updated);
  return updated;
}

export function addWordToPersonalNotebook(
  notebookId: string,
  word: PersonalNotebookItem
): PersonalNotebook[] {
  const current = loadPersonalNotebooks();
  const updated = current.map((nb) => {
    if (nb.id !== notebookId) return nb;
    const exists = nb.words.some(w => w.hanzi === word.hanzi && pinyinReadingKey(w.pinyin || '') === pinyinReadingKey(word.pinyin || ''));
    if (exists) return nb;
    return {
      ...nb,
      words: [word, ...nb.words],
    };
  });
  savePersonalNotebooks(updated);
  return updated;
}

export function removeWordFromPersonalNotebook(
  notebookId: string,
  hanzi: string,
  pinyin?: string
): PersonalNotebook[] {
  const current = loadPersonalNotebooks();
  const updated = current.map((nb) => {
    if (nb.id !== notebookId) return nb;
    return {
      ...nb,
      words: nb.words.filter(w => w.hanzi !== hanzi || (pinyin && pinyinReadingKey(w.pinyin || '') !== pinyinReadingKey(pinyin))),
    };
  });
  savePersonalNotebooks(updated);
  return updated;
}

/**
 * Converts a PersonalNotebook or TopicDeck word list into `VocabSlide[]`
 * so the learner can immediately launch a 3D Flashcard SRS or Active Recall session on that deck.
 */
export function convertNotebookWordsToSlides(
  items: PersonalNotebookItem[],
  existingSlides: VocabSlide[] = []
): VocabSlide[] {
  const key = (item: { hanzi: string; pinyin?: string }) => item.hanzi + ':' + pinyinReadingKey(item.pinyin || '');
  const byReading = new Map(existingSlides.map(s => [key(s), s]));
  return items.map((item, idx) => {
    const matched = byReading.get(key(item));
    if (matched) return matched;
    return {
      id: 'nb-slide-' + key(item),
      index: idx + 1,
      hanzi: item.hanzi,
      pinyin: item.pinyin || '',
      hanViet: item.hanViet || '',
      meaning: item.meaning || '',
      partOfSpeech: item.partOfSpeech || 'Từ vựng',
      hskLevel: item.hskLevel || 'HSK 3',
      usageNote: item.meaning || '',
      exampleHanzi: item.exampleHanzi || `我们一起学习“${item.hanzi}”吧。`,
      examplePinyin: item.examplePinyin || '',
      exampleMeaning: item.exampleMeaning || '',
      illustrationKey: 'class' as VocabSlide['illustrationKey'],
      learned: false,
      characters: [],
    };
  });
}

// ============================================================================
// COMMUNITY & AI MNEMONICS (MẸO NHỚ CỘNG ĐỒNG & AI)
// ============================================================================

/**
 * Mẹo nhớ do người học đóng góp. Bản trước dựng sẵn vài bài kèm tên người và
 * số lượt bình chọn không có thật; nay để trống cho tới khi có người thật gửi.
 */
const DEFAULT_MNEMONICS: Record<string, MnemonicEntry[]> = {};

function loadMnemonicStore(): Record<string, MnemonicEntry[]> {
  if (typeof window === 'undefined') return DEFAULT_MNEMONICS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MNEMONICS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...DEFAULT_MNEMONICS, ...parsed };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_MNEMONICS;
}

function saveMnemonicStore(store: Record<string, MnemonicEntry[]>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_MNEMONICS, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function getMnemonicsForWord(hanzi: string): MnemonicEntry[] {
  const clean = (hanzi || '').trim();
  const store = loadMnemonicStore();
  const list = store[clean] || [];
  return [...list].sort((a, b) => b.upvotes - a.upvotes);
}

export function addMnemonicForWord(params: {
  hanzi: string;
  content: string;
  authorName?: string;
  isAiGenerated?: boolean;
}): MnemonicEntry[] {
  const cleanHanzi = params.hanzi.trim();
  const cleanContent = params.content.trim();
  if (!cleanHanzi || !cleanContent) return getMnemonicsForWord(cleanHanzi);

  const store = loadMnemonicStore();
  const existing = store[cleanHanzi] || [];
  const nextEntry: MnemonicEntry = {
    id: `mn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    hanzi: cleanHanzi,
    authorName: params.authorName || (params.isAiGenerated ? 'Trợ giảng 墩墩' : 'Học viên'),
    isAiGenerated: Boolean(params.isAiGenerated),
    content: cleanContent,
    upvotes: params.isAiGenerated ? 12 : 1,
    upvotedByMe: true,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  const updated = [nextEntry, ...existing];
  store[cleanHanzi] = updated;
  saveMnemonicStore(store);
  return [...updated].sort((a, b) => b.upvotes - a.upvotes);
}

export function toggleUpvoteMnemonic(hanzi: string, mnemonicId: string): MnemonicEntry[] {
  const cleanHanzi = hanzi.trim();
  const store = loadMnemonicStore();
  const existing = store[cleanHanzi] || [];
  const updated = existing.map((item) => {
    if (item.id !== mnemonicId) return item;
    const nextVoted = !item.upvotedByMe;
    return {
      ...item,
      upvotedByMe: nextVoted,
      upvotes: Math.max(0, item.upvotes + (nextVoted ? 1 : -1)),
    };
  });
  store[cleanHanzi] = updated;
  saveMnemonicStore(store);
  return [...updated].sort((a, b) => b.upvotes - a.upvotes);
}

/** Tách danh sách từ dán vào (mỗi dòng, dấu phẩy, chấm phẩy, khoảng trắng) thành các từ chữ Hán, bỏ trùng. */
export function parsePastedWordList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,，、;；\t ]+/)) {
    const word = (raw.match(/\p{Script=Han}+/u) ?? [''])[0];
    if (word && !seen.has(word)) {
      seen.add(word);
      out.push(word);
    }
  }
  return out.slice(0, 200);
}

/** Tạo sổ tay mới đã có sẵn các từ. */
export function createPersonalNotebookWithWords(
  name: string,
  words: PersonalNotebookItem[]
): PersonalNotebook[] {
  const created = createPersonalNotebook(name);
  const [first, ...rest] = created;
  if (!first || first.name !== name.trim().slice(0, 60)) return created;
  const updated = [{ ...first, words }, ...rest];
  savePersonalNotebooks(updated);
  return updated;
}
