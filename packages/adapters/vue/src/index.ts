// WO-024: Vue composable adapter
// Note: vue is a peer dependency

import { OfflineQueue } from '@pkg/offline-queue';
import type { OfflineQueueConfig, QueueItem } from '@pkg/offline-queue';

export type { OfflineQueueConfig };

/**
 * useOfflineQueue composable — factory approach to avoid hard Vue runtime dependency.
 *
 * Usage with Vue 3:
 *   import { ref, onUnmounted } from 'vue';
 *   import { createOfflineQueueComposable } from '@pkg/offline-queue-vue';
 *   const useOfflineQueue = createOfflineQueueComposable({ ref, onUnmounted });
 *   const { queue, queueLength, isFlushing, isOnline } = useOfflineQueue({ maxRetries: 3 });
 */
export function createOfflineQueueComposable(vue: {
  ref: <T>(value: T) => { value: T };
  onUnmounted: (fn: () => void) => void;
}) {
  return function useOfflineQueue(config: OfflineQueueConfig = {}) {
    const { ref, onUnmounted } = vue;
    const queue = new OfflineQueue(config);

    const queueLength = ref(0);
    const isFlushing = ref(false);
    const isOnline = ref(queue.isOnline);

    const refresh = () => {
      void queue.inspect().then((items: readonly QueueItem[]) => { queueLength.value = items.length; });
    };

    queue.on('request:queued', refresh);
    queue.on('queue:cleared', refresh);
    queue.on('flush:started', () => { isFlushing.value = true; refresh(); });
    queue.on('flush:completed', () => { isFlushing.value = false; refresh(); });

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { isOnline.value = true; });
      window.addEventListener('offline', () => { isOnline.value = false; });
    }

    refresh();

    onUnmounted(() => queue.destroy());

    return { queue, queueLength, isFlushing, isOnline };
  };
}
