// WO-012: ReplayValidator unit tests
import { describe, it, expect, vi } from 'vitest';
import { ReplayValidator } from '../security/replay-validator.js';
import { TypedEventEmitter } from '../event-emitter/index.js';
import { createQueueItemFixture } from '../types/interfaces.js';

function makeValidator(opts = {}) {
  const emitter = new TypedEventEmitter();
  const rejected = vi.fn();
  emitter.on('security:rejected', rejected);
  const validator = new ReplayValidator({ emitter, ...opts });
  return { validator, rejected };
}

describe('ReplayValidator', () => {
  it('validates a well-formed QueueItem', () => {
    const { validator } = makeValidator();
    expect(validator.validate(createQueueItemFixture())).toBe(true);
  });

  it('rejects items with missing url', () => {
    const { validator, rejected } = makeValidator();
    const item = createQueueItemFixture({ url: '' });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('rejects items with invalid URL format', () => {
    const { validator, rejected } = makeValidator();
    const item = createQueueItemFixture({ url: 'not-a-url' });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('rejects items with missing method', () => {
    const { validator, rejected } = makeValidator();
    const item = createQueueItemFixture({ method: '' });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('rejects methods not in the allowed set', () => {
    const { validator, rejected } = makeValidator();
    const item = createQueueItemFixture({ method: 'CONNECT' });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('allows GET, POST, PUT, PATCH by default', () => {
    const { validator } = makeValidator();
    for (const method of ['GET', 'POST', 'PUT', 'PATCH']) {
      expect(validator.validate(createQueueItemFixture({ method }))).toBe(true);
    }
  });

  it('respects URL allowlist — rejects non-approved origins', () => {
    const { validator, rejected } = makeValidator({ urlAllowlist: ['https://api.example.com'] });
    const item = createQueueItemFixture({ url: 'https://malicious.com/steal' });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('respects URL allowlist — allows approved origins', () => {
    const { validator } = makeValidator({ urlAllowlist: ['https://api.example.com'] });
    expect(validator.validate(createQueueItemFixture({ url: 'https://api.example.com/data' }))).toBe(true);
  });

  it('rejects schema version 0', () => {
    const { validator, rejected } = makeValidator();
    const item = createQueueItemFixture({ schemaVersion: 0 });
    expect(validator.validate(item)).toBe(false);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('emits security:rejected event with reason', () => {
    const { validator, rejected } = makeValidator();
    validator.validate(createQueueItemFixture({ url: '' }));
    expect(rejected.mock.calls[0]?.[0]).toMatchObject({ reason: expect.any(String) });
  });
});
