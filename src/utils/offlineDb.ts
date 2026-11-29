import type {
  ExtractedQuestion,
  PaperCatalogItem,
  ProgressMap,
  QuestionAnswer,
  QuizAttemptRecord,
} from '../types/chemistry';

const DB_NAME = 'chembank12_offline_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

async function kvGet<T>(key: string, fallback: T): Promise<T> {
  try {
    const db = await openDb();
    return await new Promise<T>((resolve) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve(req.result !== undefined ? (req.result as T) : fallback);
      };
      req.onerror = () => resolve(fallback);
    });
  } catch {
    return fallback;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export const offlineDb = {
  getPapers: () => kvGet<PaperCatalogItem[]>('papers', []),
  savePapers: (papers: PaperCatalogItem[]) => kvSet('papers', papers),

  getQuestions: () => kvGet<ExtractedQuestion[]>('questions', []),
  saveQuestions: (questions: ExtractedQuestion[]) => kvSet('questions', questions),

  getAnswers: () => kvGet<Record<string, QuestionAnswer>>('answers', {}),
  saveAnswers: (answers: Record<string, QuestionAnswer>) => kvSet('answers', answers),

  getTypedAnswers: () => kvGet<Record<string, string>>('typedAnswers', {}),
  saveTypedAnswers: (drafts: Record<string, string>) => kvSet('typedAnswers', drafts),

  getProgress: () => kvGet<ProgressMap>('progress', {}),
  saveProgress: (progress: ProgressMap) => kvSet('progress', progress),

  getQuizAttempts: () => kvGet<QuizAttemptRecord[]>('quizAttempts', []),
  saveQuizAttempts: (attempts: QuizAttemptRecord[]) => kvSet('quizAttempts', attempts),
};
