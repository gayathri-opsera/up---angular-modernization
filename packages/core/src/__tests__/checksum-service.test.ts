// WO-013: ChecksumService unit tests
import { describe, it, expect } from 'vitest';
import { ChecksumService } from '../security/checksum-service.js';
import { createQueueItemFixture } from '../types/interfaces.js';

describe('ChecksumService', () => {
  const service = new ChecksumService();

  it('compute() returns a hex string', async () => {
    const item = createQueueItemFixture();
    const hash = await service.compute(item);
    if (service.isAvailable) {
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
    } else {
      expect(hash).toBe('');
    }
  });

  it('compute() is deterministic for identical inputs', async () => {
    const item = createQueueItemFixture();
    const h1 = await service.compute(item);
    const h2 = await service.compute(item);
    expect(h1).toBe(h2);
  });

  it('compute() produces different hashes for different inputs', async () => {
    const a = createQueueItemFixture({ url: 'https://a.example.com' });
    const b = createQueueItemFixture({ url: 'https://b.example.com' });
    if (!service.isAvailable) return;
    expect(await service.compute(a)).not.toBe(await service.compute(b));
  });

  it('verify() returns true for untampered item', async () => {
    const item = createQueueItemFixture();
    const checksum = await service.compute(item);
    const itemWithChecksum = { ...item, checksum };
    expect(await service.verify(itemWithChecksum)).toBe(true);
  });

  it('verify() returns false for tampered item (URL changed)', async () => {
    if (!service.isAvailable) return;
    const item = createQueueItemFixture();
    const checksum = await service.compute(item);
    const tampered = { ...item, url: 'https://evil.com/steal', checksum };
    expect(await service.verify(tampered)).toBe(false);
  });

  it('verify() returns false when checksum is missing', async () => {
    const item = createQueueItemFixture();
    expect(await service.verify(item)).toBe(false);
  });
});
