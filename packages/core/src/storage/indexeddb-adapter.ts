// WO-009: IndexedDBStorageAdapter
import type { StorageAdapter } from '../types/interfaces.js';
import { StorageUnavailableError } from './local-storage-adapter.js';

export class IndexedDBStorageAdapter implements StorageAdapter {
  readonly #dbName: string;
  readonly #storeName: string;
  #db: IDBDatabase | null = null;

  constructor(dbName = 'offlineQueue', storeName = 'requests') {
    this.#dbName = dbName;
    this.#storeName = storeName;
  }

  #open(): Promise<IDBDatabase> {
    if (this.#db !== null) return Promise.resolve(this.#db);
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new StorageUnavailableError('IndexedDB is not available in this environment'));
        return;
      }
      const req = indexedDB.open(this.#dbName, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(this.#storeName);
      };
      req.onsuccess = () => {
        this.#db = req.result;
        resolve(req.result);
      };
      req.onerror = () => reject(new StorageUnavailableError(`IndexedDB open failed: ${String(req.error)}`));
    });
  }

  async get<T>(key: string): Promise<T | undefined> {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.#storeName, 'readonly');
      const req = tx.objectStore(this.#storeName).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  async set<T>(key: string, value: T): Promise<void> {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.#storeName, 'readwrite');
      const req = tx.objectStore(this.#storeName).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async remove(key: string): Promise<void> {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.#storeName, 'readwrite');
      const req = tx.objectStore(this.#storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async clear(): Promise<void> {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.#storeName, 'readwrite');
      const req = tx.objectStore(this.#storeName).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async keys(): Promise<string[]> {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.#storeName, 'readonly');
      const req = tx.objectStore(this.#storeName).getAllKeys();
      req.onsuccess = () => resolve(req.result as string[]);
      req.onerror = () => reject(req.error);
    });
  }

  close(): void {
    this.#db?.close();
    this.#db = null;
  }
}
