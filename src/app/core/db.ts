/**
 * Tiny IndexedDB wrapper. Everything the app stores lives in the browser:
 *  - `wines`:  one record per rated wine (keyPath `id`)
 *  - `photos`: your bottle photos as JPEG blobs, keyed by photo id
 * IndexedDB is used instead of localStorage because photos don't fit in localStorage's ~5 MB.
 */
const DB_NAME = 'wine-rating';
const DB_VERSION = 1;

export type StoreName = 'wines' | 'photos';

let opening: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser can’t store data (IndexedDB is unavailable, e.g. in some private modes).'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('wines')) d.createObjectStore('wines', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error ?? new Error('Could not open the browser database'));
    };
  });
  return opening;
}

/** Runs one request in its own transaction and resolves when the transaction has committed. */
async function run<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error('Saving was cancelled (is the device out of storage?)'));
  });
}

export const idb = {
  getAll: <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>),
  getAllKeys: (store: StoreName) => run<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys()),
  get: <T>(store: StoreName, key: string) =>
    run<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>),
  put: (store: StoreName, value: unknown, key?: string) =>
    run(store, 'readwrite', (s) => s.put(value, key)).then(() => undefined),
  delete: (store: StoreName, key: string) => run(store, 'readwrite', (s) => s.delete(key)).then(() => undefined),
  clear: (store: StoreName) => run(store, 'readwrite', (s) => s.clear()).then(() => undefined),
};

/** Asks the browser not to evict our data when the device is low on space (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
