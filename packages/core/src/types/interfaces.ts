// WO-006: Core TypeScript interfaces and request model

export interface QueueItem {
  readonly id: string;
  readonly schemaVersion: number;
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body?: unknown;
  readonly createdAt: number;
  readonly expiresAt: number;
  retryCount: number;
  readonly maxRetries: number;
  readonly checksum?: string;
  readonly idempotencyKey?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface StorageAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
}

export interface QueueConfig {
  readonly concurrency?: number;
  readonly maxRetries?: number;
  readonly backoffBase?: number;
  readonly backoffMax?: number;
  readonly ttl?: number;
  readonly maxQueueSize?: number;
  readonly maxPayloadSize?: number;
  readonly storageKey?: string;
  readonly idempotencyHeader?: string;
  readonly autoFlush?: boolean;
  readonly headerDenylist?: string[];
  readonly urlAllowlist?: string[];
  readonly onBeforeReplay?: (item: QueueItem) => Promise<Record<string, string>>;
  readonly onDeadLetter?: (item: QueueItem, error: unknown) => void;
}

export interface CapturePolicy {
  readonly failCodes?: number[];
  readonly failCodeExceptions?: number[];
  readonly includeAllFailing?: boolean;
  readonly offlineFallbackFlag?: string;
}

export type EventMap = {
  'request:queued': { item: QueueItem };
  'flush:started': { queueSize: number };
  'flush:completed': { replayed: number; failed: number };
  'replay:success': { item: QueueItem; response: unknown };
  'replay:failed': { item: QueueItem; error: unknown };
  'request:dropped': { item: QueueItem; reason: string };
  'queue:cleared': { count: number };
  'queue:eviction': { count: number; reason: string };
  'security:stripped': { headerName: string; itemId: string };
  'security:rejected': { item: QueueItem; reason: string };
  'security:decrypt-failure': { key: string; reason: string };
};

export type EventHandler<K extends keyof EventMap> = (data: EventMap[K]) => void;

// Typed QueueItem fixture for tests
export const CURRENT_SCHEMA_VERSION = 1;

export function createQueueItemFixture(overrides?: Partial<QueueItem>): QueueItem {
  return {
    id: 'test-id-001',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    url: 'https://api.example.com/data',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { key: 'value' },
    createdAt: Date.now(),
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    retryCount: 0,
    maxRetries: 5,
    idempotencyKey: 'idem-key-001',
    ...overrides,
  };
}
