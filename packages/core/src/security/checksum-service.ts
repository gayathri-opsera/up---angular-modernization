// WO-013: SHA-256 checksum service for tamper detection
import type { QueueItem } from '../types/interfaces.js';

export class ChecksumService {
  readonly #available: boolean;

  constructor() {
    this.#available = typeof globalThis.crypto?.subtle?.digest === 'function';
  }

  get isAvailable(): boolean {
    return this.#available;
  }

  async compute(item: Omit<QueueItem, 'checksum'>): Promise<string> {
    if (!this.#available) return '';
    const data = JSON.stringify({
      url: item.url,
      method: item.method,
      headers: item.headers,
      body: item.body ?? null,
    });
    const buffer = new TextEncoder().encode(data);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async verify(item: QueueItem): Promise<boolean> {
    if (!this.#available) return true;
    if (!item.checksum) return false;
    const recomputed = await this.compute(item);
    return recomputed === item.checksum;
  }
}
