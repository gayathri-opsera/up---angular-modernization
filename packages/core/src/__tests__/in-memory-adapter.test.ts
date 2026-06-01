// WO-007: InMemoryStorageAdapter unit tests
import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryStorageAdapter } from '../storage/in-memory-adapter.js';
import { createQueueItemFixture } from '../types/interfaces.js';

describe('InMemoryStorageAdapter', () => {
  let adapter: InMemoryStorageAdapter;

  beforeEach(() => { adapter = new InMemoryStorageAdapter(); });

  it('get() returns undefined for missing keys', async () => {
    expect(await adapter.get('nonexistent')).toBeUndefined();
  });

  it('set() stores a value retrievable by get()', async () => {
    await adapter.set('key1', { data: 42 });
    expect(await adapter.get<{ data: number }>('key1')).toEqual({ data: 42 });
  });

  it('remove() deletes a key and get() returns undefined', async () => {
    await adapter.set('key2', 'hello');
    await adapter.remove('key2');
    expect(await adapter.get('key2')).toBeUndefined();
  });

  it('clear() removes all stored items', async () => {
    await adapter.set('a', 1);
    await adapter.set('b', 2);
    await adapter.clear();
    expect(await adapter.get('a')).toBeUndefined();
    expect(await adapter.get('b')).toBeUndefined();
  });

  it('keys() returns all current key names', async () => {
    await adapter.set('x', 1);
    await adapter.set('y', 2);
    const keys = await adapter.keys();
    expect(keys).toContain('x');
    expect(keys).toContain('y');
    expect(keys).toHaveLength(2);
  });

  it('all methods return Promises', () => {
    expect(adapter.get('k')).toBeInstanceOf(Promise);
    expect(adapter.set('k', 1)).toBeInstanceOf(Promise);
    expect(adapter.remove('k')).toBeInstanceOf(Promise);
    expect(adapter.clear()).toBeInstanceOf(Promise);
    expect(adapter.keys()).toBeInstanceOf(Promise);
  });

  it('stores and retrieves QueueItem fixtures', async () => {
    const item = createQueueItemFixture({ id: 'fixture-1' });
    await adapter.set('queue:item:1', item);
    const retrieved = await adapter.get<typeof item>('queue:item:1');
    expect(retrieved).toEqual(item);
  });

  it('storage round-trip: add → inspect → remove', async () => {
    await adapter.set('items', [createQueueItemFixture()]);
    const items = await adapter.get<unknown[]>('items');
    expect(items).toHaveLength(1);
    await adapter.remove('items');
    expect(await adapter.get('items')).toBeUndefined();
  });
});
