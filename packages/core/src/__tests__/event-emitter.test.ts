// WO-016: TypedEventEmitter unit tests
import { describe, it, expect, vi } from 'vitest';
import { TypedEventEmitter } from '../event-emitter/index.js';
import { createQueueItemFixture } from '../types/interfaces.js';

describe('TypedEventEmitter', () => {
  it('on() + emit() calls registered handlers', () => {
    const emitter = new TypedEventEmitter();
    const handler = vi.fn();
    emitter.on('queue:cleared', handler);
    emitter.emit('queue:cleared', { count: 3 });
    expect(handler).toHaveBeenCalledWith({ count: 3 });
  });

  it('multiple handlers for same event all receive calls', () => {
    const emitter = new TypedEventEmitter();
    const h1 = vi.fn();
    const h2 = vi.fn();
    emitter.on('queue:cleared', h1);
    emitter.on('queue:cleared', h2);
    emitter.emit('queue:cleared', { count: 1 });
    expect(h1).toHaveBeenCalledOnce();
    expect(h2).toHaveBeenCalledOnce();
  });

  it('off() removes a specific handler', () => {
    const emitter = new TypedEventEmitter();
    const handler = vi.fn();
    emitter.on('queue:cleared', handler);
    emitter.off('queue:cleared', handler);
    emitter.emit('queue:cleared', { count: 0 });
    expect(handler).not.toHaveBeenCalled();
  });

  it('once() handler is called only on first emit then auto-removed', () => {
    const emitter = new TypedEventEmitter();
    const handler = vi.fn();
    emitter.once('queue:cleared', handler);
    emitter.emit('queue:cleared', { count: 1 });
    emitter.emit('queue:cleared', { count: 2 });
    expect(handler).toHaveBeenCalledOnce();
  });

  it('emit() with no handlers does not throw', () => {
    const emitter = new TypedEventEmitter();
    expect(() => emitter.emit('queue:cleared', { count: 0 })).not.toThrow();
  });

  it('removeAllListeners() for specific event clears only that event', () => {
    const emitter = new TypedEventEmitter();
    const h1 = vi.fn();
    const h2 = vi.fn();
    emitter.on('queue:cleared', h1);
    emitter.on('flush:started', h2);
    emitter.removeAllListeners('queue:cleared');
    emitter.emit('queue:cleared', { count: 0 });
    emitter.emit('flush:started', { queueSize: 5 });
    expect(h1).not.toHaveBeenCalled();
    expect(h2).toHaveBeenCalledOnce();
  });

  it('removeAllListeners() with no arg clears all events', () => {
    const emitter = new TypedEventEmitter();
    const h = vi.fn();
    emitter.on('queue:cleared', h);
    emitter.removeAllListeners();
    emitter.emit('queue:cleared', { count: 0 });
    expect(h).not.toHaveBeenCalled();
  });

  it('emits request:queued with correct QueueItem payload', () => {
    const emitter = new TypedEventEmitter();
    const item = createQueueItemFixture();
    const handler = vi.fn();
    emitter.on('request:queued', handler);
    emitter.emit('request:queued', { item });
    expect(handler).toHaveBeenCalledWith({ item });
  });
});
