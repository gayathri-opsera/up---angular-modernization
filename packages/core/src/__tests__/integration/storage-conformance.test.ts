// WO-032: Storage adapter cross-adapter conformance test suite
import { describe, it, expect, beforeEach } from 'vitest';
import type { StorageAdapter } from '../../types/interfaces.js';
import { InMemoryStorageAdapter } from '../../storage/in-memory-adapter.js';
import { LocalStorageAdapter } from '../../storage/local-storage-adapter.js';
import { SessionStorageAdapter } from '../../storage/session-storage-adapter.js';
import { createQueueItemFixture } from '../../types/interfaces.js';

function conformanceSuite(name: string, factory: () => StorageAdapter) {
  describe(`${name} — StorageAdapter conformance`, () => {
    let adapter: StorageAdapter;
    beforeEach(() => { adapter = factory(); });

    it('get() returns undefined for missing keys', async () => {
      expect(await adapter.get('missing')).toBeUndefined();
    });

    it('set() + get() round-trip', async () => {
      await adapter.set('k1', { value: 42 });
      expect(await adapter.get<{ value: number }>('k1')).toEqual({ value: 42 });
    });

    it('remove() deletes a key', async () => {
      await adapter.set('k2', 'hello');
      await adapter.remove('k2');
      expect(await adapter.get('k2')).toBeUndefined();
    });

    it('clear() removes all items', async () => {
      await adapter.set('a', 1);
      await adapter.set('b', 2);
      await adapter.clear();
      expect(await adapter.get('a')).toBeUndefined();
      expect(await adapter.get('b')).toBeUndefined();
    });

    it('keys() lists all stored keys', async () => {
      await adapter.set('x', 1);
      await adapter.set('y', 2);
      const keys = await adapter.keys();
      expect(keys).toContain('x');
      expect(keys).toContain('y');
    });

    it('stores and retrieves QueueItem fixtures', async () => {
      const item = createQueueItemFixture({ id: 'conformance-test' });
      await adapter.set('item:1', item);
      const retrieved = await adapter.get<typeof item>('item:1');
      expect(retrieved?.id).toBe('conformance-test');
    });
  });
}

conformanceSuite('InMemoryStorageAdapter', () => new InMemoryStorageAdapter());
conformanceSuite('LocalStorageAdapter', () => new LocalStorageAdapter('test.'));
conformanceSuite('SessionStorageAdapter', () => new SessionStorageAdapter('test.'));
