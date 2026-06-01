// WO-004: Sample test to verify Vitest infrastructure
import { describe, it, expect } from 'vitest';
import { createQueueItemFixture, CURRENT_SCHEMA_VERSION } from '../types/interfaces.js';

describe('Vitest infrastructure', () => {
  it('runs successfully', () => {
    expect(1 + 1).toBe(2);
  });

  it('creates a valid QueueItem fixture', () => {
    const item = createQueueItemFixture();
    expect(item.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(item.url).toBeTruthy();
    expect(item.method).toBeTruthy();
  });

  it('fixture accepts overrides', () => {
    const item = createQueueItemFixture({ url: 'https://custom.example.com/api', retryCount: 2 });
    expect(item.url).toBe('https://custom.example.com/api');
    expect(item.retryCount).toBe(2);
  });
});
