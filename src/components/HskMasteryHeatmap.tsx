import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Layers,
  PenTool,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { VocabSlide } from '../data/chineseData';
import { createCustomVocabSlide } from '../utils/chineseEngine';
import { loadHsk1To6DictionaryEntries } from '../utils/dictionaryClient';
import type { DictEntry } from '../utils/dictionarySearch';
import { stripDiacritics } from '../utils/dictionarySearch';
import {
  isSrsDueToday,
  loadStoredSrsRecords,
  type SrsWordRecord,
} from '../utils/hskStudyHelpers';
import { speakChinese } from '../utils/speech';
import { getStudentLearnedSlideIds } from '../utils/storageService';

export type MasteryLevel = 0 | 1 | 2 | 3 | 4;

export type HeatmapStatusFilter = 'all' | 'learning' | 'overdue' | 'mastered';

export type HskLevelNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface SrsRecordLike {
  interval?: number;
  intervalDays?: number;
  easeFactor?: number;
  repetitions?: number;
  reviewCount?: number;
  nextReviewDate?: number | string;
  nextReviewTimestamp?: number;
  dueAt?: number;
  dueReview?: boolean;
  inMistakeBook?: boolean;
  rating?: string;
  learned?: boolean;
}

export interface HeatmapVocabItem {
  id: string;
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaning: string;
  hskLevel: HskLevelNumber;
  learned: boolean;
  slide?: VocabSlide;
  srsRecord?: SrsWordRecord | SrsRecordLike;
  masteryLevel: MasteryLevel;
  isOverdue: boolean;
  intervalDays: number;
  repetitions: number;
  easeFactor: number;
}

export interface MasteryLevelMeta {
  level: MasteryLevel;
  label: string;
  shortLabel: string;
  description: string;
  tileClass: string;
  barClass: string;
  badgeClass: string;
}

export const MASTERY_LEVEL_CONFIG: Record<MasteryLevel, MasteryLevelMeta> = {
  0: {
    level: 0,
    label: 'Chưa học (Unseen)',
    shortLabel: 'Chưa học',
    description: 'Chưa từng lật thẻ hoặc luyện viết',
    tileClass: 'bg-slate-800/40 border-white/5 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200',
    barClass: 'bg-slate-600/45',
    badgeClass: 'bg-slate-800/60 border-white/10 text-slate-300',
  },
  1: {
    level: 1,
    label: 'Mới làm quen (Learning)',
    shortLabel: 'Mới làm quen',
    description: 'Mới ôn 1 lần (repetitions = 1) hoặc đang làm quen',
    tileClass: 'bg-teal-900/60 border-teal-500/30 text-teal-200 hover:bg-teal-900/80',
    barClass: 'bg-teal-500/70',
    badgeClass: 'bg-teal-900/70 border-teal-500/40 text-teal-200',
  },
  2: {
    level: 2,
    label: 'Đang ghi nhớ (Young SRS)',
    shortLabel: 'Đang ghi nhớ',
    description: 'Chu kỳ ôn tập < 7 ngày (Young SRS)',
    tileClass: 'bg-emerald-600/70 border-emerald-400/40 text-white hover:bg-emerald-600/90',
    barClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-600/80 border-emerald-400/50 text-white',
  },
  3: {
    level: 3,
    label: 'Thuộc vững (Mature SRS)',
    shortLabel: 'Thuộc vững',
    description: 'Chu kỳ ôn tập >= 7 ngày (Mature SRS)',
    tileClass:
      'bg-emerald-400 border-emerald-300 text-slate-950 font-semibold shadow-[0_0_8px_rgba(52,211,153,0.4)] hover:brightness-105',
    barClass: 'bg-emerald-300',
    badgeClass: 'bg-emerald-400 border-emerald-300 text-slate-950 font-semibold',
  },
  4: {
    level: 4,
    label: 'Đã thuộc lòng (Mastered)',
    shortLabel: 'Đã thuộc lòng',
    description: 'Chu kỳ >= 21 ngày hoặc đã đánh dấu thuộc lòng',
    tileClass:
      'bg-amber-400 border-amber-200 text-slate-950 font-bold shadow-[0_0_10px_rgba(251,191,36,0.5)] hover:brightness-105',
    barClass: 'bg-amber-400',
    badgeClass: 'bg-amber-400 border-amber-200 text-slate-950 font-bold',
  },
};

export const HEATMAP_PAGE_SIZE = 100;

/**
 * Fallback starter words for HSK 1-6 so the heatmap is populated synchronously
 * on initial mount before the full 10,969-word dictionary finishes resolving.
 */
