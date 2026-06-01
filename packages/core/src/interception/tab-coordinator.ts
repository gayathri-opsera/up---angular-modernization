// WO-020: Cross-tab flush coordination via BroadcastChannel
import type { FlushController } from '../queue/flush-controller.js';

const CHANNEL_NAME = 'offline-queue:coordination';
const MSG_ACQUIRE = 'acquire';
const MSG_RENEW = 'renew';
const MSG_RELEASE = 'release';

interface CoordinationMessage {
  type: typeof MSG_ACQUIRE | typeof MSG_RENEW | typeof MSG_RELEASE;
  tabId: string;
  timestamp: number;
}

export interface TabCoordinatorOptions {
  readonly controller: FlushController;
  readonly leaseTtl?: number;
}

export class TabCoordinator {
  readonly #tabId: string;
  readonly #leaseTtl: number;
  #channel: BroadcastChannel | null = null;
  #isLeader = false;
  #leaderTabId: string | null = null;
  #leaderLastSeen = 0;
  #renewTimer: ReturnType<typeof setInterval> | null = null;
  #checkTimer: ReturnType<typeof setInterval> | null = null;

  constructor(_opts: TabCoordinatorOptions) {
    this.#tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.#leaseTtl = _opts.leaseTtl ?? 15000;
  }

  start(): void {
    if (typeof BroadcastChannel === 'undefined') {
      this.#isLeader = true;
      return;
    }
    this.#channel = new BroadcastChannel(CHANNEL_NAME);
    this.#channel.onmessage = (e: MessageEvent<CoordinationMessage>) => this.#onMessage(e.data);
    this.#tryAcquire();
    this.#checkTimer = setInterval(() => this.#checkLease(), this.#leaseTtl / 2);
  }

  stop(): void {
    if (this.#renewTimer) clearInterval(this.#renewTimer);
    if (this.#checkTimer) clearInterval(this.#checkTimer);
    if (this.#isLeader) this.#broadcast(MSG_RELEASE);
    this.#channel?.close();
    this.#channel = null;
    this.#isLeader = false;
  }

  get isLeader(): boolean {
    return this.#isLeader;
  }

  #tryAcquire(): void {
    this.#broadcast(MSG_ACQUIRE);
    setTimeout(() => {
      if (this.#leaderTabId === null || this.#leaderTabId === this.#tabId) {
        this.#becomeLeader();
      }
    }, 200);
  }

  #becomeLeader(): void {
    this.#isLeader = true;
    this.#leaderTabId = this.#tabId;
    this.#renewTimer = setInterval(() => this.#broadcast(MSG_RENEW), this.#leaseTtl / 2);
  }

  #checkLease(): void {
    if (!this.#isLeader && this.#leaderTabId !== null) {
      if (Date.now() - this.#leaderLastSeen > this.#leaseTtl) {
        this.#leaderTabId = null;
        this.#tryAcquire();
      }
    }
  }

  #onMessage(msg: CoordinationMessage): void {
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

  #broadcast(type: CoordinationMessage['type']): void {
    this.#channel?.postMessage({ type, tabId: this.#tabId, timestamp: Date.now() } satisfies CoordinationMessage);
  }
}
