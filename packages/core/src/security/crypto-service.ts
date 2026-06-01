// WO-017: AES-GCM-256 encryption for storage adapters
import type { StorageAdapter } from '../types/interfaces.js';
import type { TypedEventEmitter } from '../event-emitter/index.js';

export interface CryptoConfig {
  readonly key: CryptoKey | string;
  readonly failClosed?: boolean;
  readonly emitter?: TypedEventEmitter;
}

interface EncryptedEnvelope {
  readonly iv: string;
  readonly ciphertext: string;
  readonly algorithm: 'AES-GCM-256';
}

async function importKey(raw: CryptoKey | string): Promise<CryptoKey> {
  if (typeof raw !== 'string') return raw;
  const encoded = new TextEncoder().encode(raw.padEnd(32, '0').slice(0, 32));
  return globalThis.crypto.subtle.importKey('raw', encoded, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export class CryptoService {
  readonly #keyPromise: Promise<CryptoKey>;
  readonly #failClosed: boolean;
  readonly #emitter: TypedEventEmitter | null;
  readonly #available: boolean;

  constructor(config: CryptoConfig) {
    this.#available = typeof globalThis.crypto?.subtle?.encrypt === 'function';
    this.#failClosed = config.failClosed ?? false;
    this.#emitter = config.emitter ?? null;
    this.#keyPromise = this.#available
      ? importKey(config.key)
      : Promise.reject(new Error('Web Crypto unavailable'));
  }

  async encrypt(data: unknown): Promise<EncryptedEnvelope | null> {
    if (!this.#available) {
      if (this.#failClosed) throw new Error('Encryption required but Web Crypto is unavailable');
      return null;
    }
    const key = await this.#keyPromise;
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(data));
    const ciphertext = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return {
      iv: btoa(String.fromCharCode(...iv)),
      ciphertext: btoa(String.fromCharCode(...new Uint8Array(ciphertext))),
      algorithm: 'AES-GCM-256',
    };
  }

  async decrypt(envelope: EncryptedEnvelope): Promise<unknown> {
    if (!this.#available) {
      if (this.#failClosed) throw new Error('Decryption required but Web Crypto is unavailable');
      return null;
    }
    const key = await this.#keyPromise;
    const iv = Uint8Array.from(atob(envelope.iv), (c) => c.charCodeAt(0));
    const ciphertext = Uint8Array.from(atob(envelope.ciphertext), (c) => c.charCodeAt(0));
    const plaintext = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
  }
}

export class EncryptedStorageAdapter implements StorageAdapter {
  readonly #inner: StorageAdapter;
  readonly #crypto: CryptoService;
  readonly #emitter: TypedEventEmitter | null;

  constructor(inner: StorageAdapter, config: CryptoConfig) {
    this.#inner = inner;
    this.#crypto = new CryptoService(config);
    this.#emitter = config.emitter ?? null;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = await this.#inner.get<EncryptedEnvelope>(key);
    if (raw === undefined) return undefined;
    try {
      return (await this.#crypto.decrypt(raw)) as T;
    } catch {
      this.#emitter?.emit('security:decrypt-failure', { key, reason: 'Decryption failed — item quarantined' });
      await this.#inner.remove(key);
      return undefined;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const envelope = await this.#crypto.encrypt(value);
    if (envelope === null) {
      await this.#inner.set(key, value);
    } else {
      await this.#inner.set(key, envelope);
    }
  }

  async remove(key: string): Promise<void> {
    await this.#inner.remove(key);
  }

  async clear(): Promise<void> {
    await this.#inner.clear();
  }

  async keys(): Promise<string[]> {
    return this.#inner.keys();
  }
}