const INSTANT_HSK_FALLBACK_WORDS: Array<{
  hanzi: string;
  pinyin: string;
  hanViet: string;
  level: HskLevelNumber;
  meaning: string;
}> = [
  // HSK 1
  { hanzi: '我', pinyin: 'wǒ', hanViet: 'ngã', level: 1, meaning: 'tôi, mình' },
  { hanzi: '你', pinyin: 'nǐ', hanViet: 'nễ', level: 1, meaning: 'bạn, anh, chị' },
  { hanzi: '好', pinyin: 'hǎo', hanViet: 'hảo', level: 1, meaning: 'tốt, khỏe, hay' },
  { hanzi: '爱', pinyin: 'ài', hanViet: 'ái', level: 1, meaning: 'yêu, thích' },
  { hanzi: '谢谢', pinyin: 'xiè xie', hanViet: 'tạ tạ', level: 1, meaning: 'cảm ơn' },
  { hanzi: '水', pinyin: 'shuǐ', hanViet: 'thủy', level: 1, meaning: 'nước' },
  { hanzi: '茶', pinyin: 'chá', hanViet: 'trà', level: 1, meaning: 'trà, chè' },
  { hanzi: '书', pinyin: 'shū', hanViet: 'thư', level: 1, meaning: 'sách' },
  { hanzi: '老师', pinyin: 'lǎo shī', hanViet: 'lão sư', level: 1, meaning: 'giáo viên, thầy cô' },
  { hanzi: '朋友', pinyin: 'péng you', hanViet: 'bằng hữu', level: 1, meaning: 'bạn bè' },
  { hanzi: '学校', pinyin: 'xué xiào', hanViet: 'học hiệu', level: 1, meaning: 'trường học' },
  { hanzi: '中国', pinyin: 'Zhōng guó', hanViet: 'Trung Quốc', level: 1, meaning: 'Trung Quốc' },
  // HSK 2
  { hanzi: '时间', pinyin: 'shí jiān', hanViet: 'thời gian', level: 2, meaning: 'thời gian, thì giờ' },
  { hanzi: '准备', pinyin: 'zhǔn bèi', hanViet: 'chuẩn bị', level: 2, meaning: 'chuẩn bị, dự định' },
  { hanzi: '开始', pinyin: 'kāi shǐ', hanViet: 'khai thủy', level: 2, meaning: 'bắt đầu' },
  { hanzi: '帮助', pinyin: 'bāng zhù', hanViet: 'bang trợ', level: 2, meaning: 'giúp đỡ' },
  { hanzi: '快乐', pinyin: 'kuài lè', hanViet: 'khoái lạc', level: 2, meaning: 'vui vẻ, hạnh phúc' },
  { hanzi: '希望', pinyin: 'xī wàng', hanViet: 'hy vọng', level: 2, meaning: 'hy vọng, mong muốn' },
  { hanzi: '运动', pinyin: 'yùn dòng', hanViet: 'vận động', level: 2, meaning: 'vận động, thể thao' },
  { hanzi: '旅游', pinyin: 'lǚ yóu', hanViet: 'lữ du', level: 2, meaning: 'du lịch' },
  // HSK 3
  { hanzi: '温暖', pinyin: 'wēn nuǎn', hanViet: 'ôn noãn', level: 3, meaning: 'ấm áp, ôn hòa' },
  { hanzi: '聪明', pinyin: 'cōng ming', hanViet: 'thông minh', level: 3, meaning: 'thông minh, sáng dạ' },
  { hanzi: '努力', pinyin: 'nǔ lì', hanViet: 'nỗ lực', level: 3, meaning: 'nỗ lực, cố gắng' },
  { hanzi: '环境', pinyin: 'huán jìng', hanViet: 'hoàn cảnh', level: 3, meaning: 'môi trường, hoàn cảnh' },
  { hanzi: '健康', pinyin: 'jiàn kāng', hanViet: 'kiện khang', level: 3, meaning: 'khỏe mạnh, sức khỏe' },
  { hanzi: '满意', pinyin: 'mǎn yì', hanViet: 'mãn ý', level: 3, meaning: 'hài lòng, vừa ý' },
  // HSK 4
  { hanzi: '坚持', pinyin: 'jiān chí', hanViet: 'kiên trì', level: 4, meaning: 'kiên trì, bền bỉ' },
  { hanzi: '经验', pinyin: 'jīng yàn', hanViet: 'kinh nghiệm', level: 4, meaning: 'kinh nghiệm' },
  { hanzi: '鼓励', pinyin: 'gǔ lì', hanViet: 'cổ lệ', level: 4, meaning: 'khích lệ, động viên' },
  { hanzi: '责任', pinyin: 'zé rèn', hanViet: 'trách nhiệm', level: 4, meaning: 'trách nhiệm' },
  { hanzi: '理想', pinyin: 'lǐ xiǎng', hanViet: 'lý tưởng', level: 4, meaning: 'lý tưởng, ước mơ' },
  { hanzi: '丰富', pinyin: 'fēng fù', hanViet: 'phong phú', level: 4, meaning: 'phong phú, dồi dào' },
  // HSK 5
  { hanzi: '珍惜', pinyin: 'zhēn xī', hanViet: 'trân tích', level: 5, meaning: 'trân trọng, quý trọng' },
  { hanzi: '把握', pinyin: 'bǎ wò', hanViet: 'bả ác', level: 5, meaning: 'nắm bắt, chắc chắn' },
  { hanzi: '效率', pinyin: 'xiào lǜ', hanViet: 'hiệu suất', level: 5, meaning: 'hiệu suất, năng suất' },
  { hanzi: '启发', pinyin: 'qǐ fā', hanViet: 'khải phát', level: 5, meaning: 'gợi mở, truyền cảm hứng' },
  { hanzi: '独立', pinyin: 'dú lì', hanViet: 'độc lập', level: 5, meaning: 'độc lập, tự chủ' },
  { hanzi: '谦虚', pinyin: 'qiān xū', hanViet: 'khiêm hư', level: 5, meaning: 'khiêm tốn' },
  // HSK 6
  { hanzi: '融会贯通', pinyin: 'róng huì guàn tōng', hanViet: 'dung hội quán thông', level: 6, meaning: 'hiểu thấu đáo, dung hợp nhuần nhuyễn' },
  { hanzi: '持之以恒', pinyin: 'chí zhī yǐ héng', hanViet: 'trì chi dĩ hằng', level: 6, meaning: 'kiên trì bền bỉ đến cùng' },
  { hanzi: '潜移默化', pinyin: 'qián yí mò huà', hanViet: 'tiềm di mặc hóa', level: 6, meaning: 'mưa dầm thấm lâu, chuyển biến âm thầm' },
  { hanzi: '精益求精', pinyin: 'jīng yì qiú jīng', hanViet: 'tinh ích cầu tinh', level: 6, meaning: 'không ngừng hoàn thiện' },
  { hanzi: '瞻前顾后', pinyin: 'zhān qián gù hòu', hanViet: 'chiêm tiền cố hậu', level: 6, meaning: 'nhìn trước ngó sau, đắn đo cẩn trọng' },
  { hanzi: '循序渐进', pinyin: 'xún xù jiàn jìn', hanViet: 'tuần tự tiệm tiến', level: 6, meaning: 'tiến từng bước vững chắc' },
];

