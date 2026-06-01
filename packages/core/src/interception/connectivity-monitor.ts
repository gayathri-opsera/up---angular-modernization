// WO-019: Connectivity detection and auto-flush
import type { FlushController } from '../queue/flush-controller.js';

export interface ConnectivityMonitorOptions {
  readonly controller: FlushController;
  readonly autoFlush?: boolean;
}

export class ConnectivityMonitor {
  readonly #controller: FlushController;
  readonly #autoFlush: boolean;
  readonly #handler: () => void;
  #attached = false;

  constructor(opts: ConnectivityMonitorOptions) {
    this.#controller = opts.controller;
    this.#autoFlush = opts.autoFlush ?? true;
    this.#handler = () => {
      if (this.#autoFlush) void this.#controller.flush();
    };
  }

  start(): void {
    if (this.#attached) return;
    const target = typeof globalThis.window !== 'undefined' ? globalThis.window : globalThis.self;
    if (typeof target?.addEventListener === 'function') {
      target.addEventListener('online', this.#handler);
      this.#attached = true;
    }
  }

  stop(): void {
    if (!this.#attached) return;
    const target = typeof globalThis.window !== 'undefined' ? globalThis.window : globalThis.self;
    if (typeof target?.removeEventListener === 'function') {
      target.removeEventListener('online', this.#handler);
    }
    this.#attached = false;
  }

  get isOnline(): boolean {
    if (typeof globalThis.navigator?.onLine === 'boolean') {
      return globalThis.navigator.onLine;
    }
    return true;
  }
}
