// WO-008: LocalStorageAdapter
import type { StorageAdapter } from '../types/interfaces.js';

export class StorageFullError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageFullError';
  }
}

export class StorageUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly #namespace: string;

  constructor(namespace = 'offlineQueue.') {
    this.#namespace = namespace;
  }

  #key(key: string): string {
    return `${this.#namespace}${key}`;
  }

  #storage(): Storage {
    const s = globalThis.localStorage;
    if (s == null) throw new StorageUnavailableError('localStorage is not available in this environment');
    return s;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const storage = this.#storage();
    const raw = storage.getItem(this.#key(key));
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      storage.removeItem(this.#key(key));
      return undefined;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const storage = this.#storage();
    try {
      storage.setItem(this.#key(key), JSON.stringify(value));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        throw new StorageFullError(`localStorage quota exceeded for key: ${key}`);
      }
      throw new StorageUnavailableError(`localStorage write failed: ${String(err)}`);
    }
  }

  async remove(key: string): Promise<void> {
    this.#storage().removeItem(this.#key(key));
  }

  async clear(): Promise<void> {
    const storage = this.#storage();
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(this.#namespace)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) storage.removeItem(k);
  }

  async keys(): Promise<string[]> {
    const storage = this.#storage();
    const result: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(this.#namespace)) {
        result.push(k.slice(this.#namespace.length));
      }
    }
    return result;
  }
}
