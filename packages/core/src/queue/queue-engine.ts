// WO-014: QueueEngine — add, clear, inspect, eviction, TTL
import type { QueueItem, QueueConfig, CapturePolicy, StorageAdapter } from '../types/interfaces.js';
import { CURRENT_SCHEMA_VERSION } from '../types/interfaces.js';
import type { TypedEventEmitter } from '../event-emitter/index.js';
import type { Sanitizer } from '../security/sanitizer.js';
import type { ChecksumService } from '../security/checksum-service.js';

const STORAGE_KEY = 'queue:items';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function generateIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface QueueEngineOptions {
  readonly config: QueueConfig;
  readonly storage: StorageAdapter;
  readonly emitter: TypedEventEmitter;
  readonly sanitizer: Sanitizer;
  readonly checksum: ChecksumService;
  readonly capturePolicy?: CapturePolicy;
}

export class QueueEngine {
  readonly #config: Required<Pick<QueueConfig, 'maxRetries' | 'ttl' | 'maxQueueSize' | 'maxPayloadSize' | 'storageKey' | 'idempotencyHeader'>>;
  readonly #storage: StorageAdapter;
  readonly #emitter: TypedEventEmitter;
  readonly #sanitizer: Sanitizer;
  readonly #checksum: ChecksumService;
  readonly #policy: CapturePolicy;

  constructor(opts: QueueEngineOptions) {
    this.#config = {
      maxRetries: opts.config.maxRetries ?? 5,
      ttl: opts.config.ttl ?? 7 * 24 * 60 * 60 * 1000,
      maxQueueSize: opts.config.maxQueueSize ?? 500,
      maxPayloadSize: opts.config.maxPayloadSize ?? 4 * 1024 * 1024,
      storageKey: opts.config.storageKey ?? STORAGE_KEY,
      idempotencyHeader: opts.config.idempotencyHeader ?? 'X-Idempotency-Key',
    };
    this.#storage = opts.storage;
    this.#emitter = opts.emitter;
    this.#sanitizer = opts.sanitizer;
    this.#checksum = opts.checksum;
    this.#policy = opts.capturePolicy ?? {};
  }

  shouldCapture(statusCode: number, hasFlag: boolean): boolean {
    if (hasFlag && (this.#policy.offlineFallbackFlag !== undefined)) return true;
    if (this.#policy.includeAllFailing === true && statusCode >= 400) {
      return !(this.#policy.failCodeExceptions?.includes(statusCode) ?? false);
    }
    const codes = this.#policy.failCodes ?? [0, 408, 429, 500, 502, 503, 504];
    if (!codes.includes(statusCode)) return false;
    return !(this.#policy.failCodeExceptions?.includes(statusCode) ?? false);
  }

  async add(request: { url: string; method: string; headers: Record<string, string>; body?: unknown }): Promise<QueueItem> {
    const sanitizedHeaders = this.#sanitizer.sanitize(request.headers, 'pending');
    const now = Date.now();
    const itemWithoutChecksum: Omit<QueueItem, 'checksum'> = {
      id: generateId(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      url: request.url,
      method: request.method.toUpperCase(),
      headers: sanitizedHeaders,
      body: request.body,
      createdAt: now,
      expiresAt: now + this.#config.ttl,
      retryCount: 0,
      maxRetries: this.#config.maxRetries,
      idempotencyKey: generateIdempotencyKey(),
    };

    const checksum = await this.#checksum.compute(itemWithoutChecksum);
    const item: QueueItem = { ...itemWithoutChecksum, checksum };

    const items = await this.#loadItems();
    items.push(item);

    const evicted = await this.#enforce(items);
    for (const evictedItem of evicted) {
      this.#emitter.emit('request:dropped', { item: evictedItem, reason: 'queue_size_limit' });
    }
    this.#emitter.emit('queue:eviction', { count: evicted.length, reason: 'maxQueueSize' });

    await this.#saveItems(items);
    this.#emitter.emit('request:queued', { item });
    return item;
  }

  async inspect(): Promise<readonly QueueItem[]> {
    const items = await this.#loadItems();
    return items.filter((i) => i.expiresAt > Date.now());
  }

  async remove(id: string): Promise<void> {
    const items = await this.#loadItems();
    const filtered = items.filter((i) => i.id !== id);
    await this.#saveItems(filtered);
  }

  async clear(): Promise<void> {
    const items = await this.#loadItems();
    await this.#saveItems([]);
    this.#emitter.emit('queue:cleared', { count: items.length });
  }

  async updateItem(item: QueueItem): Promise<void> {
    const items = await this.#loadItems();
    const idx = items.findIndex((i) => i.id === item.id);
    if (idx !== -1) items[idx] = item;
    await this.#saveItems(items);
  }

  async #loadItems(): Promise<QueueItem[]> {
    const raw = await this.#storage.get<QueueItem[]>(this.#config.storageKey);
    return raw ?? [];
  }

  async #saveItems(items: QueueItem[]): Promise<void> {
    await this.#storage.set(this.#config.storageKey, items);
  }

  async #enforce(items: QueueItem[]): Promise<QueueItem[]> {
    const evicted: QueueItem[] = [];
    // Remove expired
    const now = Date.now();
    for (let i = items.length - 1; i >= 0; i--) {
      if ((items[i]?.expiresAt ?? 0) <= now) {
        evicted.push(...items.splice(i, 1));
      }
    }
    // Enforce count limit
    while (items.length > this.#config.maxQueueSize) {
      const oldest = items.shift();
      if (oldest) evicted.push(oldest);
    }
    return evicted;
  }
}