export function parseHskNumber(hskLabelOrLevel: string | number | undefined): HskLevelNumber {
  if (typeof hskLabelOrLevel === 'number') {
    const clamped = Math.min(6, Math.max(1, Math.round(hskLabelOrLevel)));
    return clamped as HskLevelNumber;
  }
  const match = String(hskLabelOrLevel || '').match(/([1-6])/);
  if (match) {
    return Number(match[1]) as HskLevelNumber;
  }
  return 3;
}

/**
 * Phân loại từ vựng vào 5 cấp độ Mastery (0..4) và xác định trạng thái Cần ôn gấp (Overdue).
 */
export function classifyWordMasteryLevel(
  options: {
    learned?: boolean;
    srsRecord?: SrsWordRecord | SrsRecordLike | null;
  },
  now = Date.now()
): {
  masteryLevel: MasteryLevel;
  isOverdue: boolean;
  intervalDays: number;
  repetitions: number;
  easeFactor: number;
} {
  const { learned = false, srsRecord } = options;
  const intervalDays = Math.max(
    0,
    Number(srsRecord?.intervalDays ?? (srsRecord as SrsRecordLike | undefined)?.interval ?? 0) || 0
  );
  const repetitions = Math.max(
    0,
    Number(srsRecord?.reviewCount ?? (srsRecord as SrsRecordLike | undefined)?.repetitions ?? 0) || 0
  );
  const easeFactor = Number(srsRecord?.easeFactor ?? 2.5) || 2.5;
  const recordLearned = Boolean((srsRecord as SrsRecordLike | undefined)?.learned);

  // Check overdue status
  let isOverdue = false;
  if (srsRecord) {
    if ((srsRecord as SrsRecordLike).dueReview === true) {
      isOverdue = true;
    } else if ('slideId' in srsRecord) {
      isOverdue = isSrsDueToday(srsRecord as SrsWordRecord);
    } else {
      const nextTs =
        srsRecord.nextReviewTimestamp ??
        srsRecord.dueAt ??
        (typeof srsRecord.nextReviewDate === 'number'
          ? srsRecord.nextReviewDate
          : typeof srsRecord.nextReviewDate === 'string'
          ? Date.parse(srsRecord.nextReviewDate)
          : undefined);
      if (
        srsRecord.inMistakeBook ||
        srsRecord.rating === 'forgot' ||
        srsRecord.rating === 'hard' ||
        srsRecord.rating === 'again' ||
        (typeof nextTs === 'number' && !Number.isNaN(nextTs) && nextTs <= now)
      ) {
        isOverdue = true;
      }
    }
  }

  // Level 4: Đã thuộc lòng (Mastered, interval >= 21 ngày hoặc đánh dấu thuộc)
  if (intervalDays >= 21 || learned || recordLearned) {
    return {
      masteryLevel: 4,
      isOverdue,
      intervalDays,
      repetitions,
      easeFactor,
    };
  }

  // Level 3: Thuộc vững (Mature SRS, interval >= 7 ngày)
  if (intervalDays >= 7) {
    return {
      masteryLevel: 3,
      isOverdue,
      intervalDays,
      repetitions,
      easeFactor,
    };
  }

  // Nếu chưa có bản ghi SRS hoặc chưa từng ôn tập
  if (!srsRecord || (repetitions === 0 && intervalDays === 0 && !srsRecord.rating)) {
    return {
      masteryLevel: 0,
      isOverdue: false,
      intervalDays: 0,
      repetitions: 0,
      easeFactor,
    };
  }

  // Level 1: Mới làm quen (Learning, repetitions = 1)
  if (repetitions <= 1 && intervalDays === 0) {
    return {
      masteryLevel: 1,
      isOverdue,
      intervalDays,
      repetitions: Math.max(1, repetitions),
      easeFactor,
    };
  }
  if (repetitions === 1) {
    return {
      masteryLevel: 1,
      isOverdue,
      intervalDays,
      repetitions: 1,
      easeFactor,
    };
  }

  // Level 2: Đang ghi nhớ (Young SRS, interval < 7 ngày, repetitions > 1)
  return {
    masteryLevel: 2,
    isOverdue,
    intervalDays,
    repetitions,
    easeFactor,
  };
}

