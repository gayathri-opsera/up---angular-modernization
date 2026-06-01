class r {
  #e = /* @__PURE__ */ new Map();
  async get(e) {
    return this.#e.get(e);
  }
  async set(e, s) {
    this.#e.set(e, s);
  }
  async remove(e) {
    this.#e.delete(e);
  }
  async clear() {
    this.#e.clear();
  }
  async keys() {
    return Array.from(this.#e.keys());
  }
}
export {
  r as InMemoryStorageAdapter
};
