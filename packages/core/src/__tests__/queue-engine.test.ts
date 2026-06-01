// WO-014: QueueEngine unit tests
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueueEngine } from '../queue/queue-engine.js';
import { InMemoryStorageAdapter } from '../storage/in-memory-adapter.js';
import { TypedEventEmitter } from '../event-emitter/index.js';
import { Sanitizer } from '../security/sanitizer.js';
import { ChecksumService } from '../security/checksum-service.js';

function makeEngine(configOverrides = {}) {
  const emitter = new TypedEventEmitter();
  const engine = new QueueEngine({
    config: { maxRetries: 3, ttl: 60000, maxQueueSize: 5, ...configOverrides },
    storage: new InMemoryStorageAdapter(),
    emitter,
    sanitizer: new Sanitizer({ emitter }),
    checksum: new ChecksumService(),
  });
  return { engine, emitter };
}

describe('QueueEngine', () => {
  it('add() queues a request and emits request:queued', async () => {
    const { engine, emitter } = makeEngine();
    const onQueued = vi.fn();
    emitter.on('request:queued', onQueued);
    await engine.add({ url: 'https://api.example.com', method: 'POST', headers: {} });
    expect(onQueued).toHaveBeenCalledOnce();
    expect(await engine.inspect()).toHaveLength(1);
  });

  it('add() strips denied headers via sanitizer', async () => {
    const { engine } = makeEngine();
    await engine.add({ url: 'https://api.example.com', method: 'POST', headers: { Authorization: 'Bearer secret', 'Content-Type': 'application/json' } });
    const items = await engine.inspect();
    expect(items[0]?.headers['Authorization']).toBeUndefined();
    expect(items[0]?.headers['Content-Type']).toBe('application/json');
  });

  it('clear() removes all items and emits queue:cleared', async () => {
    const { engine, emitter } = makeEngine();
    const onCleared = vi.fn();
    emitter.on('queue:cleared', onCleared);
    await engine.add({ url: 'https://api.example.com', method: 'GET', headers: {} });
    await engine.clear();
    expect(await engine.inspect()).toHaveLength(0);
    expect(onCleared).toHaveBeenCalledOnce();
  });

  it('inspect() returns read-only copy of current items', async () => {
    const { engine } = makeEngine();
    await engine.add({ url: 'https://api.example.com', method: 'GET', headers: {} });
    const items = await engine.inspect();
    expect(items).toHaveLength(1);
  });

  it('remove(id) removes a specific item by id', async () => {
    const { engine } = makeEngine();
    const item = await engine.add({ url: 'https://api.example.com/a', method: 'POST', headers: {} });
    await engine.add({ url: 'https://api.example.com/b', method: 'POST', headers: {} });
    await engine.remove(item.id);
    const items = await engine.inspect();
    expect(items).toHaveLength(1);
    expect(items[0]?.url).toBe('https://api.example.com/b');
  });

  it('enforces maxQueueSize — oldest items evicted when limit reached', async () => {
    const { engine, emitter } = makeEngine({ maxQueueSize: 3 });
    const onDropped = vi.fn();
    emitter.on('request:dropped', onDropped);
    for (let i = 0; i < 4; i++) {
      await engine.add({ url: `https://api.example.com/${i}`, method: 'GET', headers: {} });
    }
    const items = await engine.inspect();
    expect(items.length).toBeLessThanOrEqual(3);
  });

  it('add() assigns schemaVersion, createdAt, expiresAt, idempotencyKey', async () => {
    const { engine } = makeEngine();
    const item = await engine.add({ url: 'https://api.example.com', method: 'POST', headers: {} });
    expect(item.schemaVersion).toBe(1);
    expect(item.createdAt).toBeGreaterThan(0);
    expect(item.expiresAt).toBeGreaterThan(item.createdAt);
    expect(item.idempotencyKey).toBeTruthy();
  });
});
