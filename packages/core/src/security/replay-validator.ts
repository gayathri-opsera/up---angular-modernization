// WO-012: Replay schema validation and URL allowlist
import type { QueueItem } from '../types/interfaces.js';
import type { TypedEventEmitter } from '../event-emitter/index.js';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH']);

export interface ReplayValidatorConfig {
  readonly urlAllowlist?: readonly string[];
  readonly allowedMethods?: readonly string[];
  readonly emitter?: TypedEventEmitter;
}

export class ReplayValidator {
  readonly #urlAllowlist: readonly string[];
  readonly #allowedMethods: Set<string>;
  readonly #emitter: TypedEventEmitter | null;

  constructor(config: ReplayValidatorConfig = {}) {
    this.#urlAllowlist = config.urlAllowlist ?? [];
    this.#allowedMethods = config.allowedMethods
      ? new Set([...config.allowedMethods].map((m) => m.toUpperCase()))
      : ALLOWED_METHODS;
    this.#emitter = config.emitter ?? null;
  }

  validate(item: QueueItem): boolean {
    // Required fields
    if (typeof item.url !== 'string' || item.url.trim() === '') {
      this.#reject(item, 'Missing or invalid url field');
      return false;
    }
    if (typeof item.method !== 'string' || item.method.trim() === '') {
      this.#reject(item, 'Missing or invalid method field');
      return false;
    }

    // URL validation
    try {
      new URL(item.url);
    } catch {
      this.#reject(item, `Invalid URL format: ${item.url}`);
      return false;
    }

    // Method allowlist
    if (!this.#allowedMethods.has(item.method.toUpperCase())) {
      this.#reject(item, `Method not allowed: ${item.method}`);
      return false;
    }

    // URL allowlist
    if (this.#urlAllowlist.length > 0) {
      const origin = new URL(item.url).origin;
      if (!this.#urlAllowlist.some((allowed) => origin.startsWith(allowed))) {
        this.#reject(item, `URL origin not in allowlist: ${origin}`);
        return false;
      }
    }

    // Schema version
    if (typeof item.schemaVersion !== 'number' || item.schemaVersion < 1) {
      this.#reject(item, `Invalid or missing schemaVersion: ${String(item.schemaVersion)}`);
      return false;
    }

    return true;
  }

  #reject(item: QueueItem, reason: string): void {
    this.#emitter?.emit('security:rejected', { item, reason: reason });
  }
}
