import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {TurnContext} from '../Context/index.ts';
import {composeResponse} from '../Response/index.ts';
import type {RouteResponse} from '../types.ts';
import {formatMemberlistText, lookupTrainerProfileFromMcp} from './mcpTrainerLookup.ts';
import type {RosterSyncService} from './rosterSyncScheduler.ts';
import type {RosterStore} from './types.ts';

export interface RosterCommandDeps {
  roster?: RosterStore;
  rosterSync?: RosterSyncService;
  mcpSync?: McpSecretSyncer;
  tools?: ToolRegistry;
}

export async function handleRosterAgentCommand(
  ctx: TurnContext,
  deps: RosterCommandDeps,
): Promise<RouteResponse | null> {
  if (!deps.roster) return null;
  const trimmed = ctx.message.text.trim();
  const lower = trimmed.toLowerCase();

  if (lower === '/roster-sync' || lower === 'roster sync') {
    if (ctx.role.id !== 'owner' && ctx.role.id !== 'operator') {
      return composeResponse(ctx, {
        ok: false,
        body: `Role "${ctx.role.id}" cannot run manual roster sync; owner or operator required.`,
        error: 'ROLE_FORBIDDEN',
      });
    }
    if (!deps.rosterSync) {
      return composeResponse(ctx, {ok: false, body: 'Roster sync service is unavailable.', error: 'SYNC_UNAVAILABLE'});
    }
    const report = await deps.rosterSync.syncNow();
    const fallbackNote = report.discordFallbackUsed
      ? ' (Discord bulk intent disabled; passive/MCP mode used)'
      : '';
    return composeResponse(ctx, {
      ok: true,
      body: `Roster sync finished: Discord ${report.discordUpdated}/${report.discordChecked} updated, MCP IGN ${report.mcpUpdated}/${report.mcpChecked} updated${fallbackNote}.`,
      payload: report,
    });
  }

  const linkMatch = trimmed.match(/^\/?link\s+(\S+)(?:\s+(.+))?$/i);
  if (linkMatch) {
    const trainerId = linkMatch[1]?.trim() ?? '';
    const manualIgn = linkMatch[2]?.trim() || undefined;
    try {
      const mcpHit = manualIgn
        ? {found: false, ingameName: null}
        : await lookupTrainerProfileFromMcp({
            mcpSync: deps.mcpSync,
            tools: deps.tools,
            trainerId,
          });
      const guildId =
        typeof ctx.message.metadata?.guildId === 'string'
          ? ctx.message.metadata.guildId
          : null;
      const entry = deps.roster.linkSelf({
        discordUserId: ctx.message.senderId,
        discordUsername: ctx.message.senderName,
        trainerId,
        ingameName: manualIgn ?? mcpHit.ingameName ?? undefined,
        guildId,
        source: mcpHit.found ? 'mcp' : 'command',
      });
      const ignLabel = entry.ingameName ? ` (IGN: ${entry.ingameName})` : ' (IGN will refresh on next MCP sync)';
      return composeResponse(ctx, {
        ok: true,
        body: `Linked ${entry.discordUsername} (${entry.discordUserId}) to Trainer ID ${entry.trainerId}${ignLabel}.`,
        payload: entry,
      });
    } catch (error) {
      return composeResponse(ctx, {
        ok: false,
        body: error instanceof Error ? error.message : 'Unable to link Trainer ID.',
        error: 'ROSTER_LINK_ERROR',
      });
    }
  }

  const rosterMatch = trimmed.match(/^\/?(?:roster|memberlist|member\s+list)(?:\s+(.*))?$/i);
  if (rosterMatch) {
    const query = rosterMatch[1]?.trim() || undefined;
    const entries = deps.roster.searchMembers(query);
    return composeResponse(ctx, {
      ok: true,
      body: formatMemberlistText(entries, query),
      payload: {members: entries, stats: deps.roster.getStats()},
    });
  }

  return null;
}
