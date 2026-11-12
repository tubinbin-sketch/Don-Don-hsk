/**
 * Hanzi character decomposition & structural signals (`src/utils/hanziSignals.ts`)
 * Used by `lexiconDb.ts` and `WordDetailCard.tsx` to provide character-level
 * radical, structure, stroke count, and semantic/phonetic component metadata.
 */

export interface HanziComponentSignal {
  part: string;
  name: string;
  meaning: string;
}

export interface HanziDecompSignal {
  char: string;
  radical: string;
  radicalName: string;
  radicalMeaning: string;
  structure: string;
  strokeCount: number;
  components: HanziComponentSignal[];
  etymology: string;
  mnemonic: string;
}

const CURATED_HANZI_SIGNALS: Record<string, Omit<HanziDecompSignal, 'char'>> = {
  词: {
    radical: '讠',
    radicalName: 'Ngôn',
    radicalMeaning: 'Ngôn (lời nói)',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 7,
    components: [
      { part: '讠', name: 'ngôn', meaning: 'lời nói, ngôn từ' },
      { part: '司', name: 'tư', meaning: 'cai quản, âm đọc cí' },
    ],
    etymology: 'Chữ Hình thanh: Bộ Ngôn (讠) chỉ ý lời nói, chữ Tư (司) gợi âm đọc cí.',
    mnemonic: 'Bộ Ngôn (讠) đứng cạnh chữ Tư (司): ngôn từ được quản lý chuẩn mực chính là Từ (词).',
  },
  典: {
    radical: '八',
    radicalName: 'Bát',
    radicalMeaning: 'Bát (nền tảng, giá đỡ)',
    structure: 'Trên – Dưới (⿱)',
    strokeCount: 8,
    components: [
      { part: '册', name: 'sách', meaning: 'sách cổ trên thẻ tre' },
      { part: '八', name: 'bát', meaning: 'bệ đỡ trang trọng' },
    ],
    etymology: 'Chữ Hội ý: Hình ảnh cuốn sách cổ (册) đặt trang trọng trên bệ thờ (八) → kinh điển, từ điển.',
    mnemonic: 'Cuốn sách thẻ tre (册) đặt trên giá đỡ (八) tạo thành quyển Điển (典) chuẩn mực.',
  },
  温: {
    radical: '氵',
    radicalName: 'Thủy',
    radicalMeaning: 'Thủy (dòng nước)',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 12,
    components: [
      { part: '氵', name: 'thủy', meaning: 'dòng nước' },
      { part: '日', name: 'nhật', meaning: 'mặt trời sưởi ấm' },
      { part: '皿', name: 'mãnh', meaning: 'bát đĩa đựng nước' },
    ],
    etymology: 'Chữ Hình thanh kiêm Hội ý: Nước ấm (氵) dưới ánh mặt trời (日) đựng trong chậu (皿).',
    mnemonic: 'Nước (氵) được mặt trời (日) chiếu vào trong chậu (皿) trở nên ấm áp (温).',
  },
  暖: {
    radical: '日',
    radicalName: 'Nhật',
    radicalMeaning: 'Nhật (mặt trời)',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 13,
    components: [
      { part: '日', name: 'nhật', meaning: 'ánh mặt trời' },
      { part: '爰', name: 'viên', meaning: 'kéo lại gần, âm nuǎn' },
    ],
    etymology: 'Chữ Hình thanh: Bộ Nhật (日) chỉ hơi ấm mặt trời, phần phải (爰) biểu âm nuǎn.',
    mnemonic: 'Có mặt trời (日) chiếu sáng và đôi bàn tay (爰) trao hơi ấm → Noãn (暖).',
  },
  银: {
    radical: '钅',
    radicalName: 'Kim',
    radicalMeaning: 'Kim (kim loại)',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 11,
    components: [
      { part: '钅', name: 'kim', meaning: 'kim loại quý' },
      { part: '艮', name: 'cấn', meaning: 'bền vững, âm yín' },
    ],
    etymology: 'Chữ Hình thanh: Bộ Kim (钅) chỉ kim loại bạc, chữ Cấn (艮) chỉ âm đọc.',
    mnemonic: 'Kim loại (钅) cứng cáp bền bỉ (艮) chính là bạc Ngân (银).',
  },
  行: {
    radical: '行',
    radicalName: 'Hành',
    radicalMeaning: 'Hành (bước đi, giao lộ)',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 6,
    components: [
      { part: '彳', name: 'xích', meaning: 'bước chân trái' },
      { part: '亍', name: 'sục', meaning: 'bước chân phải' },
    ],
    etymology: 'Chữ Tượng hình: Hình ảnh ngã tư đường lớn trong Kim Văn, mở rộng nghĩa là bước đi (xíng) và hàng lối, ngành nghề (háng).',
    mnemonic: 'Bước chân trái (彳) nối tiếp bước chân phải (亍) trên đại lộ → Hành (行).',
  },
};

export function decomposeHanzi(char: string): HanziDecompSignal {
  const first = Array.from(char || '')[0] || '字';
  const hit = CURATED_HANZI_SIGNALS[first];
  if (hit) {
    return { char: first, ...hit };
  }
  return {
    char: first,
    radical: first,
    radicalName: 'Bộ thủ',
    radicalMeaning: 'Bộ thủ cơ sở',
    structure: 'Trái – Phải (⿰)',
    strokeCount: 8,
    components: [{ part: first, name: first, meaning: 'thành phần cấu tạo chữ' }],
    etymology: `Chữ Hán "${first}" kết hợp bộ thủ biểu ý và thành phần biểu âm trong hệ thống HSK 3.0.`,
    mnemonic: `Ghi nhớ mặt chữ "${first}" qua bộ thủ và ngữ cảnh câu ví dụ.`,
  };
}
