import { EventHandler } from '@pkg/offline-queue';
import { EventMap } from '@pkg/offline-queue';
import { OfflineQueue } from '@pkg/offline-queue';
import { OfflineQueueConfig } from '@pkg/offline-queue';
import { QueueItem } from '@pkg/offline-queue';

/**
 * Angular HttpInterceptor integration token name.
 * Register via provideHttpClient(withInterceptors([offlineQueueInterceptor(service)]))
 */
export declare const OFFLINE_QUEUE_CONFIG = "OFFLINE_QUEUE_CONFIG";

export { OfflineQueueConfig }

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
export declare class OfflineQueueService {
    #private;
    constructor(config?: OfflineQueueConfig);
    get queue(): OfflineQueue;
    add(request: {
        url: string;
        method: string;
        headers?: Record<string, string>;
        body?: unknown;
    }): Promise<QueueItem>;
    flush(): Promise<void>;
    clear(): Promise<void>;
    inspect(): Promise<readonly QueueItem[]>;
    on<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void;
    off<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void;
    patchFetch(): void;
    unpatchFetch(): void;
    ngOnDestroy(): void;
}

export { }
