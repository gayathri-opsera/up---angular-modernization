import { OfflineQueue as d } from "@pkg/offline-queue";
function v(i) {
  return function(l = {}) {
    const { ref: u, onUnmounted: f } = i, e = new d(l), s = u(0), t = u(!1), o = u(e.isOnline), n = () => {
      e.inspect().then((r) => {
        s.value = r.length;
      });
    };
    return e.on("request:queued", n), e.on("queue:cleared", n), e.on("flush:started", () => {
      t.value = !0, n();
    }), e.on("flush:completed", () => {
      t.value = !1, n();
    }), typeof window < "u" && (window.addEventListener("online", () => {
      o.value = !0;
    }), window.addEventListener("offline", () => {
      o.value = !1;
    })), n(), f(() => e.destroy()), { queue: e, queueLength: s, isFlushing: t, isOnline: o };
  };
}
export {
  v as createOfflineQueueComposable
};
