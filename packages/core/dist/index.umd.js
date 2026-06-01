(function(global, factory) {
  typeof exports === "object" && typeof module !== "undefined" ? factory(exports) : typeof define === "function" && define.amd ? define(["exports"], factory) : (global = typeof globalThis !== "undefined" ? globalThis : global || self, factory(global.OfflineQueue = {}));
})(this, (function(exports2) {
  "use strict";
  class TypedEventEmitter {
    #handlers = /* @__PURE__ */ new Map();
    on(event, handler) {
      if (!this.#handlers.has(event)) {
        this.#handlers.set(event, /* @__PURE__ */ new Set());
      }
      this.#handlers.get(event).add(handler);
    }
    off(event, handler) {
      this.#handlers.get(event)?.delete(handler);
    }
    once(event, handler) {
      const wrapper = (data) => {
        handler(data);
        this.off(event, wrapper);
      };
      this.on(event, wrapper);
    }
    emit(event, data) {
      const set = this.#handlers.get(event);
      if (set === void 0) return;
      for (const h of set) {
        h(data);
      }
    }
    removeAllListeners(event) {
      if (event !== void 0) {
        this.#handlers.delete(event);
      } else {
        this.#handlers.clear();
      }
    }
  }
  class InMemoryStorageAdapter {
    #store = /* @__PURE__ */ new Map();
    async get(key) {
      return this.#store.get(key);
    }
    async set(key, value) {
      this.#store.set(key, value);
    }
    async remove(key) {
      this.#store.delete(key);
    }
    async clear() {
      this.#store.clear();
    }
    async keys() {
      return Array.from(this.#store.keys());
    }
  }
  class StorageFullError extends Error {
    constructor(message) {
      super(message);
      this.name = "StorageFullError";
    }
  }
  class StorageUnavailableError extends Error {
    constructor(message) {
      super(message);
      this.name = "StorageUnavailableError";
    }
  }
  class LocalStorageAdapter {
    #namespace;
    constructor(namespace = "offlineQueue.") {
      this.#namespace = namespace;
    }
    #key(key) {
      return `${this.#namespace}${key}`;
    }
    #storage() {
      const s = globalThis.localStorage;
      if (s == null) throw new StorageUnavailableError("localStorage is not available in this environment");
      return s;
    }
    async get(key) {
      const storage = this.#storage();
      const raw = storage.getItem(this.#key(key));
      if (raw === null) return void 0;
      try {
        return JSON.parse(raw);
      } catch {
        storage.removeItem(this.#key(key));
        return void 0;
      }
    }
    async set(key, value) {
      const storage = this.#storage();
      try {
        storage.setItem(this.#key(key), JSON.stringify(value));
      } catch (err) {
        if (err instanceof DOMException && err.name === "QuotaExceededError") {
          throw new StorageFullError(`localStorage quota exceeded for key: ${key}`);
        }
        throw new StorageUnavailableError(`localStorage write failed: ${String(err)}`);
      }
    }
    async remove(key) {
      this.#storage().removeItem(this.#key(key));
    }
    async clear() {
      const storage = this.#storage();
      const keysToRemove = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(this.#namespace)) keysToRemove.push(k);
      }
      for (const k of keysToRemove) storage.removeItem(k);
    }
    async keys() {
      const storage = this.#storage();
      const result = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(this.#namespace)) {
          result.push(k.slice(this.#namespace.length));
        }
      }
      return result;
    }
  }
  const DEFAULT_DENYLIST = ["authorization", "cookie", "set-cookie"];
  class Sanitizer {
    #denylist;
    #emitter;
    constructor(config = {}) {
      this.#denylist = /* @__PURE__ */ new Set([
        ...DEFAULT_DENYLIST,
        ...(config.denylist ?? []).map((h) => h.toLowerCase())
      ]);
      this.#emitter = config.emitter ?? null;
    }
    sanitize(headers, itemId = "unknown") {
      const result = {};
      for (const [name, value] of Object.entries(headers)) {
        if (this.#denylist.has(name.toLowerCase())) {
          this.#emitter?.emit("security:stripped", { headerName: name, itemId });
        } else {
          result[name] = value;
        }
      }
      return result;
    }
    isDenied(headerName) {
      return this.#denylist.has(headerName.toLowerCase());
    }
  }
  const ALLOWED_METHODS = /* @__PURE__ */ new Set(["GET", "POST", "PUT", "PATCH"]);
  class ReplayValidator {
    #urlAllowlist;
    #allowedMethods;
    #emitter;
    constructor(config = {}) {
      this.#urlAllowlist = config.urlAllowlist ?? [];
      this.#allowedMethods = config.allowedMethods ? new Set([...config.allowedMethods].map((m) => m.toUpperCase())) : ALLOWED_METHODS;
      this.#emitter = config.emitter ?? null;
    }
    validate(item) {
      if (typeof item.url !== "string" || item.url.trim() === "") {
        this.#reject(item, "Missing or invalid url field");
        return false;
      }
      if (typeof item.method !== "string" || item.method.trim() === "") {
        this.#reject(item, "Missing or invalid method field");
        return false;
      }
      try {
        new URL(item.url);
      } catch {
        this.#reject(item, `Invalid URL format: ${item.url}`);
        return false;
      }
      if (!this.#allowedMethods.has(item.method.toUpperCase())) {
        this.#reject(item, `Method not allowed: ${item.method}`);
        return false;
      }
      if (this.#urlAllowlist.length > 0) {
        const origin = new URL(item.url).origin;
        if (!this.#urlAllowlist.some((allowed) => origin.startsWith(allowed))) {
          this.#reject(item, `URL origin not in allowlist: ${origin}`);
          return false;
        }
      }
      if (typeof item.schemaVersion !== "number" || item.schemaVersion < 1) {
        this.#reject(item, `Invalid or missing schemaVersion: ${String(item.schemaVersion)}`);
        return false;
      }
      return true;
    }
    #reject(item, reason) {
      this.#emitter?.emit("security:rejected", { item, reason });
    }
  }
  class ChecksumService {
    #available;
    constructor() {
      this.#available = typeof globalThis.crypto?.subtle?.digest === "function";
    }
    get isAvailable() {
      return this.#available;
    }
    async compute(item) {
      if (!this.#available) return "";
      const data = JSON.stringify({
        url: item.url,
        method: item.method,
        headers: item.headers,
        body: item.body ?? null
      });
      const buffer = new TextEncoder().encode(data);
      const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", buffer);
      return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    async verify(item) {
      if (!this.#available) return true;
      if (!item.checksum) return false;
      const recomputed = await this.compute(item);
      return recomputed === item.checksum;
    }
  }
  const CURRENT_SCHEMA_VERSION = 1;
  function createQueueItemFixture(overrides) {
    return {
      id: "test-id-001",
      schemaVersion: CURRENT_SCHEMA_VERSION,
      url: "https://api.example.com/data",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { key: "value" },
      createdAt: Date.now(),
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1e3,
      retryCount: 0,
      maxRetries: 5,
      idempotencyKey: "idem-key-001",
      ...overrides
    };
  }
  const STORAGE_KEY = "queue:items";
  function generateId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
  function generateIdempotencyKey() {
    if (typeof globalThis.crypto?.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  class QueueEngine {
    #config;
    #storage;
    #emitter;
    #sanitizer;
    #checksum;
    #policy;
    constructor(opts) {
      this.#config = {
        maxRetries: opts.config.maxRetries ?? 5,
        ttl: opts.config.ttl ?? 7 * 24 * 60 * 60 * 1e3,
        maxQueueSize: opts.config.maxQueueSize ?? 500,
        maxPayloadSize: opts.config.maxPayloadSize ?? 4 * 1024 * 1024,
        storageKey: opts.config.storageKey ?? STORAGE_KEY,
        idempotencyHeader: opts.config.idempotencyHeader ?? "X-Idempotency-Key"
      };
      this.#storage = opts.storage;
      this.#emitter = opts.emitter;
      this.#sanitizer = opts.sanitizer;
      this.#checksum = opts.checksum;
      this.#policy = opts.capturePolicy ?? {};
    }
    shouldCapture(statusCode, hasFlag) {
      if (hasFlag && this.#policy.offlineFallbackFlag !== void 0) return true;
      if (this.#policy.includeAllFailing === true && statusCode >= 400) {
        return !(this.#policy.failCodeExceptions?.includes(statusCode) ?? false);
      }
      const codes = this.#policy.failCodes ?? [0, 408, 429, 500, 502, 503, 504];
      if (!codes.includes(statusCode)) return false;
      return !(this.#policy.failCodeExceptions?.includes(statusCode) ?? false);
    }
    async add(request) {
      const sanitizedHeaders = this.#sanitizer.sanitize(request.headers, "pending");
      const now = Date.now();
      const itemWithoutChecksum = {
        id: generateId(),
        schemaVersion: CURRENT_SCHEMA_VERSION,
        url: request.url,
        method: request.method.toUpperCase(),
        headers: sanitizedHeaders,
        body: request.body,
        createdAt: now,
        expiresAt: now + this.#config.ttl,
        retryCount: 0,
        maxRetries: this.#config.maxRetries,
        idempotencyKey: generateIdempotencyKey()
      };
      const checksum = await this.#checksum.compute(itemWithoutChecksum);
      const item = { ...itemWithoutChecksum, checksum };
      const items = await this.#loadItems();
      items.push(item);
      const evicted = await this.#enforce(items);
      for (const evictedItem of evicted) {
        this.#emitter.emit("request:dropped", { item: evictedItem, reason: "queue_size_limit" });
      }
      this.#emitter.emit("queue:eviction", { count: evicted.length, reason: "maxQueueSize" });
      await this.#saveItems(items);
      this.#emitter.emit("request:queued", { item });
      return item;
    }
    async inspect() {
      const items = await this.#loadItems();
      return items.filter((i) => i.expiresAt > Date.now());
    }
    async remove(id) {
      const items = await this.#loadItems();
      const filtered = items.filter((i) => i.id !== id);
      await this.#saveItems(filtered);
    }
    async clear() {
      const items = await this.#loadItems();
      await this.#saveItems([]);
      this.#emitter.emit("queue:cleared", { count: items.length });
    }
    async updateItem(item) {
      const items = await this.#loadItems();
      const idx = items.findIndex((i) => i.id === item.id);
      if (idx !== -1) items[idx] = item;
      await this.#saveItems(items);
    }
    async #loadItems() {
      const raw = await this.#storage.get(this.#config.storageKey);
      return raw ?? [];
    }
    async #saveItems(items) {
      await this.#storage.set(this.#config.storageKey, items);
    }
    async #enforce(items) {
      const evicted = [];
      const now = Date.now();
      for (let i = items.length - 1; i >= 0; i--) {
        if ((items[i]?.expiresAt ?? 0) <= now) {
          evicted.push(...items.splice(i, 1));
        }
      }
      while (items.length > this.#config.maxQueueSize) {
        const oldest = items.shift();
        if (oldest) evicted.push(oldest);
      }
      return evicted;
    }
  }
  function jitter(base, max, attempt) {
    const cap = Math.min(max, base * Math.pow(2, attempt));
    return Math.floor(Math.random() * cap);
  }
  class FlushController {
    #config;
    #engine;
    #emitter;
    #validator;
    #checksum;
    #fetcher;
    #flushing = false;
    constructor(opts) {
      this.#config = {
        concurrency: opts.config.concurrency ?? 1,
        backoffBase: opts.config.backoffBase ?? 1e3,
        backoffMax: opts.config.backoffMax ?? 3e4,
        idempotencyHeader: opts.config.idempotencyHeader ?? "X-Idempotency-Key",
        onBeforeReplay: opts.config.onBeforeReplay ?? (() => Promise.resolve({})),
        onDeadLetter: opts.config.onDeadLetter ?? (() => void 0)
      };
      this.#engine = opts.engine;
      this.#emitter = opts.emitter;
      this.#validator = opts.validator;
      this.#checksum = opts.checksum;
      this.#fetcher = opts.fetcher ?? ((input, init) => globalThis.fetch(input, init));
    }
    get isFlushing() {
      return this.#flushing;
    }
    async flush() {
      if (this.#flushing) return;
      this.#flushing = true;
      const items = [...await this.#engine.inspect()];
      this.#emitter.emit("flush:started", { queueSize: items.length });
      let replayed = 0;
      let failed = 0;
      for (let i = 0; i < items.length; i += this.#config.concurrency) {
        const batch = items.slice(i, i + this.#config.concurrency);
        await Promise.all(batch.map((item) => this.#replay(item).then((ok) => {
          if (ok) replayed++;
          else failed++;
        })));
      }
      this.#emitter.emit("flush:completed", { replayed, failed });
      this.#flushing = false;
    }
    async #replay(item) {
      if (!this.#validator.validate(item)) {
        await this.#engine.remove(item.id);
        return false;
      }
      const valid = await this.#checksum.verify(item);
      if (!valid && item.checksum) {
        this.#emitter.emit("security:rejected", { item, reason: "checksum mismatch" });
        await this.#engine.remove(item.id);
        return false;
      }
      for (let attempt = 0; attempt <= item.maxRetries; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, jitter(this.#config.backoffBase, this.#config.backoffMax, attempt - 1)));
        }
        try {
          const freshHeaders = await this.#config.onBeforeReplay(item);
          const headers = {
            ...item.headers,
            ...freshHeaders,
            ...item.idempotencyKey ? { [this.#config.idempotencyHeader]: item.idempotencyKey } : {}
          };
          const fetchInit = {
            method: item.method,
            headers,
            ...item.body !== void 0 ? { body: JSON.stringify(item.body) } : {}
          };
          const response = await this.#fetcher(item.url, fetchInit);
          if (response.ok) {
            await this.#engine.remove(item.id);
            this.#emitter.emit("replay:success", { item, response });
            return true;
          }
          item = { ...item, retryCount: item.retryCount + 1 };
          await this.#engine.updateItem(item);
          this.#emitter.emit("replay:failed", { item, error: new Error(`HTTP ${response.status}`) });
        } catch (err) {
          item = { ...item, retryCount: item.retryCount + 1 };
          await this.#engine.updateItem(item);
          this.#emitter.emit("replay:failed", { item, error: err });
        }
      }
      await this.#engine.remove(item.id);
      this.#config.onDeadLetter(item, new Error("Max retries exceeded"));
      this.#emitter.emit("request:dropped", { item, reason: "dead_letter" });
      return false;
    }
  }
  function shouldCapture(status, policy) {
    const codes = policy.failCodes ?? [0, 408, 429, 500, 502, 503, 504];
    if (!codes.includes(status)) return false;
    return !(policy.failCodeExceptions?.includes(status) ?? false);
  }
  function wrapFetch(original, opts) {
    return async function interceptedFetch(input, init) {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const headers = {};
      const rawHeaders = init?.headers ?? (input instanceof Request ? input.headers : void 0);
      if (rawHeaders) {
        if (rawHeaders instanceof Headers) {
          rawHeaders.forEach((v, k) => {
            headers[k] = v;
          });
        } else if (Array.isArray(rawHeaders)) {
          for (const [k, v] of rawHeaders) headers[k] = v;
        } else {
          Object.assign(headers, rawHeaders);
        }
      }
      let response;
      let networkError = false;
      try {
        response = await original(input, init);
      } catch (err) {
        networkError = true;
        await opts.engine.add({ url, method, headers, body: init?.body });
        throw err;
      }
      if (!networkError) {
        const policy = opts.policy ?? {};
        if (shouldCapture(response.status, policy)) {
          await opts.engine.add({ url, method, headers, body: init?.body });
        } else if (response.ok) {
          void opts.controller.flush();
        }
      }
      return response;
    };
  }
  class FetchInterceptor {
    #original = null;
    #opts;
    constructor(opts) {
      this.#opts = opts;
    }
    patchFetch() {
      if (this.#original !== null) return;
      this.#original = globalThis.fetch;
      globalThis.fetch = wrapFetch(this.#original, this.#opts);
    }
    unpatchFetch() {
      if (this.#original === null) return;
      globalThis.fetch = this.#original;
      this.#original = null;
    }
    wrapFetch(original) {
      return wrapFetch(original, this.#opts);
    }
    get isPatched() {
      return this.#original !== null;
    }
  }
  class ConnectivityMonitor {
    #controller;
    #autoFlush;
    #handler;
    #attached = false;
    constructor(opts) {
      this.#controller = opts.controller;
      this.#autoFlush = opts.autoFlush ?? true;
      this.#handler = () => {
        if (this.#autoFlush) void this.#controller.flush();
      };
    }
    start() {
      if (this.#attached) return;
      const target = typeof globalThis.window !== "undefined" ? globalThis.window : globalThis.self;
      if (typeof target?.addEventListener === "function") {
        target.addEventListener("online", this.#handler);
        this.#attached = true;
      }
    }
    stop() {
      if (!this.#attached) return;
      const target = typeof globalThis.window !== "undefined" ? globalThis.window : globalThis.self;
      if (typeof target?.removeEventListener === "function") {
        target.removeEventListener("online", this.#handler);
      }
      this.#attached = false;
    }
    get isOnline() {
      if (typeof globalThis.navigator?.onLine === "boolean") {
        return globalThis.navigator.onLine;
      }
      return true;
    }
  }
  const CHANNEL_NAME = "offline-queue:coordination";
  const MSG_ACQUIRE = "acquire";
  const MSG_RENEW = "renew";
  const MSG_RELEASE = "release";
  class TabCoordinator {
    #tabId;
    #leaseTtl;
    #channel = null;
    #isLeader = false;
    #leaderTabId = null;
    #leaderLastSeen = 0;
    #renewTimer = null;
    #checkTimer = null;
    constructor(_opts) {
      this.#tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      this.#leaseTtl = _opts.leaseTtl ?? 15e3;
    }
    start() {
      if (typeof BroadcastChannel === "undefined") {
        this.#isLeader = true;
        return;
      }
      this.#channel = new BroadcastChannel(CHANNEL_NAME);
      this.#channel.onmessage = (e) => this.#onMessage(e.data);
      this.#tryAcquire();
      this.#checkTimer = setInterval(() => this.#checkLease(), this.#leaseTtl / 2);
    }
    stop() {
      if (this.#renewTimer) clearInterval(this.#renewTimer);
      if (this.#checkTimer) clearInterval(this.#checkTimer);
      if (this.#isLeader) this.#broadcast(MSG_RELEASE);
      this.#channel?.close();
      this.#channel = null;
      this.#isLeader = false;
    }
    get isLeader() {
      return this.#isLeader;
    }
    #tryAcquire() {
      this.#broadcast(MSG_ACQUIRE);
      setTimeout(() => {
        if (this.#leaderTabId === null || this.#leaderTabId === this.#tabId) {
          this.#becomeLeader();
        }
      }, 200);
    }
    #becomeLeader() {
      this.#isLeader = true;
      this.#leaderTabId = this.#tabId;
      this.#renewTimer = setInterval(() => this.#broadcast(MSG_RENEW), this.#leaseTtl / 2);
    }
    #checkLease() {
      if (!this.#isLeader && this.#leaderTabId !== null) {
        if (Date.now() - this.#leaderLastSeen > this.#leaseTtl) {
          this.#leaderTabId = null;
          this.#tryAcquire();
        }
      }
    }
    #onMessage(msg) {
      if (msg.tabId === this.#tabId) return;
      this.#leaderLastSeen = msg.timestamp;
      if (msg.type === MSG_ACQUIRE) {
        if (this.#isLeader) {
          this.#broadcast(MSG_RENEW);
        } else {
          this.#leaderTabId = msg.tabId;
        }
      } else if (msg.type === MSG_RENEW) {
        this.#leaderTabId = msg.tabId;
      } else if (msg.type === MSG_RELEASE) {
        if (this.#leaderTabId === msg.tabId) {
          this.#leaderTabId = null;
          this.#tryAcquire();
        }
      }
    }
    #broadcast(type) {
      this.#channel?.postMessage({ type, tabId: this.#tabId, timestamp: Date.now() });
    }
  }
  const DEFAULT_CONFIG = {
    concurrency: 1,
    maxRetries: 5,
    backoffBase: 1e3,
    backoffMax: 3e4,
    ttl: 7 * 24 * 60 * 60 * 1e3,
    maxQueueSize: 500,
    autoFlush: true
  };
  class OfflineQueue {
    #emitter;
    #engine;
    #controller;
    #interceptor;
    #connectivity;
    #coordinator;
    constructor(config = {}) {
      const merged = { ...DEFAULT_CONFIG, ...config };
      const storage = config.storage ?? (typeof globalThis.localStorage !== "undefined" ? new LocalStorageAdapter() : new InMemoryStorageAdapter());
      this.#emitter = new TypedEventEmitter();
      const sanitizerCfg = { emitter: this.#emitter, ...config.headerDenylist !== void 0 ? { denylist: config.headerDenylist } : {} };
      const sanitizer = new Sanitizer(sanitizerCfg);
      const checksum = new ChecksumService();
      const validatorCfg = { emitter: this.#emitter, ...config.urlAllowlist !== void 0 ? { urlAllowlist: config.urlAllowlist } : {} };
      const validator = new ReplayValidator(validatorCfg);
      this.#engine = new QueueEngine({
        config: merged,
        storage,
        emitter: this.#emitter,
        sanitizer,
        checksum,
        ...config.capturePolicy !== void 0 ? { capturePolicy: config.capturePolicy } : {}
      });
      this.#controller = new FlushController({
        config: merged,
        engine: this.#engine,
        emitter: this.#emitter,
        validator,
        checksum
      });
      this.#interceptor = new FetchInterceptor({
        engine: this.#engine,
        controller: this.#controller,
        ...config.capturePolicy !== void 0 ? { policy: config.capturePolicy } : {}
      });
      this.#connectivity = new ConnectivityMonitor({
        controller: this.#controller,
        autoFlush: merged.autoFlush
      });
      this.#coordinator = new TabCoordinator({ controller: this.#controller });
      this.#connectivity.start();
      this.#coordinator.start();
    }
    /** Add a request to the queue manually */
    async add(request) {
      return this.#engine.add({ headers: {}, ...request });
    }
    /** Trigger queue flush / replay */
    async flush() {
      return this.#controller.flush();
    }
    /** Clear all queued items */
    async clear() {
      return this.#engine.clear();
    }
    /** Inspect current queue items (read-only copy) */
    async inspect() {
      return this.#engine.inspect();
    }
    /** Remove a specific item by id */
    async remove(id) {
      return this.#engine.remove(id);
    }
    /** Subscribe to lifecycle events */
    on(event, handler) {
      this.#emitter.on(event, handler);
    }
    /** Unsubscribe from lifecycle events */
    off(event, handler) {
      this.#emitter.off(event, handler);
    }
    /** Subscribe to an event only once */
    once(event, handler) {
      this.#emitter.once(event, handler);
    }
    /** Patch global fetch to automatically capture failures */
    patchFetch() {
      this.#interceptor.patchFetch();
    }
    /** Restore original global fetch */
    unpatchFetch() {
      this.#interceptor.unpatchFetch();
    }
    /** Wrap a fetch function without patching global */
    wrapFetch(original) {
      return this.#interceptor.wrapFetch(original);
    }
    /** Current online status */
    get isOnline() {
      return this.#connectivity.isOnline;
    }
    /** Clean up all resources and restore original fetch */
    destroy() {
      this.#interceptor.unpatchFetch();
      this.#connectivity.stop();
      this.#coordinator.stop();
      this.#emitter.removeAllListeners();
    }
  }
  class SessionStorageAdapter {
    #namespace;
    constructor(namespace = "offlineQueue.") {
      this.#namespace = namespace;
    }
    #key(key) {
      return `${this.#namespace}${key}`;
    }
    #storage() {
      const s = globalThis.sessionStorage;
      if (s == null) throw new StorageUnavailableError("sessionStorage is not available in this environment");
      return s;
    }
    async get(key) {
      const storage = this.#storage();
      const raw = storage.getItem(this.#key(key));
      if (raw === null) return void 0;
      try {
        return JSON.parse(raw);
      } catch {
        storage.removeItem(this.#key(key));
        return void 0;
      }
    }
    async set(key, value) {
      const storage = this.#storage();
      try {
        storage.setItem(this.#key(key), JSON.stringify(value));
      } catch (err) {
        if (err instanceof DOMException && err.name === "QuotaExceededError") {
          throw new StorageFullError(`sessionStorage quota exceeded for key: ${key}`);
        }
        throw new StorageUnavailableError(`sessionStorage write failed: ${String(err)}`);
      }
    }
    async remove(key) {
      this.#storage().removeItem(this.#key(key));
    }
    async clear() {
      const storage = this.#storage();
      const keysToRemove = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(this.#namespace)) keysToRemove.push(k);
      }
      for (const k of keysToRemove) storage.removeItem(k);
    }
    async keys() {
      const storage = this.#storage();
      const result = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k?.startsWith(this.#namespace)) {
          result.push(k.slice(this.#namespace.length));
        }
      }
      return result;
    }
  }
  class IndexedDBStorageAdapter {
    #dbName;
    #storeName;
    #db = null;
    constructor(dbName = "offlineQueue", storeName = "requests") {
      this.#dbName = dbName;
      this.#storeName = storeName;
    }
    #open() {
      if (this.#db !== null) return Promise.resolve(this.#db);
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
          reject(new StorageUnavailableError("IndexedDB is not available in this environment"));
          return;
        }
        const req = indexedDB.open(this.#dbName, 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore(this.#storeName);
        };
        req.onsuccess = () => {
          this.#db = req.result;
          resolve(req.result);
        };
        req.onerror = () => reject(new StorageUnavailableError(`IndexedDB open failed: ${String(req.error)}`));
      });
    }
    async get(key) {
      const db = await this.#open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.#storeName, "readonly");
        const req = tx.objectStore(this.#storeName).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    async set(key, value) {
      const db = await this.#open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.#storeName, "readwrite");
        const req = tx.objectStore(this.#storeName).put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }
    async remove(key) {
      const db = await this.#open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.#storeName, "readwrite");
        const req = tx.objectStore(this.#storeName).delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }
    async clear() {
      const db = await this.#open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.#storeName, "readwrite");
        const req = tx.objectStore(this.#storeName).clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }
    async keys() {
      const db = await this.#open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(this.#storeName, "readonly");
        const req = tx.objectStore(this.#storeName).getAllKeys();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    close() {
      this.#db?.close();
      this.#db = null;
    }
  }
  async function importKey(raw) {
    if (typeof raw !== "string") return raw;
    const encoded = new TextEncoder().encode(raw.padEnd(32, "0").slice(0, 32));
    return globalThis.crypto.subtle.importKey("raw", encoded, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }
  class CryptoService {
    #keyPromise;
    #failClosed;
    #emitter;
    #available;
    constructor(config) {
      this.#available = typeof globalThis.crypto?.subtle?.encrypt === "function";
      this.#failClosed = config.failClosed ?? false;
      this.#emitter = config.emitter ?? null;
      this.#keyPromise = this.#available ? importKey(config.key) : Promise.reject(new Error("Web Crypto unavailable"));
    }
    async encrypt(data) {
      if (!this.#available) {
        if (this.#failClosed) throw new Error("Encryption required but Web Crypto is unavailable");
        return null;
      }
      const key = await this.#keyPromise;
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(JSON.stringify(data));
      const ciphertext = await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
      return {
        iv: btoa(String.fromCharCode(...iv)),
        ciphertext: btoa(String.fromCharCode(...new Uint8Array(ciphertext))),
        algorithm: "AES-GCM-256"
      };
    }
    async decrypt(envelope) {
      if (!this.#available) {
        if (this.#failClosed) throw new Error("Decryption required but Web Crypto is unavailable");
        return null;
      }
      const key = await this.#keyPromise;
      const iv = Uint8Array.from(atob(envelope.iv), (c) => c.charCodeAt(0));
      const ciphertext = Uint8Array.from(atob(envelope.ciphertext), (c) => c.charCodeAt(0));
      const plaintext = await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
      return JSON.parse(new TextDecoder().decode(plaintext));
    }
  }
  class EncryptedStorageAdapter {
    #inner;
    #crypto;
    #emitter;
    constructor(inner, config) {
      this.#inner = inner;
      this.#crypto = new CryptoService(config);
      this.#emitter = config.emitter ?? null;
    }
    async get(key) {
      const raw = await this.#inner.get(key);
      if (raw === void 0) return void 0;
      try {
        return await this.#crypto.decrypt(raw);
      } catch {
        this.#emitter?.emit("security:decrypt-failure", { key, reason: "Decryption failed — item quarantined" });
        await this.#inner.remove(key);
        return void 0;
      }
    }
    async set(key, value) {
      const envelope = await this.#crypto.encrypt(value);
      if (envelope === null) {
        await this.#inner.set(key, value);
      } else {
        await this.#inner.set(key, envelope);
      }
    }
    async remove(key) {
      await this.#inner.remove(key);
    }
    async clear() {
      await this.#inner.clear();
    }
    async keys() {
      return this.#inner.keys();
    }
  }
  exports2.CURRENT_SCHEMA_VERSION = CURRENT_SCHEMA_VERSION;
  exports2.ChecksumService = ChecksumService;
  exports2.EncryptedStorageAdapter = EncryptedStorageAdapter;
  exports2.InMemoryStorageAdapter = InMemoryStorageAdapter;
  exports2.IndexedDBStorageAdapter = IndexedDBStorageAdapter;
  exports2.LocalStorageAdapter = LocalStorageAdapter;
  exports2.OfflineQueue = OfflineQueue;
  exports2.ReplayValidator = ReplayValidator;
  exports2.Sanitizer = Sanitizer;
  exports2.SessionStorageAdapter = SessionStorageAdapter;
  exports2.StorageFullError = StorageFullError;
  exports2.StorageUnavailableError = StorageUnavailableError;
  exports2.TypedEventEmitter = TypedEventEmitter;
  exports2.createQueueItemFixture = createQueueItemFixture;
  Object.defineProperty(exports2, Symbol.toStringTag, { value: "Module" });
}));
