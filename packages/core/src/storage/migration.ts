// WO-037: Storage format versioning and migration from legacy AngularJS format
import type { QueueItem } from '../types/interfaces.js';
import { CURRENT_SCHEMA_VERSION } from '../types/interfaces.js';

interface LegacyRequestConfig {
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  data?: unknown;
}

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie']);

function stripSensitiveHeaders(headers: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!SENSITIVE_HEADERS.has(k.toLowerCase())) result[k] = v;
  }
  return result;
}

function generateId(): string {
  return `migrated-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function isLegacyFormat(data: unknown): data is LegacyRequestConfig[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    typeof (data[0] as LegacyRequestConfig)?.url === 'string' &&
    !('schemaVersion' in (data[0] as object))
  );
}

export function migrateLegacyItems(legacy: LegacyRequestConfig[]): QueueItem[] {
  const now = Date.now();
  return legacy
    .filter((r): r is Required<Pick<LegacyRequestConfig, 'url' | 'method'>> & LegacyRequestConfig =>
      typeof r.url === 'string' && typeof r.method === 'string',
    )
    .map((r): QueueItem => ({
      id: generateId(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      url: r.url!,
      method: r.method!.toUpperCase(),
      headers: stripSensitiveHeaders(r.headers ?? {}),
      body: r.data,
      createdAt: now,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
      retryCount: 0,
      maxRetries: 5,
    }));
}

export function validateSchemaVersion(item: QueueItem): boolean {
  if (typeof item.schemaVersion !== 'number') return false;
  if (item.schemaVersion > CURRENT_SCHEMA_VERSION) {
    console.warn(`[OfflineQueue] Unknown schema version ${item.schemaVersion} — rejecting for forward compatibility`);
    return false;
  }
  return true;
}
