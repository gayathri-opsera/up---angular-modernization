# Migration Guide: Legacy AngularJS → @pkg/offline-queue

This guide covers migrating from the legacy `storeAndForward` AngularJS service to the modernized `@pkg/offline-queue` library.

---

## Overview of Breaking Changes

| Area | Legacy | Modern |
|---|---|---|
| Language | ES5 + AngularJS DI | TypeScript (ES2022+) |
| Module system | IIFE / Bower | ES Modules / npm |
| Build tool | Grunt | Vite |
| Test framework | Jasmine + Karma | Vitest |
| Storage | `localStorage` (direct) | Pluggable adapters |
| HTTP | `$http` service | `fetch` (native / patchable) |
| Events | N/A | Typed EventEmitter |
| Encryption | None | AES-GCM-256 (optional) |
| Cross-tab | None | BroadcastChannel |

---

## Step 1 — Install

```bash
npm install @pkg/offline-queue
```

Remove Bower dependencies:
```bash
# Remove bower.json, Gruntfile.js, and bower_components
rm -rf bower.json bower_components Gruntfile.js
```

---

## Step 2 — Replace AngularJS Usage

**Before (AngularJS):**

```javascript
angular.module('myApp').controller('MyCtrl', function($http, storeAndForwardService) {
  $http.post('/api/event', { name: 'click' }).catch(function(err) {
    if (err.status === 0 || err.status >= 500) {
      storeAndForwardService.add(err.config);
    }
  });
});
```

**After (TypeScript + OfflineQueue):**

```typescript
import { OfflineQueue } from '@pkg/offline-queue';

const queue = new OfflineQueue({
  capturePolicy: { failCodes: [0, 500, 502, 503, 504] },
  maxRetries: 5,
});

// Auto-capture: patch global fetch
queue.patchFetch();

// Now every fetch failure matching the policy is automatically queued
const response = await fetch('/api/event', {
  method: 'POST',
  body: JSON.stringify({ name: 'click' }),
});
```

---

## Step 3 — Migrate Legacy Stored Data

If users have existing `localStorage` data from the legacy service, use the built-in migration:

```typescript
import { isLegacyFormat, migrateLegacyItems } from '@pkg/offline-queue';
import { LocalStorageAdapter } from '@pkg/offline-queue';

const LEGACY_KEY = 'storeAndForward:queue';
const storage = new LocalStorageAdapter();

async function migrateOnStartup() {
  const existing = localStorage.getItem(LEGACY_KEY);
  if (!existing) return;

  const parsed: unknown = JSON.parse(existing);
  if (isLegacyFormat(parsed)) {
    const migrated = migrateLegacyItems(parsed);
    await storage.set('queue:items', migrated);
    localStorage.removeItem(LEGACY_KEY);
    console.log(`Migrated ${migrated.length} legacy requests.`);
  }
}

await migrateOnStartup();
```

Note: Migration automatically strips `Authorization`, `Cookie`, and `Set-Cookie` headers from legacy entries.

---

## Step 4 — Replace Angular 17+ DI Pattern

```typescript
// providers/offline-queue.provider.ts
import { OfflineQueueService } from '@pkg/offline-queue-angular';

export const OFFLINE_QUEUE_PROVIDERS = [
  {
    provide: OfflineQueueService,
    useFactory: () => new OfflineQueueService({
      maxRetries: 3,
      urlAllowlist: ['https://api.myapp.com'],
    }),
  },
];
```

---

## Step 5 — Jasmine Tests → Vitest

| Jasmine | Vitest equivalent |
|---|---|
| `jasmine.createSpy()` | `vi.fn()` |
| `spy.calls.count()` | `spy.mock.calls.length` |
| `spyOn(obj, 'method')` | `vi.spyOn(obj, 'method')` |
| `expect(x).toBeDefined()` | Same |
| `beforeEach(() => {})` | Same |
| `describe/it` | Same |

---

## Schema Versioning

All queue items are stamped with `schemaVersion: 1`. Future schema changes will:

1. Increment `CURRENT_SCHEMA_VERSION` in `packages/core/src/types/interfaces.ts`
2. Add a migration function to `packages/core/src/storage/migration.ts`
3. Run migration automatically on startup when the stored version is detected
