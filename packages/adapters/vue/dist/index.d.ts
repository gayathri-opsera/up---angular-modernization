import { OfflineQueue } from '@pkg/offline-queue';
import { OfflineQueueConfig } from '@pkg/offline-queue';

/**
 * useOfflineQueue composable — factory approach to avoid hard Vue runtime dependency.
 *
 * Usage with Vue 3:
 *   import { ref, onUnmounted } from 'vue';
 *   import { createOfflineQueueComposable } from '@pkg/offline-queue-vue';
 *   const useOfflineQueue = createOfflineQueueComposable({ ref, onUnmounted });
 *   const { queue, queueLength, isFlushing, isOnline } = useOfflineQueue({ maxRetries: 3 });
 */
export declare function createOfflineQueueComposable(vue: {
    ref: <T>(value: T) => {
        value: T;
    };
    onUnmounted: (fn: () => void) => void;
}): (config?: OfflineQueueConfig) => {
    queue: OfflineQueue;
    queueLength: {
        value: number;
    };
    isFlushing: {
        value: boolean;
    };
    isOnline: {
        value: boolean;
    };
};

export { OfflineQueueConfig }

export { }
