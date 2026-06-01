# @pkg/offline-queue

A **framework-agnostic** TypeScript library that captures failed HTTP requests offline and replays them automatically when connectivity is restored.

[![CI](https://github.com/gayathri-opsera/up---angular-modernization/actions/workflows/ci.yml/badge.svg)](https://github.com/gayathri-opsera/up---angular-modernization/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@pkg/offline-queue)](https://www.npmjs.com/package/@pkg/offline-queue)

## Features

- **Zero runtime dependencies** — 100% native Web APIs (fetch, SubtleCrypto, IndexedDB, BroadcastChannel)
- **AES-GCM-256 encryption** of stored request payloads
- **SHA-256 checksums** for tamper detection
- **Header sanitization** — strips Authorization, Cookie, and any custom headers before storage
- **Configurable retry** with exponential back-off + jitter
- **Dead-letter callback** for permanently-failed requests
- **Token re-acquisition** via `onBeforeReplay` hook
- **Cross-tab coordination** — only one tab flushes at a time
- **Typed EventEmitter** for observable lifecycle events
- **Framework adapters** for Angular 17+, React 18+, Vue 3+
- **ESM, CJS, UMD** outputs — works in browsers, bundlers, and Node.js ≥22

## Installation

```bash
npm install @pkg/offline-queue
```

## Quick Start

```typescript
import { OfflineQueue } from '@pkg/offline-queue';

const queue = new OfflineQueue({
  maxRetries: 5,
  backoffBase: 1000,
  headerDenylist: ['X-Internal-Token'],
  urlAllowlist: ['https://api.myapp.com'],
});

// Patch global fetch to auto-capture failures
queue.patchFetch();

// Or wrap a specific fetch instance
const safeFetch = queue.wrapFetch(myFetch);

// Listen to lifecycle events
queue.on('request:queued', ({ item }) => console.log('Queued:', item.url));
queue.on('replay:success', ({ item }) => console.log('Replayed:', item.url));
queue.on('flush:completed', ({ replayed, failed }) => console.log(`${replayed} succeeded, ${failed} failed`));

// Manually add a request
await queue.add({ url: 'https://api.myapp.com/events', method: 'POST', body: { event: 'click' } });

// Manually trigger flush
await queue.flush();

// Inspect current queue
const items = await queue.inspect();

// Clean up
queue.destroy();
```

## Configuration

| Option | Type | Default | Description |
|---|---|---|---|
| `maxRetries` | `number` | `5` | Maximum replay attempts per request |
| `backoffBase` | `number` | `1000` | Base delay (ms) for exponential back-off |
| `backoffMax` | `number` | `30000` | Maximum back-off cap (ms) |
| `ttl` | `number` | `604800000` | Request TTL in ms (default: 7 days) |
| `maxQueueSize` | `number` | `500` | Maximum number of queued requests |
| `headerDenylist` | `string[]` | `[]` | Additional headers to strip before storage |
| `urlAllowlist` | `string[]` | `[]` | If set, only replay to these URL origins |
| `autoFlush` | `boolean` | `true` | Auto-flush when online event fires |
| `onBeforeReplay` | `(item) => Promise<Headers>` | | Return fresh headers before each replay |
| `onDeadLetter` | `(item, error) => void` | | Called when an item exceeds maxRetries |
| `storage` | `StorageAdapter` | `LocalStorageAdapter` | Override the storage backend |
| `encryptionKey` | `string` | | Enables AES-GCM-256 encryption |

## Events

| Event | Payload | Description |
|---|---|---|
| `request:queued` | `{ item }` | A request was added to the queue |
| `flush:started` | `{ queueSize }` | Flush cycle started |
| `flush:completed` | `{ replayed, failed }` | Flush cycle ended |
| `replay:success` | `{ item, response }` | A request replayed successfully |
| `replay:failed` | `{ item, error }` | A replay attempt failed (may retry) |
| `request:dropped` | `{ item, reason }` | Item removed (dead-letter or eviction) |
| `queue:cleared` | `{ count }` | Queue was cleared |
| `security:stripped` | `{ headerName, itemId }` | A sensitive header was stripped |
| `security:rejected` | `{ item, reason }` | Item rejected by schema/URL validator |

## Storage Adapters

```typescript
import { InMemoryStorageAdapter, LocalStorageAdapter,
         SessionStorageAdapter, IndexedDBStorageAdapter,
         EncryptedStorageAdapter } from '@pkg/offline-queue';

// With encryption
const encryptedStorage = new EncryptedStorageAdapter(
  new LocalStorageAdapter(),
  { key: process.env.ENCRYPTION_KEY! }
);
const queue = new OfflineQueue({ storage: encryptedStorage });
```

## Angular Adapter

```typescript
// app.config.ts
import { OfflineQueueService } from '@pkg/offline-queue-angular';

export const appConfig = {
  providers: [
    { provide: OfflineQueueService, useFactory: () => new OfflineQueueService({ maxRetries: 3 }) }
  ]
};

// component.ts
constructor(private offlineQueue: OfflineQueueService) {
  this.offlineQueue.patchFetch();
}
```

## React Adapter

```typescript
import { createOfflineQueueHook } from '@pkg/offline-queue-react';
import { useState, useEffect, useRef } from 'react';

const useOfflineQueue = createOfflineQueueHook({ useState, useEffect, useRef });

function MyComponent() {
  const { queue, queueLength, isOnline } = useOfflineQueue({ maxRetries: 3 });
  return <div>{isOnline ? '🟢' : '🔴'} Queue: {queueLength}</div>;
}
```

## Vue Adapter

```typescript
import { createOfflineQueueComposable } from '@pkg/offline-queue-vue';
import { ref, onUnmounted } from 'vue';

const useOfflineQueue = createOfflineQueueComposable({ ref, onUnmounted });

export default {
  setup() {
    const { queue, queueLength, isOnline } = useOfflineQueue({ maxRetries: 3 });
    return { queueLength, isOnline };
  }
};
```

## Architecture

```
packages/
├── core/               # @pkg/offline-queue — framework-agnostic core
│   └── src/
│       ├── types/          # TypeScript interfaces (QueueItem, StorageAdapter, ...)
│       ├── event-emitter/  # TypedEventEmitter
│       ├── storage/        # InMemory, LocalStorage, SessionStorage, IndexedDB adapters
│       ├── security/       # Sanitizer, ReplayValidator, ChecksumService, CryptoService
│       ├── queue/          # QueueEngine, FlushController
│       ├── interception/   # FetchInterceptor, ConnectivityMonitor, TabCoordinator
│       └── offline-queue.ts  # Public OfflineQueue class
├── storage/            # @pkg/offline-queue-storage (deprecated — use core)
├── security/           # @pkg/offline-queue-security (deprecated — use core)
└── adapters/
    ├── angular/        # @pkg/offline-queue-angular
    ├── react/          # @pkg/offline-queue-react
    └── vue/            # @pkg/offline-queue-vue
```

## License

MIT
