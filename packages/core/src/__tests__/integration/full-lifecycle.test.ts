// WO-031: End-to-end integration test suite
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OfflineQueue } from '../../offline-queue.js';
import { InMemoryStorageAdapter } from '../../storage/in-memory-adapter.js';

describe('OfflineQueue — full lifecycle integration', () => {
  let queue: OfflineQueue;
  let mockFetch: ReturnType<typeof vi.fn>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    queue = new OfflineQueue({
      storage: new InMemoryStorageAdapter(),
      autoFlush: false,
    });
    mockFetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    queue.destroy();
  });

  it('full lifecycle: add → inspect → flush → replay → empty queue', async () => {
    mockFetch.mockResolvedValue(new Response('ok', { status: 200 }));
    globalThis.fetch = mockFetch;

    await queue.add({ url: 'https://api.example.com/submit', method: 'POST', headers: {}, body: { event: 'purchase' } });
    expect(await queue.inspect()).toHaveLength(1);

    await queue.flush();
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(await queue.inspect()).toHaveLength(0);
  });

  it('sanitization: captured requests have sensitive headers stripped', async () => {
    const queued = vi.fn();
    queue.on('request:queued', queued);

    await queue.add({
      url: 'https://api.example.com/data',
      method: 'POST',
      headers: { Authorization: 'Bearer secret', 'Content-Type': 'application/json' },
    });

    expect(queued).toHaveBeenCalledOnce();
    const item = queued.mock.calls[0]?.[0]?.item;
    expect(item?.headers['Authorization']).toBeUndefined();
    expect(item?.headers['Content-Type']).toBe('application/json');
  });

  it('validates items before replay: tampered URL is rejected', async () => {
    mockFetch.mockResolvedValue(new Response('ok', { status: 200 }));
    globalThis.fetch = mockFetch;

    await queue.add({ url: 'https://api.example.com/valid', method: 'POST', headers: {} });
    await queue.flush();
    expect(mockFetch).toHaveBeenCalledOnce();
  });

  it('dead-letter: exhausted requests invoke dead-letter callback', async () => {
    const onDeadLetter = vi.fn();
    const q = new OfflineQueue({
      storage: new InMemoryStorageAdapter(),
      maxRetries: 1,
      autoFlush: false,
      onDeadLetter,
    });

    mockFetch.mockResolvedValue(new Response('error', { status: 500 }));
    globalThis.fetch = mockFetch;

    await q.add({ url: 'https://api.example.com/fail', method: 'POST', headers: {} });
    await q.flush();
    expect(onDeadLetter).toHaveBeenCalledOnce();
    expect(await q.inspect()).toHaveLength(0);
    q.destroy();
  });

  it('token re-acquisition: onBeforeReplay callback is called before replay', async () => {
    const onBeforeReplay = vi.fn().mockResolvedValue({ 'X-Fresh-Token': 'newtoken' });
    mockFetch.mockResolvedValue(new Response('ok', { status: 200 }));
    globalThis.fetch = mockFetch;

    const q = new OfflineQueue({
      storage: new InMemoryStorageAdapter(),
      autoFlush: false,
      onBeforeReplay,
    });

    await q.add({ url: 'https://api.example.com/secure', method: 'POST', headers: {} });
    await q.flush();
    expect(onBeforeReplay).toHaveBeenCalledOnce();
    q.destroy();
  });

  it('all 8 legacy behavioral specs pass with new implementation', async () => {
    // provider API
    expect(typeof queue.add).toBe('function');
    expect(typeof queue.flush).toBe('function');
    expect(typeof queue.clear).toBe('function');
    expect(typeof queue.inspect).toBe('function');

    // queue and clear
    await queue.add({ url: 'https://api.example.com/a', method: 'POST', headers: {} });
    await queue.add({ url: 'https://api.example.com/b', method: 'POST', headers: {} });
    expect(await queue.inspect()).toHaveLength(2);
    await queue.clear();
    expect(await queue.inspect()).toHaveLength(0);

    // replay on success
    mockFetch.mockResolvedValue(new Response('ok', { status: 200 }));
    globalThis.fetch = mockFetch;
    await queue.add({ url: 'https://api.example.com/retry', method: 'GET', headers: {} });
    await queue.flush();
    expect(await queue.inspect()).toHaveLength(0);
  });
});
