// WO-016: Typed EventEmitter for lifecycle events
import type { EventMap, EventHandler } from '../types/interfaces.js';

export class TypedEventEmitter {
  readonly #handlers = new Map<keyof EventMap, Set<EventHandler<keyof EventMap>>>();

  on<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    if (!this.#handlers.has(event)) {
      this.#handlers.set(event, new Set());
    }
    this.#handlers.get(event)!.add(handler as EventHandler<keyof EventMap>);
  }

  off<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.#handlers.get(event)?.delete(handler as EventHandler<keyof EventMap>);
  }

  once<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    const wrapper: EventHandler<K> = (data) => {
      handler(data);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }

  emit<K extends keyof EventMap>(event: K, data: EventMap[K]): void {
    const set = this.#handlers.get(event);
    if (set === undefined) return;
    for (const h of set) {
      (h as EventHandler<K>)(data);
    }
  }

  removeAllListeners(event?: keyof EventMap): void {
    if (event !== undefined) {
      this.#handlers.delete(event);
    } else {
      this.#handlers.clear();
    }
  }
}
