// WO-021: OfflineQueue public API constructor
import type { QueueConfig, QueueItem, CapturePolicy, EventMap, EventHandler } from './types/interfaces.js';
import { TypedEventEmitter } from './event-emitter/index.js';
import { InMemoryStorageAdapter } from './storage/in-memory-adapter.js';
import { LocalStorageAdapter } from './storage/local-storage-adapter.js';
import { Sanitizer } from './security/sanitizer.js';
import { ReplayValidator } from './security/replay-validator.js';
import { ChecksumService } from './security/checksum-service.js';
import { QueueEngine } from './queue/queue-engine.js';
import { FlushController } from './queue/flush-controller.js';
import { FetchInterceptor } from './interception/fetch-interceptor.js';
import { ConnectivityMonitor } from './interception/connectivity-monitor.js';
import { TabCoordinator } from './interception/tab-coordinator.js';
import type { StorageAdapter } from './types/interfaces.js';

export interface OfflineQueueConfig extends QueueConfig {
  readonly storage?: StorageAdapter;
  readonly capturePolicy?: CapturePolicy;
  readonly encryptionKey?: string;
}

const DEFAULT_CONFIG: Required<Pick<QueueConfig, 'concurrency' | 'maxRetries' | 'backoffBase' | 'backoffMax' | 'ttl' | 'maxQueueSize' | 'autoFlush'>> = {
  concurrency: 1,
  maxRetries: 5,
  backoffBase: 1000,
  backoffMax: 30000,
  ttl: 7 * 24 * 60 * 60 * 1000,
  maxQueueSize: 500,
  autoFlush: true,
};

export class OfflineQueue {
  readonly #emitter: TypedEventEmitter;
  readonly #engine: QueueEngine;
  readonly #controller: FlushController;
  readonly #interceptor: FetchInterceptor;
  readonly #connectivity: ConnectivityMonitor;
  readonly #coordinator: TabCoordinator;

  constructor(config: OfflineQueueConfig = {}) {
    const merged = { ...DEFAULT_CONFIG, ...config };

    const storage = config.storage ?? (
      typeof globalThis.localStorage !== 'undefined'
        ? new LocalStorageAdapter()
        : new InMemoryStorageAdapter()
    );

    this.#emitter = new TypedEventEmitter();
    const sanitizerCfg = { emitter: this.#emitter, ...(config.headerDenylist !== undefined ? { denylist: config.headerDenylist } : {}) };
    const sanitizer = new Sanitizer(sanitizerCfg);
    const checksum = new ChecksumService();
    const validatorCfg = { emitter: this.#emitter, ...(config.urlAllowlist !== undefined ? { urlAllowlist: config.urlAllowlist } : {}) };
    const validator = new ReplayValidator(validatorCfg);

    this.#engine = new QueueEngine({
      config: merged,
      storage,
      emitter: this.#emitter,
      sanitizer,
      checksum,
      ...(config.capturePolicy !== undefined ? { capturePolicy: config.capturePolicy } : {}),
    });

    this.#controller = new FlushController({
      config: merged,
      engine: this.#engine,
      emitter: this.#emitter,
      validator,
      checksum,
    });

    this.#interceptor = new FetchInterceptor({
      engine: this.#engine,
      controller: this.#controller,
      ...(config.capturePolicy !== undefined ? { policy: config.capturePolicy } : {}),
    });

    this.#connectivity = new ConnectivityMonitor({
      controller: this.#controller,
      autoFlush: merged.autoFlush,
    });

    this.#coordinator = new TabCoordinator({ controller: this.#controller });

    this.#connectivity.start();
    this.#coordinator.start();
  }

  /** Add a request to the queue manually */
  async add(request: { url: string; method: string; headers?: Record<string, string>; body?: unknown }): Promise<QueueItem> {
    return this.#engine.add({ headers: {}, ...request });
  }

  /** Trigger queue flush / replay */
  async flush(): Promise<void> {
    return this.#controller.flush();
  }

  /** Clear all queued items */
  async clear(): Promise<void> {
    return this.#engine.clear();
  }

  /** Inspect current queue items (read-only copy) */
  async inspect(): Promise<readonly QueueItem[]> {
    return this.#engine.inspect();
  }

  /** Remove a specific item by id */
  async remove(id: string): Promise<void> {
    return this.#engine.remove(id);
  }

  /** Subscribe to lifecycle events */
  on<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#emitter.on(event, handler);
  }

  /** Unsubscribe from lifecycle events */
  off<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#emitter.off(event, handler);
  }

  /** Subscribe to an event only once */
  once<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#emitter.once(event, handler);
  }

  /** Patch global fetch to automatically capture failures */
  patchFetch(): void {
    this.#interceptor.patchFetch();
  }

  /** Restore original global fetch */
  unpatchFetch(): void {
    this.#interceptor.unpatchFetch();
  }

  /** Wrap a fetch function without patching global */
  wrapFetch(original: typeof fetch): typeof fetch {
    return this.#interceptor.wrapFetch(original);
  }

  /** Current online status */
  get isOnline(): boolean {
    return this.#connectivity.isOnline;
  }

  /** Clean up all resources and restore original fetch */
  destroy(): void {
    this.#interceptor.unpatchFetch();
    this.#connectivity.stop();
    this.#coordinator.stop();
    this.#emitter.removeAllListeners();
  }
}
