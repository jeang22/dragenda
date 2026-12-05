type IDBValue = unknown;

type StoreName = 'bootstrap' | 'meta' | 'kv' | 'reviewQueue';

type BootstrapRecord = {
  cacheKey: string;
  configVersion: string;
  mediaVersion: string;
  queueVersion?: string;
  bootstrapVersion?: string;
  payload: any;
  savedAt: string;
};

type MetaRecord = {
  cacheKey: string;
  configVersion: string;
  mediaVersion: string;
  queueVersion?: string;
  bootstrapVersion?: string;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
};

type KvRecord = {
  key: string;
  value: any;
  savedAt: string;
};

type QueuedReviewRecord = {
  id: string;
  companyId: string;
  payload: any;
  createdAt: string;
  tries: number;
  lastError?: string;
  lastTriedAt?: string;
};

const DB_NAME = 'viauniversal-totem-cache';
const DB_VERSION = 3;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains('bootstrap')) {
        db.createObjectStore('bootstrap', { keyPath: 'cacheKey' });
      }

      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'cacheKey' });
      }

      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }

      if (!db.objectStoreNames.contains('reviewQueue')) {
        db.createObjectStore('reviewQueue', { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(db: IDBDatabase, store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const objectStore = transaction.objectStore(store);
    const req = fn(objectStore);

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetBootstrap(cacheKey: string): Promise<BootstrapRecord | null> {
  const db = await openDb();
  const rec = await tx<BootstrapRecord | undefined>(db, 'bootstrap', 'readonly', (s) => s.get(cacheKey));
  return rec ?? null;
}

export async function idbPutBootstrap(record: BootstrapRecord): Promise<void> {
  const db = await openDb();
  await tx<IDBValue>(db, 'bootstrap', 'readwrite', (s) => s.put(record));
}

export async function idbGetMeta(cacheKey: string): Promise<MetaRecord | null> {
  const db = await openDb();
  const rec = await tx<MetaRecord | undefined>(db, 'meta', 'readonly', (s) => s.get(cacheKey));
  return rec ?? null;
}

export async function idbPutMeta(record: MetaRecord): Promise<void> {
  const db = await openDb();
  await tx<IDBValue>(db, 'meta', 'readwrite', (s) => s.put(record));
}

export async function idbGetKv<T = any>(key: string): Promise<KvRecord | null> {
  const db = await openDb();
  const rec = await tx<KvRecord | undefined>(db, 'kv', 'readonly', (s) => s.get(key));
  return rec ?? null;
}

export async function idbPutKv(record: KvRecord): Promise<void> {
  const db = await openDb();
  await tx<IDBValue>(db, 'kv', 'readwrite', (s) => s.put(record));
}

export async function idbListQueuedReviews(): Promise<QueuedReviewRecord[]> {
  const db = await openDb();
  const list = await tx<QueuedReviewRecord[]>(db, 'reviewQueue', 'readonly', (s) => s.getAll());
  return Array.isArray(list) ? list : [];
}

export async function idbPutQueuedReview(record: QueuedReviewRecord): Promise<void> {
  const db = await openDb();
  await tx<IDBValue>(db, 'reviewQueue', 'readwrite', (s) => s.put(record));
}

export async function idbDeleteQueuedReview(id: string): Promise<void> {
  const db = await openDb();
  await tx<IDBValue>(db, 'reviewQueue', 'readwrite', (s) => s.delete(id));
}

export type { BootstrapRecord, MetaRecord, KvRecord, QueuedReviewRecord };
