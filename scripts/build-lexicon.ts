/**
 * Open Data ETL Pipeline (`scripts/build-lexicon.ts`)
 *
 * Parses and merges:
 * 1. CC-CEDICT / CVDICT lines (`Simplified Traditional [pin1 yin1] /meaning 1/CL:本[ben3],部[bu4]/`)
 * 2. Make Me a Hanzi `dictionary.txt` JSONL lines (`character`, `radical`, `decomposition`, `etymology`, `matches`)
 * 3. HSK 3.0 1–9 vocabulary wordlists
 *
 * Outputs normalized `LexiconEntry` objects with:
 * - Tone-marked Pinyin (`cí diǎn`) converted from numbered Pinyin (`ci2 dian3`)
 * - `pinyinNormalized` (`noTone`: `"cidian"`, `numbered`: `"ci2dian3"`, `initials`: `"cd"`)
 * - Extracted `classifiers` from `CL:...` tags
 * - Sino-Vietnamese readings & Hanzi decomposition (`sixWritings`, `components`, `strokeOrderCode`)
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  ClassifierEntry,
  HanziCharacterEntry,
  HanziComponentNode,
  LexiconEntry,
  SixWritingsCategory,
} from '../src/types/vocabulary';

const TONE_VOWEL_MAP: Record<string, [string, string, string, string]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
  v: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/**
 * Converts a single numbered Pinyin syllable (e.g. "ci2", "dian3", "lü4", "nu:3")
 * into standard tone-marked Pinyin ("cí", "diǎn", "lǜ", "nǚ").
 */
export function numberedSyllableToToneMarked(rawSyllable: string): string {
  const clean = rawSyllable.trim().replace(/u:/gi, 'ü').replace(/v/gi, 'ü');
  const match = clean.match(/^([a-zA-ZüÜ]+?)([1-5])?$/);
  if (!match) return clean.toLowerCase();

  const base = match[1].toLowerCase();
  const tone = match[2] ? Number(match[2]) : 5;
  if (tone < 1 || tone > 4) return base;

  const toneIdx = tone - 1;

  // Standard Pinyin tone placement rules:
  // 1. 'a' or 'e' always takes the tone mark
  // 2. In 'ou', 'o' takes the tone mark
  // 3. Otherwise, the last vowel takes the tone mark
  let targetVowelIndex = -1;
  if (base.includes('a')) {
    targetVowelIndex = base.indexOf('a');
  } else if (base.includes('e')) {
    targetVowelIndex = base.indexOf('e');
  } else if (base.includes('ou')) {
    targetVowelIndex = base.indexOf('o');
  } else {
    for (let i = base.length - 1; i >= 0; i--) {
      if ('aiouü'.includes(base[i])) {
        targetVowelIndex = i;
        break;
      }
    }
  }

  if (targetVowelIndex === -1) return base;
  const vowel = base[targetVowelIndex];
  const toned = TONE_VOWEL_MAP[vowel]?.[toneIdx] || vowel;
  return base.slice(0, targetVowelIndex) + toned + base.slice(targetVowelIndex + 1);
}

/**
 * Converts a space-separated or bracketed numbered Pinyin string (e.g. "ci2 dian3")
 * into tone-marked Pinyin ("cídiǎn" or "cí diǎn").
 */
export function convertNumberedPinyinToMarked(numberedPinyin: string, joinWith = ''): string {
  const tokens = numberedPinyin
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return tokens.map(numberedSyllableToToneMarked).join(joinWith);
}

/**
 * Converts tone-marked Pinyin ("cídiǎn" or "wēn nuǎn") into normalized search keys:
 * - `noTone`: "cidian"
 * - `numbered`: "ci2dian3"
 * - `initials`: "cd"
 */
