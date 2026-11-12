/**
 * Multi-layer Computational Linguistics Vocabulary Schema (HSK 3.0 Level 1–9 + TOCFL)
 * Inspired by Hanzii Dict & CC-CEDICT / CVDICT / Make Me a Hanzi standards.
 */

export type SixWritingsCategory =
  | 'hình thanh'
  | 'hội ý'
  | 'tượng hình'
  | 'chỉ sự'
  | 'hình thanh & hội ý'
  | 'chuyển chú'
  | 'giả tá';

export interface PolyphonicReading {
  pinyin: string;
  sinoViet: string;
  meaning: string;
  contextWords: string[];
}

export interface ClassifierEntry {
  hanzi: string;
  traditional?: string;
  pinyin: string;
  sinoViet: string;
  pattern: string;
  example: string;
  examplePinyin?: string;
  exampleVi?: string;
}

export interface LexiconExampleItem {
  zh: string;
  pinyin: string;
  vi: string;
  audioUrl?: string;
}

export interface LexiconMeaningLayer {
  partOfSpeech: string;
  vietnamese: string;
  chineseDefinition: string; // Giải nghĩa Trung - Trung (ví dụ: 收集词汇按某种顺序排列并加以解释供人检查参考的工具书)
  examples: LexiconExampleItem[];
}

export interface LexiconCompoundWord {
  word: string;
  traditional?: string;
  pinyin: string;
  sinoViet: string;
  meaning: string;
  hskLevel?: number;
}

export interface LexiconSynonymAntonym {
  word: string;
  pinyin: string;
  meaning: string;
  nuanceNote?: string;
}

export interface LexiconCollocation {
  pattern: string;
  example: string;
  meaning: string;
}

export interface LexiconGrammarNote {
  structure: string;
  explanation: string;
  examples: Array<{ zh: string; pinyin: string; vi: string }>;
}

export interface HanziComponentNode {
  char: string;
  sinoViet: string;
  role: 'semantic' | 'phonetic' | 'both';
  meaning: string;
}

export interface HistoricalFormEntry {
  era: string; // e.g., "Kim Văn (~1000 TCN)", "Chữ lụa thời Sở (~400 TCN)", "Tiểu Triện (~220 TCN)"
  glyphSvgOrRef: string;
  glyphLabel?: string;
  note: string;
}

export interface HanziCharacterEntry {
  char: string;
  traditionalChar: string;
  pinyin: string[];
  sinoVietnamese: string[];
  radical: {
    char: string;
    name: string;
    pinyin: string;
    meaning: string;
  };
  decomposition: string; // e.g., "⿰讠司"
  components: HanziComponentNode[];
  sixWritings: SixWritingsCategory;
  strokeCount: number;
  strokeOrderCode: string; // e.g., "45251251" (1: 横, 2: 竖, 3: 撇, 4: 点, 5: 折)
  classicalCitations?: string[];
  historicalForms?: HistoricalFormEntry[];
  defaultMnemonic?: string;
}

export interface LexiconEntry {
  id: string;
  simplified: string;
  traditional: string;
  pinyin: string;
  pinyinNormalized: {
    noTone: string; // e.g. "cidian"
    numbered: string; // e.g. "ci2dian3"
    initials: string; // e.g. "cd"
  };
  sinoVietnamese: string;
  isPolyphonic: boolean;
  polyphonicReadings: PolyphonicReading[];

  hskLevel: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  tocflLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  frequencyRank?: number;
  topicTags: string[];
  partOfSpeech: string[];
  classifiers: ClassifierEntry[];

  meanings: LexiconMeaningLayer[];
  compounds: LexiconCompoundWord[];
  synonyms: LexiconSynonymAntonym[];
  antonyms: LexiconSynonymAntonym[];
  collocations: LexiconCollocation[];
  grammarNotes?: LexiconGrammarNote[];

  characters: HanziCharacterEntry[];
}
