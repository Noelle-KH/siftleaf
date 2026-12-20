export interface CachedBookMeta {
  key: string;
  bookId: string;
  fileSizeBytes: number;
  lastAccessedAt: number;
}

export interface CachedBookEntry extends CachedBookMeta {
  buffer: ArrayBuffer;
}

export interface BookCacheBackend {
  get(key: string): Promise<CachedBookEntry | null>;
  put(entry: CachedBookEntry): Promise<void>;
  delete(key: string): Promise<void>;
  listMeta(): Promise<CachedBookMeta[]>;
  clear(): Promise<void>;
}

export interface LocalBookStorePort {
  get(bookId: string, fileSizeBytes: number): Promise<ArrayBuffer | null>;
  put(bookId: string, fileSizeBytes: number, buffer: ArrayBuffer): Promise<void>;
  deleteByBookId(bookId: string): Promise<void>;
  clear(): Promise<void>;
}

const DEFAULT_MAX_BYTES = 300 * 1024 * 1024;
const DB_NAME = "siftleaf-book-cache";
const STORE_NAME = "books";

function makeCacheKey(bookId: string, fileSizeBytes: number): string {
  return `${bookId}:${fileSizeBytes}`;
}

export class InMemoryBookCacheBackend implements BookCacheBackend {
  private readonly store = new Map<string, CachedBookEntry>();

  async get(key: string): Promise<CachedBookEntry | null> {
    const entry = this.store.get(key);
    return entry ? { ...entry, buffer: entry.buffer.slice(0) } : null;
  }

  async put(entry: CachedBookEntry): Promise<void> {
    this.store.set(entry.key, { ...entry, buffer: entry.buffer.slice(0) });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async listMeta(): Promise<CachedBookMeta[]> {
    return Array.from(this.store.values()).map(
      ({ key, bookId, fileSizeBytes, lastAccessedAt }) => ({
        key,
        bookId,
        fileSizeBytes,
        lastAccessedAt,
      }),
    );
  }

  async clear(): Promise<void> {
    this.store.clear();
  }
}

export class IndexedDbBookCacheBackend implements BookCacheBackend {
  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "key" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async get(key: string): Promise<CachedBookEntry | null> {
    const db = await this.openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as CachedBookEntry | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async put(entry: CachedBookEntry): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async delete(key: string): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async listMeta(): Promise<CachedBookMeta[]> {
    const db = await this.openDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const rows = (req.result as CachedBookEntry[] | undefined) ?? [];
          resolve(
            rows.map(({ key, bookId, fileSizeBytes, lastAccessedAt }) => ({
              key,
              bookId,
              fileSizeBytes,
              lastAccessedAt,
            })),
          );
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export function createLruBookCache(
  backend: BookCacheBackend,
  maxBytes = DEFAULT_MAX_BYTES,
  clock: () => number = () => Date.now(),
): LocalBookStorePort {
  return {
    async get(bookId: string, fileSizeBytes: number): Promise<ArrayBuffer | null> {
      const key = makeCacheKey(bookId, fileSizeBytes);
      const entry = await backend.get(key);
      if (!entry) return null;
      await backend.put({ ...entry, lastAccessedAt: clock() });
      return entry.buffer.slice(0);
    },

    async put(bookId: string, fileSizeBytes: number, buffer: ArrayBuffer): Promise<void> {
      const size = buffer.byteLength || fileSizeBytes;
      if (size <= 0 || size > maxBytes) return;

      const key = makeCacheKey(bookId, fileSizeBytes);
      const existing = await backend.listMeta();
      const others = existing
        .filter((m) => m.key !== key)
        .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

      let totalBytes = others.reduce((acc, m) => acc + m.fileSizeBytes, 0) + size;
      for (const victim of others) {
        if (totalBytes <= maxBytes) break;
        await backend.delete(victim.key);
        totalBytes -= victim.fileSizeBytes;
      }

      await backend.put({
        key,
        bookId,
        fileSizeBytes: size,
        lastAccessedAt: clock(),
        buffer: buffer.slice(0),
      });
    },

    async deleteByBookId(bookId: string): Promise<void> {
      const items = await backend.listMeta();
      for (const item of items) {
        if (item.bookId === bookId) {
          await backend.delete(item.key);
        }
      }
    },

    async clear(): Promise<void> {
      await backend.clear();
    },
  };
}

const defaultBackend: BookCacheBackend =
  typeof indexedDB !== "undefined"
    ? new IndexedDbBookCacheBackend()
    : new InMemoryBookCacheBackend();

export const bookCache: LocalBookStorePort = createLruBookCache(defaultBackend);
