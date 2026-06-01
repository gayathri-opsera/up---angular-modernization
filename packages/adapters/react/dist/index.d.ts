import { OfflineQueue } from '@pkg/offline-queue';
import { OfflineQueueConfig } from '@pkg/offline-queue';

/**
 * useOfflineQueue hook — returns a stable OfflineQueue instance and reactive state.
 *
 * Example:
 *   const { queue, queueLength, isFlushing, isOnline } = useOfflineQueue({ maxRetries: 3 });
 *
 * This file exports a factory function that creates the hook using React primitives
 * passed in — this avoids a hard runtime dependency on React while keeping types correct.
 */
export declare function createOfflineQueueHook(react: {
    useState: <T>(initial: T | (() => T)) => [T, (v: T | ((prev: T) => T)) => void];
    useEffect: (effect: () => (() => void) | void, deps?: unknown[]) => void;
    useRef: <T>(initial: T) => {
        current: T;
    };
}): (config?: OfflineQueueConfig) => OfflineQueueState;

export { OfflineQueueConfig }

export declare interface OfflineQueueState {
    readonly queue: OfflineQueue;
    readonly queueLength: number;
    readonly isFlushing: boolean;
    readonly isOnline: boolean;
}

export { }
