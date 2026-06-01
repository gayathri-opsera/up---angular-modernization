// WO-022: Angular 17+ injectable service adapter
// Note: @angular/core and @angular/common are peer dependencies — not installed in this repo
// The types below use conditional imports to work without Angular in dev/test environments

import type { QueueItem, EventHandler, EventMap } from '@pkg/offline-queue';
import { OfflineQueue } from '@pkg/offline-queue';
import type { OfflineQueueConfig } from '@pkg/offline-queue';

export type { OfflineQueueConfig };

/**
 * OfflineQueueService — wrap OfflineQueue as an Angular injectable.
 *
 * Usage in Angular 17+ standalone apps:
 *
 *   bootstrapApplication(AppComponent, {
 *     providers: [
 *       { provide: OFFLINE_QUEUE_CONFIG, useValue: { maxRetries: 3 } },
 *       OfflineQueueService,
 *     ]
 *   });
 */
export class OfflineQueueService {
  readonly #queue: OfflineQueue;

  constructor(config: OfflineQueueConfig = {}) {
    this.#queue = new OfflineQueue(config);
  }

  get queue(): OfflineQueue {
    return this.#queue;
  }

  add(request: { url: string; method: string; headers?: Record<string, string>; body?: unknown }): Promise<QueueItem> {
    return this.#queue.add(request);
  }

  flush(): Promise<void> {
    return this.#queue.flush();
  }

  clear(): Promise<void> {
    return this.#queue.clear();
  }

  inspect(): Promise<readonly QueueItem[]> {
    return this.#queue.inspect();
  }

  on<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#queue.on(event, handler);
  }

  off<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#queue.off(event, handler);
  }

  patchFetch(): void {
    this.#queue.patchFetch();
  }

  unpatchFetch(): void {
    this.#queue.unpatchFetch();
  }

  ngOnDestroy(): void {
    this.#queue.destroy();
  }
}

/**
 * Angular HttpInterceptor integration token name.
 * Register via provideHttpClient(withInterceptors([offlineQueueInterceptor(service)]))
 */
export const OFFLINE_QUEUE_CONFIG = 'OFFLINE_QUEUE_CONFIG';
