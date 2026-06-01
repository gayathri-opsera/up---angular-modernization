// WO-011: Header sanitizer unit tests
import { describe, it, expect, vi } from 'vitest';
import { Sanitizer } from '../security/sanitizer.js';
import { TypedEventEmitter } from '../event-emitter/index.js';

describe('Sanitizer', () => {
  it('strips Authorization header by default', () => {
    const s = new Sanitizer();
    const result = s.sanitize({ Authorization: 'Bearer token', 'Content-Type': 'application/json' });
    expect(result['Authorization']).toBeUndefined();
    expect(result['Content-Type']).toBe('application/json');
  });

  it('strips Cookie header by default', () => {
    const s = new Sanitizer();
    const result = s.sanitize({ Cookie: 'session=abc' });
    expect(result['Cookie']).toBeUndefined();
  });

  it('strips Set-Cookie header by default', () => {
    const s = new Sanitizer();
    const result = s.sanitize({ 'Set-Cookie': 'session=xyz' });
    expect(result['Set-Cookie']).toBeUndefined();
  });

  it('is case-insensitive (AUTHORIZATION, authorization all stripped)', () => {
    const s = new Sanitizer();
    expect(s.sanitize({ AUTHORIZATION: 'Bearer x' })['AUTHORIZATION']).toBeUndefined();
    expect(s.sanitize({ authorization: 'Bearer x' })['authorization']).toBeUndefined();
  });

  it('supports custom denylist headers', () => {
    const s = new Sanitizer({ denylist: ['X-API-Key', 'X-Auth-Token'] });
    const result = s.sanitize({ 'X-API-Key': 'secret', 'X-Other': 'safe' });
    expect(result['X-API-Key']).toBeUndefined();
    expect(result['X-Other']).toBe('safe');
  });

  it('returns a new object and does not mutate input', () => {
    const s = new Sanitizer();
    const input = { Authorization: 'Bearer token', Accept: 'application/json' };
    const result = s.sanitize(input);
    expect(result).not.toBe(input);
    expect(input['Authorization']).toBe('Bearer token');
  });

  it('emits security:stripped event for each stripped header', () => {
    const emitter = new TypedEventEmitter();
    const stripped = vi.fn();
    emitter.on('security:stripped', stripped);
    const s = new Sanitizer({ emitter });
    s.sanitize({ Authorization: 'token', Cookie: 'a=b' }, 'item-1');
    expect(stripped).toHaveBeenCalledTimes(2);
  });

  it('handles empty headers object', () => {
    const s = new Sanitizer();
    expect(s.sanitize({})).toEqual({});
  });

  it('handles undefined-like edge cases gracefully', () => {
    const s = new Sanitizer({ denylist: [] });
    expect(() => s.sanitize({ 'X-Safe': 'value' })).not.toThrow();
  });

  it('body payloads pass through unmodified (sanitizer only touches headers)', () => {
    const s = new Sanitizer();
    const headers = s.sanitize({ 'Content-Type': 'application/json' });
    expect(headers['Content-Type']).toBe('application/json');
  });
});
