// WO-023: React hook adapter
// Note: react is a peer dependency

import { OfflineQueue } from '@pkg/offline-queue';
import type { OfflineQueueConfig, QueueItem } from '@pkg/offline-queue';

export type { OfflineQueueConfig };

export interface OfflineQueueState {
  readonly queue: OfflineQueue;
  readonly queueLength: number;
  readonly isFlushing: boolean;
  readonly isOnline: boolean;
}

/**
 * useOfflineQueue hook — returns a stable OfflineQueue instance and reactive state.
 *
 * Example:
 *   const { queue, queueLength, isFlushing, isOnline } = useOfflineQueue({ maxRetries: 3 });
 *
 * This file exports a factory function that creates the hook using React primitives
 * passed in — this avoids a hard runtime dependency on React while keeping types correct.
 */
export function createOfflineQueueHook(
  react: {
    useState: <T>(initial: T | (() => T)) => [T, (v: T | ((prev: T) => T)) => void];
    useEffect: (effect: () => (() => void) | void, deps?: unknown[]) => void;
    useRef: <T>(initial: T) => { current: T };
  }
) {
  return function useOfflineQueue(config: OfflineQueueConfig = {}): OfflineQueueState {
    const { useState, useEffect, useRef } = react;
    const queueRef = useRef<OfflineQueue | null>(null);
    if (queueRef.current === null) {
      queueRef.current = new OfflineQueue(config);
    }
    const queue = queueRef.current!;

    const [queueLength, setQueueLength] = useState(0);
    const [isFlushing, setIsFlushing] = useState(false);
    const [isOnline, setIsOnline] = useState(queue.isOnline);

    useEffect(() => {
      const refresh = () => { void queue.inspect().then((items: readonly QueueItem[]) => setQueueLength(items.length)); };

      queue.on('request:queued', refresh);
      queue.on('queue:cleared', refresh);
      queue.on('flush:started', () => { setIsFlushing(true); refresh(); });
      queue.on('flush:completed', () => { setIsFlushing(false); refresh(); });
      queue.on('request:dropped', refresh);

      const onOnline = () => setIsOnline(true);
      const onOffline = () => setIsOnline(false);
      if (typeof window !== 'undefined') {
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
      }

      refresh();

      return () => {
        queue.off('request:queued', refresh);
        queue.off('queue:cleared', refresh);
        queue.off('flush:started', () => setIsFlushing(true));
        queue.off('flush:completed', () => setIsFlushing(false));
        queue.off('request:dropped', refresh);
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', onOnline);
          window.removeEventListener('offline', onOffline);
        }
      };
    }, []);

    return { queue, queueLength, isFlushing, isOnline };
  };
}
