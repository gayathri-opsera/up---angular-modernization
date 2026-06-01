// WO-011: Header sanitization with configurable denylist
import type { TypedEventEmitter } from '../event-emitter/index.js';

const DEFAULT_DENYLIST = ['authorization', 'cookie', 'set-cookie'];

export interface SanitizerConfig {
  readonly denylist?: readonly string[];
  readonly emitter?: TypedEventEmitter;
}

export class Sanitizer {
  readonly #denylist: Set<string>;
  readonly #emitter: TypedEventEmitter | null;

  constructor(config: SanitizerConfig = {}) {
    this.#denylist = new Set([
      ...DEFAULT_DENYLIST,
      ...(config.denylist ?? []).map((h) => h.toLowerCase()),
    ]);
    this.#emitter = config.emitter ?? null;
  }

  sanitize(
    headers: Record<string, string>,
    itemId = 'unknown',
  ): Record<string, string> {
    const result: Record<string, string> = {};
    for (const [name, value] of Object.entries(headers)) {
      if (this.#denylist.has(name.toLowerCase())) {
        this.#emitter?.emit('security:stripped', { headerName: name, itemId });
      } else {
        result[name] = value;
      }
    }
    return result;
  }

  isDenied(headerName: string): boolean {
    return this.#denylist.has(headerName.toLowerCase());
  }
}
