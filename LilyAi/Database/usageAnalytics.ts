import {createConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import type {ModelUsageEvent} from '../ModelRouter/index.ts';

export type UsageChartPeriod = 'day' | 'week' | 'month' | 'year';

export interface UsageWindowSummary {
  totalTokens: number;
  readTokens: number;
  writtenTokens: number;
  calls: number;
}

export interface UsageChartBucket {
  key: string;
  label: string;
  readTokens: number;
  writtenTokens: number;
  calls: number;
}

export interface UsageSummarySnapshot {
  historySince: string | null;
  windows: {
    lifetime: UsageWindowSummary;
    today: UsageWindowSummary;
    thisWeek: UsageWindowSummary;
    thisMonth: UsageWindowSummary;
    thisYear: UsageWindowSummary;
  };
  series: Record<UsageChartPeriod, UsageChartBucket[]>;
}

function emptyWindow(): UsageWindowSummary {
  return {totalTokens: 0, readTokens: 0, writtenTokens: 0, calls: 0};
}

function addToWindow(win: UsageWindowSummary, row: ModelUsageEvent): void {
  win.readTokens += row.promptTokens;
  win.writtenTokens += row.completionTokens;
  win.totalTokens += row.promptTokens + row.completionTokens;
  win.calls += 1;
}

function startOfUtcWeek(d: Date): Date {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = copy.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diffToMonday);
  return copy;
}

function fillBuckets(
  buckets: Map<string, UsageChartBucket>,
  rows: ModelUsageEvent[],
  keyOf: (row: ModelUsageEvent) => string | null,
): UsageChartBucket[] {
  for (const row of rows) {
    const k = keyOf(row);
    const b = k ? buckets.get(k) : undefined;
    if (b) {
      b.readTokens += row.promptTokens;
      b.writtenTokens += row.completionTokens;
      b.calls += 1;
    }
  }
  return Array.from(buckets.values());
}

function buildDayBuckets(rows: ModelUsageEvent[], now: Date): UsageChartBucket[] {
  const buckets = new Map<string, UsageChartBucket>();
  for (let i = 13; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = dt.toISOString().slice(0, 10);
    buckets.set(key, {key, label: key.slice(5), readTokens: 0, writtenTokens: 0, calls: 0});
  }
  return fillBuckets(buckets, rows, (r) => r.timestamp.slice(0, 10));
}

function buildWeekBuckets(rows: ModelUsageEvent[], now: Date): UsageChartBucket[] {
  const monday = startOfUtcWeek(now);
  const buckets = new Map<string, UsageChartBucket>();
  for (let i = 7; i >= 0; i -= 1) {
    const dt = new Date(monday.getTime() - i * 7 * 86_400_000);
    const key = dt.toISOString().slice(0, 10);
    buckets.set(key, {key, label: key.slice(5), readTokens: 0, writtenTokens: 0, calls: 0});
  }
  return fillBuckets(buckets, rows, (r) => {
    const parsed = new Date(r.timestamp);
    return Number.isNaN(parsed.getTime()) ? null : startOfUtcWeek(parsed).toISOString().slice(0, 10);
  });
}

function buildMonthBuckets(rows: ModelUsageEvent[], now: Date): UsageChartBucket[] {
  const buckets = new Map<string, UsageChartBucket>();
  for (let i = 11; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = dt.toISOString().slice(0, 7);
    buckets.set(key, {key, label: key.slice(2), readTokens: 0, writtenTokens: 0, calls: 0});
  }
  return fillBuckets(buckets, rows, (r) => r.timestamp.slice(0, 7));
}

function buildYearBuckets(rows: ModelUsageEvent[], now: Date): UsageChartBucket[] {
  const buckets = new Map<string, UsageChartBucket>();
  for (let i = 4; i >= 0; i -= 1) {
    const key = String(now.getUTCFullYear() - i);
    buckets.set(key, {key, label: key, readTokens: 0, writtenTokens: 0, calls: 0});
  }
  return fillBuckets(buckets, rows, (r) => r.timestamp.slice(0, 4));
}

export function aggregateUsageRows(
  rows: ModelUsageEvent[],
  now = new Date(),
): UsageSummarySnapshot {
  const todayKey = now.toISOString().slice(0, 10);
  const weekStartIso = startOfUtcWeek(now).toISOString().slice(0, 10);
  const monthKey = now.toISOString().slice(0, 7);
  const yearKey = now.toISOString().slice(0, 4);

  const lifetime = emptyWindow();
  const today = emptyWindow();
  const thisWeek = emptyWindow();
  const thisMonth = emptyWindow();
  const thisYear = emptyWindow();
  let historySince: string | null = null;

  for (const row of rows) {
    if (!historySince || row.timestamp < historySince) {
      historySince = row.timestamp;
    }
    addToWindow(lifetime, row);
    const day = row.timestamp.slice(0, 10);
    if (day === todayKey) addToWindow(today, row);
    if (day >= weekStartIso) addToWindow(thisWeek, row);
    if (row.timestamp.startsWith(monthKey)) addToWindow(thisMonth, row);
    if (row.timestamp.startsWith(yearKey)) addToWindow(thisYear, row);
  }

  return {
    historySince,
    windows: {lifetime, today, thisWeek, thisMonth, thisYear},
    series: {
      day: buildDayBuckets(rows, now),
      week: buildWeekBuckets(rows, now),
      month: buildMonthBuckets(rows, now),
      year: buildYearBuckets(rows, now),
    },
  };
}

export interface UsageLogStore {
  record: (event: ModelUsageEvent) => void;
  hydrate: (rows: ModelUsageEvent[]) => void;
  listRows: () => ModelUsageEvent[];
  getSummary: (now?: Date) => UsageSummarySnapshot;
}

export function createUsageLogStore(options?: {
  persistDir?: string;
  onInsert?: (event: ModelUsageEvent) => void;
}): UsageLogStore {
  const fileStore = options?.persistDir
    ? createConfinedJsonStore<ModelUsageEvent[]>(options.persistDir, 'model-usage.json', () => [])
    : null;
  let rows: ModelUsageEvent[] = fileStore ? fileStore.load() : [];

  return {
    record(event) {
      rows.push(event);
      if (rows.length > 5000) rows = rows.slice(-5000);
      fileStore?.save(rows);
      options?.onInsert?.(event);
    },
    hydrate(incoming) {
      const seen = new Set(rows.map((r) => r.id));
      for (const item of incoming) {
        if (!seen.has(item.id)) {
          rows.push(item);
          seen.add(item.id);
        }
      }
      rows.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      if (rows.length > 5000) rows = rows.slice(-5000);
      fileStore?.save(rows);
    },
    listRows: () => [...rows],
    getSummary: (now) => aggregateUsageRows(rows, now),
  };
}
