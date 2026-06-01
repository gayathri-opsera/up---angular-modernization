// WO-007: InMemoryStorageAdapter
import type { StorageAdapter } from '../types/interfaces.js';

export class InMemoryStorageAdapter implements StorageAdapter {
  readonly #store = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | undefined> {
    return this.#store.get(key) as T | undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.#store.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.#store.delete(key);
  }

  async clear(): Promise<void> {
    this.#store.clear();
  }

  async keys(): Promise<string[]> {
    return Array.from(this.#store.keys());
  }
}
