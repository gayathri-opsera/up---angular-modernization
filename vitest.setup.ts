// Vitest global setup — polyfills for happy-dom environment
import { vi } from 'vitest';

function makeWebStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key: string) { return store.get(key) ?? null; },
    setItem(key: string, value: string) { store.set(key, value); },
    removeItem(key: string) { store.delete(key); },
    clear() { store.clear(); },
  } as Storage;
}

// Stub localStorage and sessionStorage with a real in-memory implementation
vi.stubGlobal('localStorage', makeWebStorage());
vi.stubGlobal('sessionStorage', makeWebStorage());
