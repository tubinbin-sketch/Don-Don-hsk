import { CityTour } from './toys/CityTour';
import { cities } from './toys/collection';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  PenTool,
  Search,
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
}

export const MASTERY_LEVEL_CONFIG: Record<MasteryLevel, MasteryLevelMeta> = {
  0: {
    level: 0,
    label: 'Chưa học',
    shortLabel: 'Chưa học',
    description: 'Chưa từng lật thẻ hoặc luyện viết',
    tileClass: 'bg-surface-2/60 text-ink-muted ring-1 ring-inset ring-border hover:text-ink',
    barClass: 'bg-border',
  },
  1: {
    level: 1,
    label: 'Mới làm quen',
    shortLabel: 'Mới làm quen',
    description: 'Mới ôn 1 lần (repetitions = 1) hoặc đang làm quen',
    tileClass: 'bg-tint-teal text-tint-teal-fg',
    barClass: 'bg-tint-teal-fg',
  },
  2: {
    level: 2,
    label: 'Đang ghi nhớ',
    shortLabel: 'Đang ghi nhớ',
    description: 'Chu kỳ ôn tập dưới 7 ngày',
    tileClass: 'bg-tint-green text-tint-green-fg',
    barClass: 'bg-success/55',
  },
  3: {
    level: 3,
    label: 'Thuộc vững',
    shortLabel: 'Thuộc vững',
    description: 'Chu kỳ ôn tập từ 7 ngày',
    tileClass: 'bg-success text-surface font-semibold',
    barClass: 'bg-success',
  },
  4: {
    level: 4,
    label: 'Đã thuộc lòng',
    shortLabel: 'Đã thuộc lòng',
    description: 'Chu kỳ >= 21 ngày hoặc đã đánh dấu thuộc lòng',
    tileClass: 'bg-gold text-surface font-semibold',
    barClass: 'bg-gold',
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
  const [expanded, setExpanded] = useState(false);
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

  const levelTabs: Array<{ id: HeatmapStatusFilter; label: string }> = [
    { id: 'all', label: 'Tất cả' },
    { id: 'learning', label: 'Đang học' },
    { id: 'overdue', label: 'Cần ôn' },
    { id: 'mastered', label: 'Đã thuộc' },
  ];
  const selectedSummary = levelSummaries[selectedLevel - 1];

  return (
    <section
      data-testid="hsk-mastery-heatmap"
      aria-labelledby="hsk-journey-heading"
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-(--ds-shadow-card)"
    >
      {/* Tiêu đề và tổng số: một dòng chữ, không dùng nhãn màu. */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="hsk-journey-heading" className="text-[15px] font-semibold text-ink">
            Hành trình từ vựng HSK 1–6
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Chọn một cấp, rồi chạm vào chữ để nghe, luyện viết hoặc ôn.
          </p>
        </div>
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
          <div className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
            <dt>Đã thuộc</dt>
            <dd className="font-semibold text-ink">{totalMasteredAcrossAll}</dd>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            <dt>Đang học</dt>
            <dd className="font-semibold text-ink">{totalLearningAcrossAll}</dd>
          </div>
          {totalOverdueAcrossAll > 0 && (
            <div className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-danger" aria-hidden="true" />
              <dt>Cần ôn</dt>
              <dd>
                <button
                  type="button"
                  data-testid="heatmap-show-overdue-btn"
                  onClick={() => {
                    const firstOverdueLevel =
                      levelSummaries.find((s) => s.overdueCount > 0)?.level || selectedLevel;
                    setSelectedLevel(firstOverdueLevel);
                    setExpanded(true);
                    setStatusFilter('overdue');
                  }}
                  className="font-semibold text-danger underline-offset-2 hover:underline cursor-pointer"
                >
                  {totalOverdueAcrossAll}
                </button>
              </dd>
            </div>
          )}
        </dl>
      </div>

      {/* Thang 6 cấp: một dải liền, mỗi ô là một cấp. Chỗ chọn cấp duy nhất. */}
      <div
        data-testid="hsk-mastery-6level-overview"
        role="group"
        aria-label="Chọn cấp HSK"
        className="city-route"
      >
        {levelSummaries.map((summary) => {
          const city = cities[summary.level - 1];
          const isSelected = selectedLevel === summary.level;
          const total = Math.max(1, summary.totalCount);
          const segments: Array<{ lvl: MasteryLevel; pct: number }> = ([4, 3, 2, 1] as MasteryLevel[]).map(
            (lvl) => ({ lvl, pct: (summary.countsByMastery[lvl] / total) * 100 })
          );
          return (
            <button
              key={summary.level}
              type="button"
              data-testid={`hsk-overview-card-${summary.level}`}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedLevel(summary.level);
                setExpanded(true);
              }}
              className={`relative flex min-h-16 flex-col justify-between gap-1.5 px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
                isSelected ? 'bg-primary-soft' : 'bg-surface hover:bg-surface-2'
              }`}
            >
              <img src={'/models/' + city.model + '.webp'} width="136" height="128" alt="" loading="lazy"/>
              <strong>{city.name}</strong>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className={`whitespace-nowrap text-[13px] font-semibold ${isSelected ? 'text-primary' : 'text-ink'}`}>
                  HSK {summary.level}
                </span>
                <span className="text-[11px] tabular-nums text-ink-muted">
                  {summary.learnedOrMasteredCount}/{summary.totalCount}
                </span>
              </span>
              <span
                data-testid={`hsk-stacked-bar-${summary.level}`}
                title={`HSK ${summary.level}: đã thuộc lòng ${summary.countsByMastery[4]}, thuộc vững ${summary.countsByMastery[3]}, đang ghi nhớ ${summary.countsByMastery[2]}, mới làm quen ${summary.countsByMastery[1]}, chưa học ${summary.countsByMastery[0]}`}
                className="flex h-1 w-full overflow-hidden rounded-full bg-surface-2"
              >
                {segments.map(({ lvl, pct }) =>
                  pct > 0 ? (
                    <span key={lvl} style={{ width: `${pct}%` }} className={`h-full ${MASTERY_LEVEL_CONFIG[lvl].barClass}`} />
                  ) : null
                )}
              </span>
              {summary.overdueCount > 0 && (
                <span
                  className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-danger"
                  aria-label={`${summary.overdueCount} từ cần ôn`}
                />
              )}
              {isSelected && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
            </button>
          );
        })}
      </div>

      <CityTour level={selectedLevel} study={level => { setSelectedLevel(level); setExpanded(true); }}/>
      {expanded ? (
      <>
      {/* Bản đồ chữ của cấp đang chọn */}
      <div data-testid="hsk-mastery-grid-heatmap" className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] font-semibold text-ink" data-testid="heatmap-selected-level">
            HSK {selectedLevel}
            <span className="ml-1.5 font-normal text-ink-muted tabular-nums">
              · {selectedSummary?.totalCount || 0} từ · đã thuộc {selectedSummary?.completionPercent || 0}%
            </span>
          </p>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div
              role="group"
              aria-label="Lọc theo trạng thái học"
              className="inline-flex items-center rounded-lg bg-surface-2 p-0.5"
            >
              {levelTabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`heatmap-filter-${tab.id}`}
                    aria-pressed={active}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`h-9 sm:h-7 rounded-md px-3 sm:px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      active ? 'bg-surface text-ink shadow-(--ds-shadow-flat)' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-0 basis-full sm:w-52 sm:basis-auto">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-testid="heatmap-search-input"
                placeholder="Tìm chữ, pinyin, nghĩa"
                aria-label="Tìm từ trong bản đồ chữ"
                className="h-8 w-full rounded-lg border border-border bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 sm:h-6 sm:w-6 -translate-y-1/2 place-items-center rounded text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Chi tiết một từ */}
        {selectedItem && (
          <div
            ref={popoverRef}
            data-testid="heatmap-word-popover"
            role="dialog"
            aria-label={`Chi tiết từ ${selectedItem.hanzi}`}
            className="mb-3 flex flex-col gap-3 rounded-xl border border-border bg-surface-2/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => speakChinese(selectedItem.hanzi)}
                aria-label={`Nghe ${selectedItem.hanzi}`}
                className="grid h-14 min-w-14 shrink-0 place-items-center rounded-xl border border-border bg-surface px-2 transition-transform active:scale-95 cursor-pointer"
              >
                <span lang="zh-CN" className="font-hanzi text-2xl font-semibold leading-none text-ink">
                  {selectedItem.hanzi}
                </span>
              </button>
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-semibold text-primary">{selectedItem.pinyin}</span>
                  {selectedItem.hanViet && selectedItem.hanViet !== '—' && (
                    <span className="text-xs text-ink-muted">{selectedItem.hanViet}</span>
                  )}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[13px] text-ink">{selectedItem.meaning}</p>
                <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                  {MASTERY_LEVEL_CONFIG[selectedItem.masteryLevel].shortLabel} · chu kỳ ôn {selectedItem.intervalDays} ngày · đã ôn {selectedItem.repetitions} lần
                  {selectedItem.isOverdue && <span className="ml-1 font-semibold text-danger">· đến hạn ôn</span>}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="heatmap-popover-speak-btn"
                onClick={() => speakChinese(selectedItem.hanzi)}
                aria-label={`Nghe ${selectedItem.hanzi}`}
                className="grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink cursor-pointer"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="heatmap-popover-write-btn"
                onClick={() => handlePracticeWordWriting(selectedItem)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
              >
                <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
                Luyện viết
              </button>
              <button
                type="button"
                data-testid="heatmap-popover-flashcard-btn"
                onClick={() => {
                  setSelectedItemId(null);
                  onOpenFlashcard();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-2 cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Ôn Flashcard
              </button>
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                aria-label="Đóng chi tiết từ"
                className="grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {paginatedItems.length === 0 ? (
          <p data-testid="heatmap-empty-state" className="py-10 text-center text-[13px] text-ink-muted">
            Không có từ HSK {selectedLevel} nào khớp bộ lọc này.
          </p>
        ) : (
          <div
            data-testid="heatmap-tiles-grid"
            className="flex flex-wrap gap-1"
          >
            {paginatedItems.map((item) => {
              const meta = MASTERY_LEVEL_CONFIG[item.masteryLevel];
              const isSelected = selectedItemId === item.id;
              const charLen = Array.from(item.hanzi).length;
              const fontSizeClass = charLen === 1 ? 'text-base' : charLen === 2 ? 'text-[13px]' : 'text-[10px]';
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`heatmap-tile-${item.hanzi}`}
                  data-mastery-level={item.masteryLevel}
                  data-overdue={item.isOverdue ? 'true' : 'false'}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedItemId((prev) => (prev === item.id ? null : item.id))}
                  title={`${item.hanzi} (${item.pinyin}) — ${item.meaning} · ${meta.shortLabel}`}
                  className={`relative grid h-10 w-10 place-items-center rounded-md select-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${meta.tileClass} ${
                    isSelected ? 'ring-2 ring-primary' : ''
                  }`}
                >
                  <span lang="zh-CN" className={`font-hanzi ${fontSizeClass} leading-none tracking-tighter`}>
                    {item.hanzi}
                  </span>
                  {item.isOverdue && (
                    <span
                      data-testid="heatmap-overdue-dot"
                      aria-label="Cần ôn"
                      className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-danger"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <ul data-testid="heatmap-legend" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            {([0, 1, 2, 3, 4] as MasteryLevel[]).map((lvl) => (
              <li key={lvl} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-[3px] ${MASTERY_LEVEL_CONFIG[lvl].tileClass}`} />
                {MASTERY_LEVEL_CONFIG[lvl].shortLabel}
              </li>
            ))}
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-danger" />
              Cần ôn
            </li>
          </ul>

          <div data-testid="heatmap-pagination" className="flex items-center justify-between gap-2 text-[11px] text-ink-muted sm:justify-end">
            <span className="tabular-nums">
              {(safePage - 1) * HEATMAP_PAGE_SIZE + (paginatedItems.length > 0 ? 1 : 0)}–
              {(safePage - 1) * HEATMAP_PAGE_SIZE + paginatedItems.length} / {filteredLevelItems.length} từ
            </span>
            {totalPages > 1 && (
              <span className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid="heatmap-prev-page"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Trang trước"
                  className="grid h-10 w-10 sm:h-7 sm:w-7 place-items-center rounded-md text-ink hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="tabular-nums">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  data-testid="heatmap-next-page"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Trang tiếp"
                  className="grid h-10 w-10 sm:h-7 sm:w-7 place-items-center rounded-md text-ink hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
      </>
      ) : (
        <button
          type="button"
          data-testid="heatmap-expand-btn"
          onClick={() => setExpanded(true)}
          className="mt-4 w-full rounded-xl border border-border py-2.5 text-sm font-semibold text-primary hover:bg-surface-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Xem chữ của HSK {selectedLevel}
        </button>
      )}
    </section>
  );
};
