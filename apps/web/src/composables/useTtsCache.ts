const DB_NAME = 'xiaoniao_tts_cache';
const STORE_NAME = 'audio_files';
const CACHE_PREFIX = 'v1';

type CachedAudioRecord = {
  id: string;
  blob: Blob;
  updatedAt: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;
const objectUrlCache = new Map<string, string>();

function buildCacheKey(text: string) {
  return `${CACHE_PREFIX}:${text.trim()}`;
}

function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('failed to open indexedDB'));
  });

  return dbPromise;
}

async function getRecord(id: string) {
  const db = await openDb();
  return new Promise<CachedAudioRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = () => resolve((request.result as CachedAudioRecord | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('failed to read audio cache'));
  });
}

async function setRecord(record: CachedAudioRecord) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(record);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('failed to write audio cache'));
  });
}

async function fetchAudioBlob(apiBase: string, text: string) {
  const url = `${apiBase}/tts?text=${encodeURIComponent(text)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`tts request failed: ${response.status}`);
  }
  return await response.blob();
}

function getObjectUrl(id: string, blob: Blob) {
  const cachedUrl = objectUrlCache.get(id);
  if (cachedUrl) return cachedUrl;
  const nextUrl = URL.createObjectURL(blob);
  objectUrlCache.set(id, nextUrl);
  return nextUrl;
}

export async function getTtsAudioUrl(apiBase: string, text: string) {
  const id = buildCacheKey(text);
  const cachedRecord = await getRecord(id);
  if (cachedRecord?.blob) {
    return getObjectUrl(id, cachedRecord.blob);
  }

  const blob = await fetchAudioBlob(apiBase, text);
  await setRecord({
    id,
    blob,
    updatedAt: Date.now(),
  });
  return getObjectUrl(id, blob);
}

export function disposeTtsAudioUrls() {
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}
