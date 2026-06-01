// @pkg/offline-queue — main package entry point

// Public API
export { OfflineQueue } from './offline-queue.js';
export type { OfflineQueueConfig } from './offline-queue.js';

// Core types
export type {
  QueueItem,
  StorageAdapter,
  QueueConfig,
  CapturePolicy,
  EventMap,
  EventHandler,
} from './types/interfaces.js';
export { CURRENT_SCHEMA_VERSION, createQueueItemFixture } from './types/interfaces.js';

// Storage adapters
export { InMemoryStorageAdapter } from './storage/in-memory-adapter.js';
export { LocalStorageAdapter, StorageFullError, StorageUnavailableError } from './storage/local-storage-adapter.js';
export { SessionStorageAdapter } from './storage/session-storage-adapter.js';
export { IndexedDBStorageAdapter } from './storage/indexeddb-adapter.js';
export { EncryptedStorageAdapter } from './security/crypto-service.js';
export type { CryptoConfig } from './security/crypto-service.js';

// Security modules
export { Sanitizer } from './security/sanitizer.js';
export { ReplayValidator } from './security/replay-validator.js';
export { ChecksumService } from './security/checksum-service.js';

// EventEmitter
export { TypedEventEmitter } from './event-emitter/index.js';
