import { OfflineQueue as h } from "@pkg/offline-queue";
class n {
  #t;
  constructor(t = {}) {
    this.#t = new h(t);
  }
  get queue() {
    return this.#t;
  }
  add(t) {
    return this.#t.add(t);
  }
  flush() {
    return this.#t.flush();
  }
  clear() {
    return this.#t.clear();
  }
  inspect() {
    return this.#t.inspect();
  }
  on(t, e) {
    this.#t.on(t, e);
  }
  off(t, e) {
    this.#t.off(t, e);
  }
  patchFetch() {
    this.#t.patchFetch();
  }
  unpatchFetch() {
    this.#t.unpatchFetch();
  }
  ngOnDestroy() {
    this.#t.destroy();
  }
}
const u = "OFFLINE_QUEUE_CONFIG";
export {
  u as OFFLINE_QUEUE_CONFIG,
  n as OfflineQueueService
};
