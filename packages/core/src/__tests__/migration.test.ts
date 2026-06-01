// WO-037: Migration unit tests
import { describe, it, expect } from 'vitest';
import { isLegacyFormat, migrateLegacyItems, validateSchemaVersion } from '../storage/migration.js';
import { createQueueItemFixture, CURRENT_SCHEMA_VERSION } from '../types/interfaces.js';

const legacyItems = [
  { url: 'https://api.example.com/submit', method: 'POST', headers: { Authorization: 'Bearer token' }, data: { key: 'value' } },
  { url: 'https://api.example.com/update', method: 'PUT', headers: { 'Content-Type': 'application/json' } },
];

describe('Storage migration', () => {
  it('isLegacyFormat() detects legacy array without schemaVersion', () => {
    expect(isLegacyFormat(legacyItems)).toBe(true);
  });

  it('isLegacyFormat() returns false for current format', () => {
    expect(isLegacyFormat([createQueueItemFixture()])).toBe(false);
  });

  it('isLegacyFormat() returns false for empty array', () => {
    expect(isLegacyFormat([])).toBe(false);
  });

  it('migrateLegacyItems() converts to current schema', () => {
    const migrated = migrateLegacyItems(legacyItems);
    expect(migrated).toHaveLength(2);
    expect(migrated[0]?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated[0]?.url).toBe('https://api.example.com/submit');
  });

  it('migrateLegacyItems() strips sensitive headers', () => {
    const migrated = migrateLegacyItems(legacyItems);
    expect(migrated[0]?.headers['Authorization']).toBeUndefined();
  });

  it('migrateLegacyItems() assigns id, createdAt, expiresAt, maxRetries', () => {
    const migrated = migrateLegacyItems(legacyItems);
    expect(migrated[0]?.id).toBeTruthy();
    expect(migrated[0]?.createdAt).toBeGreaterThan(0);
    expect(migrated[0]?.expiresAt).toBeGreaterThan(migrated[0]?.createdAt ?? 0);
    expect(migrated[0]?.maxRetries).toBe(5);
  });

  it('validateSchemaVersion() returns true for current version', () => {
    expect(validateSchemaVersion(createQueueItemFixture())).toBe(true);
  });

  it('validateSchemaVersion() returns false for unknown future version', () => {
    const futureItem = createQueueItemFixture({ schemaVersion: 999 });
    expect(validateSchemaVersion(futureItem)).toBe(false);
  });
});
