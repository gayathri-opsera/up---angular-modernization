export interface QueueItem {
    id: string;
    schemaVersion: number;
    url: string;
    method: string;
    headers: Record<string, string>;
    body?: unknown;
    createdAt: number;
    expiresAt: number;
    retryCount: number;
    maxRetries: number;
    checksum?: string;
    idempotencyKey?: string;
    metadata?: Record<string, unknown>;
}
export interface StorageAdapter {
    get<T>(key: string): Promise<T | undefined>;
    set<T>(key: string, value: T): Promise<void>;
    remove(key: string): Promise<void>;
    clear(): Promise<void>;
    keys(): Promise<string[]>;
}
export interface QueueConfig {
    concurrency?: number;
    maxRetries?: number;
    backoffBase?: number;
    backoffMax?: number;
    ttl?: number;
    maxQueueSize?: number;
    storageKey?: string;
}
export interface CapturePolicy {
    failCodes?: number[];
    failCodeExceptions?: number[];
    includeAllFailing?: boolean;
    offlineFallbackFlag?: string;
}
export type EventMap = {
    'request:queued': {
        item: QueueItem;
    };
    'flush:started': {
        queueSize: number;
    };
    'flush:completed': {
        replayed: number;
        failed: number;
    };
    'replay:success': {
        item: QueueItem;
        response: unknown;
    };
    'replay:failed': {
        item: QueueItem;
        error: unknown;
    };
    'request:dropped': {
        item: QueueItem;
        reason: string;
    };
    'queue:cleared': {
        count: number;
    };
    'security:stripped': {
        headerName: string;
        itemId: string;
    };
    'security:rejected': {
        item: QueueItem;
        reason: string;
    };
};
//# sourceMappingURL=interfaces.d.ts.map