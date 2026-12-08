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

export interface ModelUsageEvent {
  id: string;
  channel: string;
  providerId: string;
  modelName: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  timestamp: string;
}

export interface LiveMonitorPayload {
  live: {
    working: boolean;
    activeCount: number;
    startedAt: string | null;
    providerId: string;
    modelName: string;
    lastEvent: ModelUsageEvent | null;
  };
  summary: {
    historySince: string | null;
    windows: {
      lifetime: UsageWindowSummary;
      today: UsageWindowSummary;
      thisWeek: UsageWindowSummary;
      thisMonth: UsageWindowSummary;
      thisYear: UsageWindowSummary;
    };
    series: Record<UsageChartPeriod, UsageChartBucket[]>;
  };
  driver: string;
  updatedAt: string;
}