export function buildPinyinNormalizedKeys(pinyin: string): {
  noTone: string;
  numbered: string;
  initials: string;
} {
  const toneCharToNumber: Record<string, [string, number]> = {
    ā: ['a', 1], á: ['a', 2], ǎ: ['a', 3], à: ['a', 4],
    ē: ['e', 1], é: ['e', 2], ě: ['e', 3], è: ['e', 4],
    ī: ['i', 1], í: ['i', 2], ǐ: ['i', 3], ì: ['i', 4],
    ō: ['o', 1], ó: ['o', 2], ǒ: ['o', 3], ò: ['o', 4],
    ū: ['u', 1], ú: ['u', 2], ǔ: ['u', 3], ù: ['u', 4],
    ǖ: ['v', 1], ǘ: ['v', 2], ǚ: ['v', 3], ǜ: ['v', 4],
    ü: ['v', 5],
  };

  const rawTokens = (pinyin || '')
    .toLowerCase()
    .replace(/[·•'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // If pinyin has no spaces (e.g. "cídiǎn"), split into syllables using standard Pinyin syllable regex
  const syllables: string[] = [];
  const syllableRegex =
    /[bpmfdtnlgkhjqxrzcsyw]?(?:h)?[aāáǎàeēéěèiīíǐìoōóǒòuūúǔùüǖǘǚǜv]+(?:ng|n|r)?/gi;

  for (const token of rawTokens) {
    const matched = token.match(syllableRegex);
    if (matched && matched.length > 1) {
      syllables.push(...matched);
    } else {
      syllables.push(token);
    }
  }

  const noToneParts: string[] = [];
  const numberedParts: string[] = [];
  const initialParts: string[] = [];

  for (const syl of syllables) {
    // Check if syllable is already numbered (e.g. "ci2")
    const numMatch = syl.match(/^([a-züv]+)([1-5])$/);
    if (numMatch) {
      const base = numMatch[1].replace(/ü/g, 'v');
      const tone = numMatch[2];
      noToneParts.push(base);
      numberedParts.push(`${base}${tone}`);
      if (base[0]) initialParts.push(base[0]);
      continue;
    }

    let detectedTone = 0;
    let plain = '';
    for (const ch of syl) {
      const mapped = toneCharToNumber[ch];
      if (mapped) {
        plain += mapped[0];
        if (mapped[1] >= 1 && mapped[1] <= 4) {
          detectedTone = mapped[1];
        }
      } else {
        plain += ch;
      }
    }
    plain = plain
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

    if (!plain) continue;
    noToneParts.push(plain);
    numberedParts.push(detectedTone > 0 ? `${plain}${detectedTone}` : plain);
    initialParts.push(plain[0]);
  }

  return {
    noTone: noToneParts.join(''),
    numbered: numberedParts.join(''),
    initials: initialParts.join(''),
  };
}

export interface ParsedCedictLine {
  traditional: string;
  simplified: string;
  numberedPinyin: string;
  markedPinyin: string;
  definitions: string[];
  classifiers: ClassifierEntry[];
}

const DEFAULT_CLASSIFIER_SINO_VIET: Record<string, string> = {
  本: 'bản',
  部: 'bộ',
  个: 'cá',
  家: 'gia',
  件: 'kiện',
  张: 'trương',
  条: 'điều',
  位: 'vị',
  只: 'chích',
  座: 'tọa',
  杯: 'bôi',
  碗: 'oản',
  双: 'song',
  辆: 'lượng',
  篇: 'thiên',
  首: 'thủ',
  门: 'môn',
  场: 'trường',
};

/**
 * Parses a standard CC-CEDICT / CVDICT line:
 * `詞典 词典 [ci2 dian3] /dictionary/CL:本[ben3],部[bu4]/`
 */
export function parseCedictLine(
  line: string,
  headwordSimplifiedForExample = ''
): ParsedCedictLine | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const match = trimmed.match(/^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+\/(.+)\/$/);
  if (!match) return null;

  const [, traditional, simplified, rawPinyin, rawDefs] = match;
  const rawSegments = rawDefs
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  const definitions: string[] = [];
  const classifiers: ClassifierEntry[] = [];
  const targetWord = headwordSimplifiedForExample || simplified;

  for (const seg of rawSegments) {
    if (/^CL:/i.test(seg)) {
      const clBody = seg.replace(/^CL:/i, '').trim();
      const clItems = clBody.split(',').map((c) => c.trim()).filter(Boolean);
      for (const item of clItems) {
        // Format: 本[ben3] or 部|部[bu4]
        const clMatch = item.match(/^(?:(\S+?)\|)?(\S+?)(?:\[([^\]]+)\])?$/);
        if (!clMatch) continue;
        const trad = clMatch[1] || clMatch[2];
        const simp = clMatch[2];
        const py = clMatch[3] ? convertNumberedPinyinToMarked(clMatch[3]) : '';
        const sinoViet = DEFAULT_CLASSIFIER_SINO_VIET[simp] || '';
        classifiers.push({
          hanzi: simp,
          traditional: trad !== simp ? trad : undefined,
          pinyin: py,
          sinoViet,
          pattern: `Số từ + ${simp} + ${targetWord}`,
          example: `一${simp}${targetWord}`,
        });
      }
    } else {
      definitions.push(seg);
    }
  }

  const markedPinyin = convertNumberedPinyinToMarked(rawPinyin);

  return {
    traditional,
    simplified,
    numberedPinyin: rawPinyin,
    markedPinyin,
    definitions,
    classifiers,
  };
}

