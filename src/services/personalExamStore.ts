/**
 * Lưu Đề cá nhân trong IndexedDB của trình duyệt: file đề (PDF/ảnh), file MP3 và thông tin đề.
 * Dữ liệu chỉ nằm trên máy đang dùng, không gửi lên máy chủ.
 */
import type { PersonalExam } from '../utils/personalExam';

const DB_NAME = 'hanmengyang_personal_exams_v1';
const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_EXAMS = 'exams';

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt này không hỗ trợ lưu file (IndexedDB).'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_EXAMS)) db.createObjectStore(STORE_EXAMS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Không lưu được dữ liệu.'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function newId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${rand}`;
}

/** Lưu các file và các đề trong một giao dịch: lỗi giữa chừng thì không lưu gì. */
export async function savePersonalExams(files: StoredFile[], exams: PersonalExam[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_FILES, STORE_EXAMS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const examStore = tx.objectStore(STORE_EXAMS);
  for (const f of files) fileStore.put(f);
  for (const e of exams) examStore.put(e);
  await done(tx);
}

export async function updatePersonalExam(exam: PersonalExam): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_EXAMS, 'readwrite');
  tx.objectStore(STORE_EXAMS).put(exam);
  await done(tx);
}

export async function listPersonalExams(): Promise<PersonalExam[]> {
  const db = await openDb();
  const all = await request(db.transaction(STORE_EXAMS).objectStore(STORE_EXAMS).getAll() as IDBRequest<PersonalExam[]>);
  return all.sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name, 'vi', { numeric: true }));
}

export async function getPersonalExam(id: string): Promise<PersonalExam | undefined> {
  const db = await openDb();
  return request(db.transaction(STORE_EXAMS).objectStore(STORE_EXAMS).get(id) as IDBRequest<PersonalExam | undefined>);
}

export async function getStoredFile(id: string): Promise<StoredFile | undefined> {
  const db = await openDb();
  return request(db.transaction(STORE_FILES).objectStore(STORE_FILES).get(id) as IDBRequest<StoredFile | undefined>);
}

/** Xóa một đề. File đề và MP3 chỉ bị xóa khi không còn đề nào dùng đến. */
export async function deletePersonalExam(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_FILES, STORE_EXAMS], 'readwrite');
  const examStore = tx.objectStore(STORE_EXAMS);
  const fileStore = tx.objectStore(STORE_FILES);
  const all = (await request(examStore.getAll() as IDBRequest<PersonalExam[]>)) || [];
  const target = all.find((e) => e.id === id);
  if (target) {
    examStore.delete(id);
    const rest = all.filter((e) => e.id !== id);
    const stillUsed = new Set(rest.flatMap((e) => [e.fileId, e.audioFileId].filter(Boolean) as string[]));
    for (const fileId of [target.fileId, target.audioFileId]) {
      if (fileId && !stillUsed.has(fileId)) fileStore.delete(fileId);
    }
  }
  await done(tx);
}
