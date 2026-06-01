import { OfflineQueue as O } from "@pkg/offline-queue";
function L(r) {
  return function(l = {}) {
    const { useState: u, useEffect: d, useRef: c } = r, o = c(null);
    o.current === null && (o.current = new O(l));
    const e = o.current, [w, a] = u(0), [h, t] = u(!1), [p, f] = u(e.isOnline);
    return d(() => {
      const n = () => {
        e.inspect().then((q) => a(q.length));
      };
      e.on("request:queued", n), e.on("queue:cleared", n), e.on("flush:started", () => {
        t(!0), n();
      }), e.on("flush:completed", () => {
        t(!1), n();
      }), e.on("request:dropped", n);
      const s = () => f(!0), i = () => f(!1);
      return typeof window < "u" && (window.addEventListener("online", s), window.addEventListener("offline", i)), n(), () => {
        e.off("request:queued", n), e.off("queue:cleared", n), e.off("flush:started", () => t(!0)), e.off("flush:completed", () => t(!1)), e.off("request:dropped", n), typeof window < "u" && (window.removeEventListener("online", s), window.removeEventListener("offline", i));
      };
    }, []), { queue: e, queueLength: w, isFlushing: h, isOnline: p };
  };
}
export {
  L as createOfflineQueueHook
};
