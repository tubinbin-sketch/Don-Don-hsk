import dictionaryUrl from '../data/dictionary/hskDictionary.json?url';
import { COMMON_PHRASE_ROWS } from '../data/dictionary/commonPhrases';
import { buildDictionaryIndex, type DictionaryPayload } from './dictionarySearch';

/** Vite serves a single hashed asset for both the worker and the main-thread fallback.
 * In Node the JSON module itself is already the payload. */
async function readPayload(resource: string | DictionaryPayload): Promise<DictionaryPayload> {
  if (typeof resource !== 'string') return resource;
  const response = await fetch(resource);
  if (!response.ok) throw new Error('Chưa tải được từ điển.');
  return response.json();
}

export async function loadDictionary() {
  const { entries } = await readPayload(dictionaryUrl);
  return buildDictionaryIndex([...entries, ...COMMON_PHRASE_ROWS]);
}