export interface HskLevelSummary {
  level: HskLevelNumber;
  totalCount: number;
  learnedOrMasteredCount: number;
  activeLearningCount: number;
  overdueCount: number;
  completionPercent: number;
  countsByMastery: Record<MasteryLevel, number>;
}

export interface HskMasteryHeatmapProps {
  slides: VocabSlide[];
  studentId?: string;
  srsRecords?: Record<string, SrsWordRecord>;
  onPracticeWriting: (slide: VocabSlide) => void;
  onOpenFlashcard: () => void;
  onPickSlide?: (index: number) => void;
}

export const HskMasteryHeatmap: React.FC<HskMasteryHeatmapProps> = ({
  slides,
  studentId,
  srsRecords: propSrsRecords,
  onPracticeWriting,
  onOpenFlashcard,
  onPickSlide,
}) => {
  const [dictEntries, setDictEntries] = useState<DictEntry[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<HskLevelNumber>(1);
  const [statusFilter, setStatusFilter] = useState<HeatmapStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [srsTick, setSrsTick] = useState(0);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Load full HSK 1-6 dictionary asynchronously on mount
  useEffect(() => {
    let cancelled = false;
    loadHsk1To6DictionaryEntries()
      .then((entries) => {
        if (!cancelled && entries.length > 0) {
          setDictEntries(entries);
        }
      })
      .catch(() => {
        // Fallback words already present
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to SRS updates from localStorage / custom events
  useEffect(() => {
    const handleRefresh = () => setSrsTick((t) => t + 1);
    window.addEventListener('hanu_srs_updated', handleRefresh);
    window.addEventListener('storage', handleRefresh);
    return () => {
      window.removeEventListener('hanu_srs_updated', handleRefresh);
      window.removeEventListener('storage', handleRefresh);
    };
  }, []);

  // Merge SRS records from props + storageService + hskStudyHelpers
  const mergedSrsByIdAndHanzi = useMemo(() => {
    void srsTick;
    const byId = new Map<string, SrsWordRecord | SrsRecordLike>();
    const byHanzi = new Map<string, SrsWordRecord | SrsRecordLike>();
    const learnedIds = getStudentLearnedSlideIds(studentId);

    const storedStudyRecords = loadStoredSrsRecords(slides, studentId);

    // 1. Stored SM-2 records from hskStudyHelpers.ts
    Object.values(storedStudyRecords).forEach((rec) => {
      if (!rec) return;
      byId.set(rec.slideId, rec);
      if (rec.hanzi) byHanzi.set(rec.hanzi.trim(), rec);
    });

    // 2. Explicit prop records (highest priority)
    if (propSrsRecords) {
      Object.values(propSrsRecords).forEach((rec) => {
        if (!rec) return;
        byId.set(rec.slideId, rec);
        if (rec.hanzi) byHanzi.set(rec.hanzi.trim(), rec);
      });
    }

    return { byId, byHanzi, learnedIds };
  }, [propSrsRecords, slides, studentId, srsTick]);

  // Build unified HSK 1-6 vocabulary items
  const allVocabItems = useMemo<HeatmapVocabItem[]>(() => {
    const now = Date.now();
    const seenHanzi = new Set<string>();
    const items: HeatmapVocabItem[] = [];

    // 1. Add active lesson slides first so they link directly to their lesson slide
    slides.forEach((slide) => {
      const cleanHanzi = (slide.hanzi || '').trim();
      if (!cleanHanzi || seenHanzi.has(cleanHanzi)) return;
      seenHanzi.add(cleanHanzi);

      const level = parseHskNumber(slide.hskLevel);
      const srsRecord =
        mergedSrsByIdAndHanzi.byId.get(slide.id) ||
        mergedSrsByIdAndHanzi.byHanzi.get(cleanHanzi);
      const isSlideLearned =
        Boolean(slide.learned) || mergedSrsByIdAndHanzi.learnedIds.has(slide.id);

      const classified = classifyWordMasteryLevel(
        { learned: isSlideLearned, srsRecord },
        now
      );

      items.push({
        id: slide.id,
        hanzi: cleanHanzi,
        pinyin: slide.pinyin,
        hanViet: slide.hanViet,
        meaning: slide.meaning,
        hskLevel: level,
        learned: slide.learned,
        slide,
        srsRecord,
        ...classified,
      });
    });

    // 2. Add full HSK 1-6 dictionary entries (or instant fallback before async load finishes)
    const sourceEntries =
      dictEntries.length > 0 ? dictEntries : INSTANT_HSK_FALLBACK_WORDS;

    sourceEntries.forEach((entry, idx) => {
      const cleanHanzi = (entry.hanzi || '').trim();
      if (!cleanHanzi || seenHanzi.has(cleanHanzi)) return;
      if (entry.level < 1 || entry.level > 6) return;
      seenHanzi.add(cleanHanzi);

      const level = entry.level as HskLevelNumber;
      const itemId = `hsk-${level}-${cleanHanzi}-${idx}`;
      const srsRecord =
        mergedSrsByIdAndHanzi.byId.get(itemId) ||
        mergedSrsByIdAndHanzi.byHanzi.get(cleanHanzi);

      const classified = classifyWordMasteryLevel(
        { learned: false, srsRecord },
        now
      );

      items.push({
        id: itemId,
        hanzi: cleanHanzi,
        pinyin: entry.pinyin,
        hanViet: entry.hanViet || '—',
        meaning: entry.meaning,
        hskLevel: level,
        learned: classified.masteryLevel === 4,
        srsRecord,
        ...classified,
      });
    });

    return items;
  }, [slides, dictEntries, mergedSrsByIdAndHanzi]);

  // Compute 6-level summary statistics for the Top Overview
  const levelSummaries = useMemo<HskLevelSummary[]>(() => {
    const buckets = new Map<HskLevelNumber, HeatmapVocabItem[]>();
    ([1, 2, 3, 4, 5, 6] as HskLevelNumber[]).forEach((lvl) => buckets.set(lvl, []));

    allVocabItems.forEach((item) => {
      buckets.get(item.hskLevel)?.push(item);
    });

    return ([1, 2, 3, 4, 5, 6] as HskLevelNumber[]).map((level) => {
      const list = buckets.get(level) || [];
      const countsByMastery: Record<MasteryLevel, number> = {
        0: 0,
        1: 0,
        2: 0,
        3: 0,
        4: 0,
      };
      let overdueCount = 0;

      list.forEach((item) => {
        countsByMastery[item.masteryLevel] += 1;
        if (item.isOverdue) overdueCount += 1;
      });

      const totalCount = list.length;
      const learnedOrMasteredCount = countsByMastery[3] + countsByMastery[4];
      const activeLearningCount = countsByMastery[1] + countsByMastery[2];
      const completionPercent =
        totalCount > 0
          ? Math.min(100, Math.round((learnedOrMasteredCount / totalCount) * 100))
          : 0;

      return {
        level,
        totalCount,
        learnedOrMasteredCount,
        activeLearningCount,
        overdueCount,
        completionPercent,
        countsByMastery,
      };
    });
  }, [allVocabItems]);

  // Filter items for the selected HSK level, status filter, and search query
  const filteredLevelItems = useMemo<HeatmapVocabItem[]>(() => {
    const cleanQuery = searchQuery.trim().toLowerCase();
    const plainQuery = stripDiacritics(cleanQuery);

    const matching = allVocabItems.filter((item) => {
      if (item.hskLevel !== selectedLevel) return false;

      if (statusFilter === 'learning') {
        if (item.masteryLevel !== 1 && item.masteryLevel !== 2) return false;
      } else if (statusFilter === 'overdue') {
        if (!item.isOverdue) return false;
      } else if (statusFilter === 'mastered') {
        if (item.masteryLevel !== 3 && item.masteryLevel !== 4) return false;
      }

      if (cleanQuery) {
        const matchHanzi = item.hanzi.toLowerCase().includes(cleanQuery);
        const matchPinyin =
          item.pinyin.toLowerCase().includes(cleanQuery) ||
          stripDiacritics(item.pinyin).includes(plainQuery);
        const matchHanViet =
          item.hanViet.toLowerCase().includes(cleanQuery) ||
          stripDiacritics(item.hanViet).includes(plainQuery);
        const matchMeaning =
          item.meaning.toLowerCase().includes(cleanQuery) ||
          stripDiacritics(item.meaning).includes(plainQuery);
        if (!matchHanzi && !matchPinyin && !matchHanViet && !matchMeaning) {
          return false;
        }
      }

      return true;
    });

    // Sort studied / overdue words first so learners immediately see their active progress on Page 1
    return matching.sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      if (a.masteryLevel !== b.masteryLevel) return b.masteryLevel - a.masteryLevel;
      const aInDeck = a.slide ? 1 : 0;
      const bInDeck = b.slide ? 1 : 0;
      return bInDeck - aInDeck;
    });
  }, [allVocabItems, selectedLevel, statusFilter, searchQuery]);

  // Reset pagination when level, status filter, or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedLevel, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredLevelItems.length / HEATMAP_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * HEATMAP_PAGE_SIZE;
    return filteredLevelItems.slice(start, start + HEATMAP_PAGE_SIZE);
  }, [filteredLevelItems, safePage]);

  const selectedItem = useMemo(
    () => allVocabItems.find((item) => item.id === selectedItemId) || null,
    [allVocabItems, selectedItemId]
  );

  // Close popover on Escape
  useEffect(() => {
    if (!selectedItemId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedItemId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItemId]);

  const handlePracticeWordWriting = (item: HeatmapVocabItem) => {
    if (item.slide) {
      onPracticeWriting(item.slide);
      setSelectedItemId(null);
      return;
    }

    const existingSlideIndex = slides.findIndex((s) => s.hanzi.trim() === item.hanzi.trim());
    if (existingSlideIndex >= 0) {
      onPracticeWriting(slides[existingSlideIndex]);
      if (onPickSlide) onPickSlide(existingSlideIndex);
      setSelectedItemId(null);
      return;
    }

    const customSlide = createCustomVocabSlide(
      {
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        hanViet: item.hanViet,
        meaning: item.meaning,
        hskLevel: `HSK ${item.hskLevel}`,
      },
      slides.length + 1
    );
    if (customSlide) {
      onPracticeWriting(customSlide);
      setSelectedItemId(null);
    }
  };

  const totalMasteredAcrossAll = levelSummaries.reduce(
    (sum, s) => sum + s.learnedOrMasteredCount,
    0
  );
  const totalLearningAcrossAll = levelSummaries.reduce(
    (sum, s) => sum + s.activeLearningCount,
    0
  );
  const totalOverdueAcrossAll = levelSummaries.reduce(
    (sum, s) => sum + s.overdueCount,
    0
  );

  return (
    <section
      data-testid="hsk-mastery-heatmap"
      aria-label="Bản đồ thành thạo từ vựng HSK 1 đến HSK 6"
      className="mb-8 rounded-2xl border border-border bg-surface/90 backdrop-blur-xl p-4 sm:p-6 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-500 mb-1">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>HSK 1 – HSK 6 Vocabulary Mastery Heatmap</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-ink tracking-tight">
            Bản đồ Thành thạo Chữ Hán & Chu kỳ SRS
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Trực quan hóa mức độ ghi nhớ từng từ vựng theo thuật toán lặp lại ngắt quãng SM-2. Chạm vào ô chữ Hán bất kỳ để nghe phát âm, luyện viết nét hoặc ôn Flashcard.
          </p>
        </div>

        {/* Quick aggregate pills */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-semibold text-amber-600 dark:text-amber-300">
            <span className="w-2 h-2 rounded-full bg-amber-400" aria-hidden="true" />
            <span>Đã thuộc: {totalMasteredAcrossAll} từ</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            <span>Đang học: {totalLearningAcrossAll} từ</span>
          </div>
          {totalOverdueAcrossAll > 0 && (
            <button
              type="button"
              onClick={() => {
                const firstOverdueLevel =
                  levelSummaries.find((s) => s.overdueCount > 0)?.level || selectedLevel;
                setSelectedLevel(firstOverdueLevel);
                setStatusFilter('overdue');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
              <span>Cần ôn gấp: {totalOverdueAcrossAll} từ</span>
            </button>
          )}
        </div>
      </div>

      {/* PART 1: Thanh Tiến Độ 6 Cấp (HSK 1 – HSK 6 Overview) */}
      <div
        data-testid="hsk-mastery-6level-overview"
        className="mb-6"
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Thanh Tiến Độ 6 Cấp (HSK 1 – HSK 6 Overview)
          </h3>
          <span className="text-[11px] text-ink-subtle">
            Bấm vào từng cấp để lọc lưới chữ Hán bên dưới
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {levelSummaries.map((summary) => {
            const isSelected = selectedLevel === summary.level;
            const total = Math.max(1, summary.totalCount);
            const pct4 = (summary.countsByMastery[4] / total) * 100;
            const pct3 = (summary.countsByMastery[3] / total) * 100;
            const pct2 = (summary.countsByMastery[2] / total) * 100;
            const pct1 = (summary.countsByMastery[1] / total) * 100;
            const pct0 = Math.max(0, 100 - pct4 - pct3 - pct2 - pct1);

            return (
              <button
                key={summary.level}
                type="button"
                data-testid={`hsk-overview-card-${summary.level}`}
                onClick={() => setSelectedLevel(summary.level)}
                className={`group text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-emerald-500/60 bg-emerald-500/10 shadow-xs ring-1 ring-emerald-500/30'
                    : 'border-border bg-surface-2/60 hover:bg-surface-2 hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-xs font-extrabold tracking-tight text-ink">
                    HSK {summary.level}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {summary.completionPercent}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-1 text-[11px] text-ink-muted mb-2 tabular-nums">
                  <span>
                    <strong className="text-ink font-semibold">
                      {summary.learnedOrMasteredCount}
                    </strong>
                    /{summary.totalCount} từ
                  </span>
                  {summary.overdueCount > 0 ? (
                    <span className="text-[10px] font-semibold text-rose-500">
                      {summary.overdueCount} cần ôn
                    </span>
                  ) : summary.activeLearningCount > 0 ? (
                    <span className="text-[10px] text-teal-500">
                      +{summary.activeLearningCount} đang học
                    </span>
                  ) : null}
                </div>

                {/* Stacked Progress Bar 5 màu */}
                <div
                  data-testid={`hsk-stacked-bar-${summary.level}`}
                  className="h-2 w-full rounded-full overflow-hidden flex bg-slate-800/40 border border-white/5"
                  title={`HSK ${summary.level}: Đã thuộc lòng ${summary.countsByMastery[4]} · Thuộc vững ${summary.countsByMastery[3]} · Đang ghi nhớ ${summary.countsByMastery[2]} · Mới làm quen ${summary.countsByMastery[1]} · Chưa học ${summary.countsByMastery[0]}`}
                >
                  {pct4 > 0 && (
                    <div
                      style={{ width: `${pct4}%` }}
                      className="h-full bg-amber-400 transition-all duration-300"
                    />
                  )}
                  {pct3 > 0 && (
                    <div
                      style={{ width: `${pct3}%` }}
                      className="h-full bg-emerald-400 transition-all duration-300"
                    />
                  )}
                  {pct2 > 0 && (
                    <div
                      style={{ width: `${pct2}%` }}
                      className="h-full bg-emerald-600 transition-all duration-300"
                    />
                  )}
                  {pct1 > 0 && (
                    <div
                      style={{ width: `${pct1}%` }}
                      className="h-full bg-teal-500 transition-all duration-300"
                    />
                  )}
                  {pct0 > 0 && (
                    <div
                      style={{ width: `${pct0}%` }}
                      className="h-full bg-transparent"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* PART 2: Bản đồ Lưới Chữ Hán (Character Grid Heatmap) */}
      <div
        data-testid="hsk-mastery-grid-heatmap"
        className="rounded-xl border border-border bg-slate-950/85 text-slate-100 p-4 sm:p-5 shadow-inner"
      >
        {/* Filter Controls Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          {/* Quick Level Selector Tabs: [HSK 1] .. [HSK 6] */}
          <div
            role="tablist"
            aria-label="Chọn cấp độ HSK"
            className="flex flex-wrap items-center gap-1.5"
          >
            {([1, 2, 3, 4, 5, 6] as HskLevelNumber[]).map((lvl) => {
              const active = selectedLevel === lvl;
              const summary = levelSummaries[lvl - 1];
              return (
                <button
                  key={lvl}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`heatmap-level-tab-${lvl}`}
                  onClick={() => setSelectedLevel(lvl)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
                      : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-white/5'
                  }`}
                >
                  <span>HSK {lvl}</span>
                  <span
                    className={`ml-1.5 text-[10px] tabular-nums ${
                      active ? 'text-slate-900/80 font-extrabold' : 'text-slate-400'
                    }`}
                  >
                    ({summary?.totalCount || 0})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Status Filter & Quick Search */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Lọc theo trạng thái học"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-white/10"
            >
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'learning', label: 'Đang học' },
                  { id: 'overdue', label: 'Cần ôn gấp' },
                  { id: 'mastered', label: 'Đã thuộc' },
                ] as Array<{ id: HeatmapStatusFilter; label: string }>
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`heatmap-filter-${tab.id}`}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-700 text-white shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-testid="heatmap-search-input"
                placeholder="Tìm chữ Hán, Pinyin, nghĩa..."
                aria-label="Tìm từ vựng trong Heatmap"
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-900/90 border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 1-Tap Quick Actions Liquid Glass Popover */}
        {selectedItem && (
          <div
            ref={popoverRef}
            data-testid="heatmap-word-popover"
            role="dialog"
            aria-label={`Chi tiết từ vựng ${selectedItem.hanzi}`}
            className="mb-4 rounded-xl border border-white/15 bg-slate-900/90 backdrop-blur-2xl p-4 shadow-[0_12px_36px_rgba(0,0,0,0.5)] animate-in fade-in duration-150"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                {/* Large Hanzi tile */}
                <button
                  type="button"
                  onClick={() => speakChinese(selectedItem.hanzi)}
                  title="Nghe phát âm"
                  className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                    MASTERY_LEVEL_CONFIG[selectedItem.masteryLevel].tileClass
                  }`}
                >
                  <span className="hanzi text-xl font-bold leading-none">
                    {selectedItem.hanzi}
                  </span>
                </button>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="hanzi text-lg font-extrabold text-white">
                      {selectedItem.hanzi}
                    </span>
                    <span className="text-sm font-semibold text-emerald-300">
                      {selectedItem.pinyin}
                    </span>
                    {selectedItem.hanViet && selectedItem.hanViet !== '—' && (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold uppercase tracking-wide text-amber-200">
                        {selectedItem.hanViet}
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="heatmap-popover-speak-btn"
                      onClick={() => speakChinese(selectedItem.hanzi)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Nghe</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-200 mt-1 line-clamp-2">
                    {selectedItem.meaning}
                  </p>

                  {/* SRS Metadata row */}
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-md border ${
                        MASTERY_LEVEL_CONFIG[selectedItem.masteryLevel].badgeClass
                      }`}
                    >
                      Lv.{selectedItem.masteryLevel} ·{' '}
                      {MASTERY_LEVEL_CONFIG[selectedItem.masteryLevel].shortLabel}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      Chu kỳ SRS: <strong className="text-slate-200">{selectedItem.intervalDays} ngày</strong>
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      Số lần ôn: <strong className="text-slate-200">{selectedItem.repetitions}</strong>
                    </span>
                    {selectedItem.isOverdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold">
                        <AlertCircle className="w-3 h-3" aria-hidden="true" />
                        Đang đến hạn ôn tập
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 2 Quick Navigation Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="heatmap-popover-write-btn"
                  onClick={() => handlePracticeWordWriting(selectedItem)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Luyện viết nét</span>
                </button>
                <button
                  type="button"
                  data-testid="heatmap-popover-flashcard-btn"
                  onClick={() => {
                    setSelectedItemId(null);
                    onOpenFlashcard();
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ôn Flashcard</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(null)}
                  aria-label="Đóng bảng chi tiết từ"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Character Tiles Grid (40x40px tiles) */}
        {paginatedItems.length === 0 ? (
          <div
            data-testid="heatmap-empty-state"
            className="py-10 text-center text-slate-400 text-xs sm:text-sm"
          >
            Không tìm thấy từ vựng HSK {selectedLevel} phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div
            data-testid="heatmap-tiles-grid"
            className="flex flex-wrap gap-1.5"
          >
            {paginatedItems.map((item) => {
              const meta = MASTERY_LEVEL_CONFIG[item.masteryLevel];
              const isSelected = selectedItemId === item.id;
              const charLen = Array.from(item.hanzi).length;
              const fontSizeClass =
                charLen === 1
                  ? 'text-base'
                  : charLen === 2
                  ? 'text-xs'
                  : 'text-[10px] leading-tight';

              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`heatmap-tile-${item.hanzi}`}
                  data-mastery-level={item.masteryLevel}
                  data-overdue={item.isOverdue ? 'true' : 'false'}
                  onClick={() =>
                    setSelectedItemId((prev) => (prev === item.id ? null : item.id))
                  }
                  title={`${item.hanzi} (${item.pinyin}) — ${item.meaning} [${meta.shortLabel}]`}
                  className={`relative w-10 h-10 rounded-lg border flex items-center justify-center select-none transition-all duration-150 cursor-pointer ${
                    meta.tileClass
                  } ${
                    isSelected
                      ? 'ring-2 ring-white scale-105 z-10'
                      : 'hover:scale-105'
                  }`}
                >
                  <span className={`hanzi ${fontSizeClass} tracking-tighter px-0.5 truncate`}>
                    {item.hanzi}
                  </span>

                  {/* Overdue Red Dot in top-right corner */}
                  {item.isOverdue && (
                    <span
                      data-testid="heatmap-overdue-dot"
                      aria-label="Cần ôn tập"
                      className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-slate-950 shadow-[0_0_6px_rgba(244,63,94,0.9)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Pagination Bar (100 words/page) & Legend */}
        <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Legend */}
          <div
            data-testid="heatmap-legend"
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-300"
          >
            {([0, 1, 2, 3, 4] as MasteryLevel[]).map((lvl) => (
              <div key={lvl} className="inline-flex items-center gap-1.5">
                <span
                  className={`w-3.5 h-3.5 rounded-sm border inline-block ${MASTERY_LEVEL_CONFIG[lvl].tileClass}`}
                />
                <span>{MASTERY_LEVEL_CONFIG[lvl].shortLabel}</span>
              </div>
            ))}
            <div className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block ring-2 ring-slate-900" />
              <span className="text-rose-300 font-medium">Cần ôn gấp (Overdue)</span>
            </div>
          </div>

          {/* Pagination Controls */}
          <div
            data-testid="heatmap-pagination"
            className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-300 shrink-0"
          >
            <span className="tabular-nums text-[11px] text-slate-400">
              Hiển thị {(safePage - 1) * HEATMAP_PAGE_SIZE + (paginatedItems.length > 0 ? 1 : 0)}–
              {(safePage - 1) * HEATMAP_PAGE_SIZE + paginatedItems.length} /{' '}
              <strong className="text-slate-200">{filteredLevelItems.length}</strong> từ
            </span>
            {totalPages > 1 && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid="heatmap-prev-page"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Trang trước"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-200 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="px-2 text-[11px] font-semibold tabular-nums">
                  Trang {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  data-testid="heatmap-next-page"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Trang tiếp"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-200 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
