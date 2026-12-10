import type {DiscordApi} from '../../Discord/index.ts';
import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import {refreshDiscordRosterNames} from './discordRosterRefresh.ts';
import {lookupTrainerProfileFromMcp} from './mcpTrainerLookup.ts';
import type {RosterStore, RosterSyncReport} from './types.ts';

export const ROSTER_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface RosterSyncServiceDeps {
  roster: RosterStore;
  discordApi: DiscordApi;
  mcpSync: McpSecretSyncer;
  tools: ToolRegistry;
  intervalMs?: number;
}

export interface RosterSyncService {
  syncNow: () => Promise<RosterSyncReport>;
  start: () => void;
  stop: () => void;
  getStatus: () => RosterSyncReport;
}

export function createRosterSyncService(
  deps: RosterSyncServiceDeps,
): RosterSyncService {
  const intervalMs = deps.intervalMs ?? ROSTER_SYNC_INTERVAL_MS;
  let timer: ReturnType<typeof setInterval> | null = null;
  let bootTimeout: ReturnType<typeof setTimeout> | null = null;
  let activeRun: Promise<RosterSyncReport> | null = null;

  async function refreshMcpTrainerNames(report: RosterSyncReport): Promise<void> {
    const linked = deps.roster.listMembers().filter((m) => Boolean(m.trainerId));
    const now = new Date().toISOString();
    for (const entry of linked) {
      if (!entry.trainerId) continue;
      report.mcpChecked += 1;
      try {
        const lookup = await lookupTrainerProfileFromMcp({
          mcpSync: deps.mcpSync,
          tools: deps.tools,
          trainerId: entry.trainerId,
        });
        if (lookup.found && lookup.ingameName && lookup.ingameName !== entry.ingameName) {
          deps.roster.upsertMember({
            discordUserId: entry.discordUserId,
            ingameName: lookup.ingameName,
            lastSyncedAt: now,
          });
          report.mcpUpdated += 1;
        } else if (lookup.found) {
          deps.roster.upsertMember({discordUserId: entry.discordUserId, lastSyncedAt: now});
        }
      } catch (error) {
        report.errors.push(
          error instanceof Error ? error.message : `MCP sync failed for ${entry.trainerId}`,
        );
      }
    }
  }

  async function runSync(): Promise<RosterSyncReport> {
    const report: RosterSyncReport = {
      lastRunAt: new Date().toISOString(),
      nextRunAt: new Date(Date.now() + intervalMs).toISOString(),
      running: true,
      discordChecked: 0,
      discordUpdated: 0,
      discordFallbackUsed: false,
      mcpChecked: 0,
      mcpUpdated: 0,
      errors: [],
    };
    deps.roster.setSyncReport(report);

    await refreshDiscordRosterNames(deps.discordApi, deps.roster, report);
    await refreshMcpTrainerNames(report);

    report.running = false;
    report.lastRunAt = new Date().toISOString();
    report.nextRunAt = new Date(Date.now() + intervalMs).toISOString();
    deps.roster.setSyncReport(report);
    return report;
  }

  function syncNow(): Promise<RosterSyncReport> {
    if (activeRun) return activeRun;
    activeRun = runSync().finally(() => {
      activeRun = null;
    });
    return activeRun;
  }

  function start(): void {
    if (timer) return;
    const lastRunAt = deps.roster.getSyncReport().lastRunAt;
    const lastMs = lastRunAt ? Date.parse(lastRunAt) : 0;
    const isStale = !lastMs || Number.isNaN(lastMs) || Date.now() - lastMs >= intervalMs;

    if (isStale) {
      bootTimeout = setTimeout(() => {
        void syncNow();
      }, 5000);
      bootTimeout.unref?.();
    }
    timer = setInterval(() => {
      void syncNow();
    }, intervalMs);
    timer.unref?.();
  }

  function stop(): void {
    if (bootTimeout) {
      clearTimeout(bootTimeout);
      bootTimeout = null;
    }
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    syncNow,
    start,
    stop,
    getStatus: () => ({...deps.roster.getSyncReport(), running: Boolean(activeRun)}),
  };
}
