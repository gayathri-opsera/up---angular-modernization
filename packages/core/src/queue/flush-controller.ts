// WO-015: FlushController — sequential replay, backoff, re-entrancy guard
import type { QueueItem, QueueConfig } from '../types/interfaces.js';
import type { TypedEventEmitter } from '../event-emitter/index.js';
import type { QueueEngine } from './queue-engine.js';
import type { ReplayValidator } from '../security/replay-validator.js';
import type { ChecksumService } from '../security/checksum-service.js';

function jitter(base: number, max: number, attempt: number): number {
  const cap = Math.min(max, base * Math.pow(2, attempt));
  return Math.floor(Math.random() * cap);
}

export interface FlushControllerOptions {
  readonly config: QueueConfig;
  readonly engine: QueueEngine;
  readonly emitter: TypedEventEmitter;
  readonly validator: ReplayValidator;
  readonly checksum: ChecksumService;
  readonly fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
}

export class FlushController {
  readonly #config: Required<Pick<QueueConfig, 'concurrency' | 'backoffBase' | 'backoffMax' | 'onBeforeReplay' | 'onDeadLetter' | 'idempotencyHeader'>>;
  readonly #engine: QueueEngine;
  readonly #emitter: TypedEventEmitter;
  readonly #validator: ReplayValidator;
  readonly #checksum: ChecksumService;
  readonly #fetcher: (url: string, init?: RequestInit) => Promise<Response>;
  #flushing = false;

  constructor(opts: FlushControllerOptions) {
    this.#config = {
      concurrency: opts.config.concurrency ?? 1,
      backoffBase: opts.config.backoffBase ?? 1000,
      backoffMax: opts.config.backoffMax ?? 30000,
      idempotencyHeader: opts.config.idempotencyHeader ?? 'X-Idempotency-Key',
      onBeforeReplay: opts.config.onBeforeReplay ?? (() => Promise.resolve({})),
      onDeadLetter: opts.config.onDeadLetter ?? (() => undefined),
    };
    this.#engine = opts.engine;
    this.#emitter = opts.emitter;
    this.#validator = opts.validator;
    this.#checksum = opts.checksum;
    this.#fetcher = opts.fetcher ?? ((input: string, init?: RequestInit) => globalThis.fetch(input, init));
  }

  get isFlushing(): boolean {
    return this.#flushing;
  }

  async flush(): Promise<void> {
    if (this.#flushing) return;
    this.#flushing = true;
    const items = [...(await this.#engine.inspect())];
    this.#emitter.emit('flush:started', { queueSize: items.length });
    let replayed = 0;
    let failed = 0;

    for (let i = 0; i < items.length; i += this.#config.concurrency) {
      const batch = items.slice(i, i + this.#config.concurrency);
      await Promise.all(batch.map((item) => this.#replay(item).then((ok) => { if (ok) replayed++; else failed++; })));
    }

    this.#emitter.emit('flush:completed', { replayed, failed });
    this.#flushing = false;
  }

  async #replay(item: QueueItem): Promise<boolean> {
    // Validate
    if (!this.#validator.validate(item)) {
      await this.#engine.remove(item.id);
      return false;
    }
    // Checksum
    const valid = await this.#checksum.verify(item);
    if (!valid && item.checksum) {
      this.#emitter.emit('security:rejected', { item, reason: 'checksum mismatch' });
      await this.#engine.remove(item.id);
      return false;
    }

    for (let attempt = 0; attempt <= item.maxRetries; attempt++) {
      if (attempt > 0) {
        await new Promise<void>((r) => setTimeout(r, jitter(this.#config.backoffBase, this.#config.backoffMax, attempt - 1)));
      }
      try {
        const freshHeaders = await this.#config.onBeforeReplay(item);
        const headers = {
          ...item.headers,
          ...freshHeaders,
          ...(item.idempotencyKey ? { [this.#config.idempotencyHeader]: item.idempotencyKey } : {}),
        };
        const fetchInit: RequestInit = {
          method: item.method,
          headers,
          ...(item.body !== undefined ? { body: JSON.stringify(item.body) } : {}),
        };
        const response = await this.#fetcher(item.url, fetchInit);
        if (response.ok) {
          await this.#engine.remove(item.id);
          this.#emitter.emit('replay:success', { item, response });
          return true;
        }
        item = { ...item, retryCount: item.retryCount + 1 };
        await this.#engine.updateItem(item);
        this.#emitter.emit('replay:failed', { item, error: new Error(`HTTP ${response.status}`) });
      } catch (err) {
        item = { ...item, retryCount: item.retryCount + 1 };
        await this.#engine.updateItem(item);
        this.#emitter.emit('replay:failed', { item, error: err });
      }
    }

    // Dead-letter
    await this.#engine.remove(item.id);
    this.#config.onDeadLetter(item, new Error('Max retries exceeded'));
    this.#emitter.emit('request:dropped', { item, reason: 'dead_letter' });
    return false;
  }
}
