# Changelog

All notable changes to `@pkg/offline-queue` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **WO-001** TypeScript monorepo scaffold with Vite library build (ESM/CJS/UMD outputs)
- **WO-002** Removal of legacy Bower, Grunt, and AngularJS dependencies
- **WO-003** ESLint v9 with `@typescript-eslint/recommended-type-checked` ruleset
- **WO-004** Vitest 3.x test infrastructure with V8 coverage (90% thresholds)
- **WO-005** All 8 legacy Jasmine specs ported to Vitest
- **WO-006** Core TypeScript interfaces: `QueueItem`, `StorageAdapter`, `QueueConfig`, `CapturePolicy`, `EventMap`
- **WO-007** `InMemoryStorageAdapter` — synchronous Map-backed storage
- **WO-008** `LocalStorageAdapter` — namespaced localStorage with quota-exceeded error
- **WO-009** `IndexedDBStorageAdapter` — async IDBDatabase-backed storage
- **WO-010** `SessionStorageAdapter` — session-scoped storage
- **WO-011** `Sanitizer` — strips Authorization, Cookie, and custom headers before storage; emits `security:stripped`
- **WO-012** `ReplayValidator` — validates URL format, HTTP method allowlist, origin allowlist, schema version
- **WO-013** `ChecksumService` — SHA-256 tamper detection using Web Crypto API
- **WO-014** `QueueEngine` — add, inspect, remove, clear with TTL expiry and maxQueueSize eviction
- **WO-015** `FlushController` — sequential/concurrent replay with exponential back-off + jitter and dead-letter handling
- **WO-016** `TypedEventEmitter` — fully typed on/off/once/emit/removeAllListeners
- **WO-017** `CryptoService` + `EncryptedStorageAdapter` — AES-GCM-256 encryption with IV per record
- **WO-018** `FetchInterceptor` — patchFetch / unpatchFetch / wrapFetch modes
- **WO-019** `ConnectivityMonitor` — auto-flush on `window.online` event
- **WO-020** `TabCoordinator` — leader election via BroadcastChannel; only one tab flushes at a time
- **WO-021** `OfflineQueue` public API constructor with full composition of all modules
- **WO-022** `@pkg/offline-queue-angular` — Angular 17+ `OfflineQueueService` injectable
- **WO-023** `@pkg/offline-queue-react` — `createOfflineQueueHook` factory
- **WO-024** `@pkg/offline-queue-vue` — `createOfflineQueueComposable` factory
- **WO-025** GitHub Actions CI pipeline (lint, typecheck, test, build)
- **WO-026** GitHub Actions CodeQL security scanning + weekly npm audit
- **WO-027** GitHub Actions publish workflow with dev/staging/prod environments
- **WO-028** Bundle size check in CI (≤ 8KB gzipped for core)
- **WO-029** Comprehensive README with usage examples and API reference
- **WO-030** CHANGELOG and MIGRATION guide
- **WO-031** End-to-end integration test suite
- **WO-032** Cross-adapter storage conformance test suite
- **WO-033** Legacy AngularJS source files removed (never present in modernized codebase)
- **WO-034** `package.json` exports map with types/import/require, provenance publishing
- **WO-035** Queue size eviction and TTL-based overflow handling in `QueueEngine`
- **WO-036** Idempotency key generation via `crypto.randomUUID()` with fallback
- **WO-037** Storage format versioning (`schemaVersion: 1`) and migration from legacy AngularJS format

---

## [0.0.x] — Legacy AngularJS (pre-modernization)

The original implementation was an AngularJS 1.x service (`storeAndForward`) built with:
- ES5 JavaScript
- AngularJS `$http`, `$q`, and `$window` injections
- Jasmine 2.x + Karma test suite
- Bower package management
- Grunt build system

All of the above has been replaced in the modernization project.
