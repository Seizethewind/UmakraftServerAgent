import type {NeonConnectionBundle} from './neonClient.ts';

export type ClaimInboundFn = (dedupeKey: string) => Promise<boolean>;

export function createInboundDeduper(
  getBundle: () => NeonConnectionBundle | null,
  maxLocalKeys = 1000,
): ClaimInboundFn {
  const localSeen = new Set<string>();

  return async (rawKey: string): Promise<boolean> => {
    const key = rawKey.trim();
    if (!key) return false;
    if (localSeen.has(key)) return false;

    localSeen.add(key);
    if (localSeen.size > maxLocalKeys) {
      const oldest = localSeen.values().next().value;
      if (oldest) localSeen.delete(oldest);
    }

    const bundle = getBundle();
    if (!bundle) return true;

    try {
      const rows = (await bundle.sql.query(
        'INSERT INTO inbound_dedupe (dedupe_key) VALUES ($1) ON CONFLICT (dedupe_key) DO NOTHING RETURNING dedupe_key',
        [key],
      )) as Array<{dedupe_key?: string}>;
      return Array.isArray(rows) && rows.length > 0;
    } catch {
      return true;
    }
  };
}
