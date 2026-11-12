/**
 * Chỉ mục tra từ chạy trong Web Worker: kho 11.000 từ được nạp và dựng chỉ mục
 * ngoài luồng chính, nên ô tra từ không bị giật khi gõ. Nếu trình duyệt không
 * tạo được worker, dictionaryClient tự tra ngay trên luồng chính.
 */
import { COMMON_PHRASE_ROWS } from '../data/dictionary/commonPhrases';
import {
  buildDictionaryIndex,
  frequentWords,
  relatedWords,
  searchDictionary,
  type DictionaryIndex,
  type RawDictRow,
} from '../utils/dictionarySearch';

export type DictWorkerRequest =
  | { id: number; kind: 'search'; query: string; levels?: number[]; limit?: number }
  | { id: number; kind: 'entry'; hanzi: string }
  | { id: number; kind: 'related'; hanzi: string; limit?: number }
  | { id: number; kind: 'frequent'; level: number; limit?: number };

let index: DictionaryIndex | null = null;
let loading: Promise<DictionaryIndex> | null = null;

async function getIndex(): Promise<DictionaryIndex> {
  if (index) return index;
  if (!loading) {
    loading = import('../data/dictionary/hskDictionary.json').then((mod) => {
      const payload = (mod.default ?? mod) as unknown as { entries: RawDictRow[] };
      index = buildDictionaryIndex([...(payload.entries || []), ...COMMON_PHRASE_ROWS]);
      return index;
    });
  }
  return loading;
}

self.addEventListener('message', (event: MessageEvent<DictWorkerRequest>) => {
  const req = event.data;
  if (!req || typeof req.id !== 'number') return;
  getIndex()
    .then((idx) => {
      switch (req.kind) {
        case 'search':
          return searchDictionary(idx, req.query, { levels: req.levels, limit: req.limit });
        case 'entry':
          return idx.byHanzi.get(req.hanzi) || null;
        case 'related':
          return relatedWords(idx, req.hanzi, req.limit);
        case 'frequent':
          return frequentWords(idx, req.level, req.limit);
        default:
          return null;
      }
    })
    .then((result) => {
      (self as unknown as Worker).postMessage({ id: req.id, result, total: index?.entries.length ?? 0 });
    })
    .catch((error: unknown) => {
      (self as unknown as Worker).postMessage({
        id: req.id,
        error: error instanceof Error ? error.message : 'Không tra được từ điển.',
      });
    });
});