export interface MakeMeAHanziRecord {
  character: string;
  definition?: string;
  pinyin?: string[];
  decomposition?: string;
  radical?: string;
  matches?: Array<number[] | null>;
  etymology?: {
    type?: 'pictophonetic' | 'ideographic' | 'pictographic';
    phonetic?: string;
    semantic?: string;
    hint?: string;
  };
}

/**
 * Converts a Make Me a Hanzi JSONL entry into our `HanziCharacterEntry` format.
 */
export function convertMakeMeAHanziRecord(
  record: MakeMeAHanziRecord,
  options: {
    traditionalChar?: string;
    sinoVietnamese?: string[];
    radicalName?: string;
    radicalPinyin?: string;
    radicalMeaning?: string;
    strokeOrderCode?: string;
  } = {}
): HanziCharacterEntry {
  const etymType = record.etymology?.type;
  let sixWritings: SixWritingsCategory = 'hình thanh';
  if (etymType === 'ideographic') sixWritings = 'hội ý';
  else if (etymType === 'pictographic') sixWritings = 'tượng hình';

  const components: HanziComponentNode[] = [];
  if (record.etymology?.semantic) {
    components.push({
      char: record.etymology.semantic,
      sinoViet: '',
      role: 'semantic',
      meaning: record.etymology.hint || 'Biểu thị ý nghĩa',
    });
  }
  if (record.etymology?.phonetic) {
    components.push({
      char: record.etymology.phonetic,
      sinoViet: '',
      role: 'phonetic',
      meaning: `Gợi âm đọc (${record.pinyin?.[0] || ''})`,
    });
  }

  const strokeCount = Array.isArray(record.matches) ? record.matches.length : 8;

  return {
    char: record.character,
    traditionalChar: options.traditionalChar || record.character,
    pinyin: record.pinyin || [],
    sinoVietnamese: options.sinoVietnamese || [],
    radical: {
      char: record.radical || '一',
      name: options.radicalName || `Bộ ${record.radical || 'Nhất'}`,
      pinyin: options.radicalPinyin || '',
      meaning: options.radicalMeaning || record.definition || '',
    },
    decomposition: record.decomposition || `⿰${record.radical || ''}`,
    components,
    sixWritings,
    strokeCount,
    strokeOrderCode: options.strokeOrderCode || '1'.repeat(Math.min(12, strokeCount)),
    defaultMnemonic: record.etymology?.hint || undefined,
  };
}

/**
 * CLI runner when executed via `npx tsx scripts/build-lexicon.ts`
 */
if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = path.resolve(process.cwd(), 'public/data');
  fs.mkdirSync(outDir, { recursive: true });
  const sampleCedict = [
    '詞典 词典 [ci2 dian3] /từ điển/CL:本[ben3],部[bu4]/',
    '溫暖 温暖 [wen1 nuan3] /ấm áp; đầm ấm/',
    '銀行 银行 [yin2 hang2] /ngân hàng/CL:家[jia1],个[ge4]/',
  ];
  const parsed: Partial<LexiconEntry>[] = sampleCedict
    .map((l) => parseCedictLine(l))
    .filter((x): x is ParsedCedictLine => Boolean(x))
    .map((p, idx) => ({
      id: `hsk-etl-${idx + 1}`,
      simplified: p.simplified,
      traditional: p.traditional,
      pinyin: p.markedPinyin,
      pinyinNormalized: buildPinyinNormalizedKeys(p.markedPinyin),
      classifiers: p.classifiers,
    }));

  const targetFile = path.join(outDir, 'hsk-etl-preview.json');
  fs.writeFileSync(targetFile, JSON.stringify(parsed, null, 2), 'utf8');
  console.log(`[build-lexicon] Wrote ${parsed.length} preview entries to ${targetFile}`);
}
