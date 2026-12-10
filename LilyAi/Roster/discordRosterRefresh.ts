import type {DiscordApi} from '../../Discord/index.ts';
import type {RosterStore, RosterSyncReport} from './types.ts';

interface DiscordGuildMemberRaw {
  nick?: string | null;
  user?: {
    id?: string;
    username?: string;
    global_name?: string | null;
    bot?: boolean;
  };
}

function resolveGuildMemberName(member: DiscordGuildMemberRaw): string | null {
  const name =
    member.nick?.trim() ||
    member.user?.global_name?.trim() ||
    member.user?.username?.trim();
  return name || null;
}

function isIntentOrAccessError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /\b(403|50001|50013)\b|missing access|privileged|guild_members|forbidden/i.test(msg);
}

export async function refreshDiscordRosterNames(
  discordApi: DiscordApi,
  roster: RosterStore,
  report: RosterSyncReport,
): Promise<void> {
  if (!discordApi.rest.getConfigStatus().hasBotToken) {
    report.discordFallbackUsed = true;
    report.discordFallbackReason =
      'Discord bot token not configured; using passive chat capture.';
    return;
  }

  const members = roster.listMembers();
  const guildIds = Array.from(
    new Set(members.map((m) => m.guildId).filter((g): g is string => Boolean(g))),
  );
  if (guildIds.length === 0) {
    report.discordFallbackUsed = true;
    report.discordFallbackReason =
      'No guild IDs recorded yet; passive on-message capture active.';
    return;
  }

  const byId = new Map(members.map((m) => [m.discordUserId, m]));
  const now = new Date().toISOString();

  for (const guildId of guildIds) {
    try {
      let after: string | undefined;
      for (let page = 0; page < 5; page += 1) {
        const batch = (await discordApi.guilds.listMembers(guildId, {
          limit: 1000,
          after,
        })) as DiscordGuildMemberRaw[];
        if (!Array.isArray(batch) || batch.length === 0) break;

        for (const gm of batch) {
          const uid = gm.user?.id;
          if (!uid || gm.user?.bot) continue;
          const existing = byId.get(uid);
          if (!existing) continue;
          report.discordChecked += 1;
          const latestName = resolveGuildMemberName(gm);
          if (latestName && latestName !== existing.discordUsername) {
            roster.upsertMember({
              discordUserId: uid,
              discordUsername: latestName,
              guildId,
              lastSyncedAt: now,
            });
            report.discordUpdated += 1;
          } else {
            roster.upsertMember({discordUserId: uid, lastSyncedAt: now});
          }
        }
        if (batch.length < 1000) break;
        after = batch[batch.length - 1]?.user?.id;
        if (!after) break;
      }
    } catch (error) {
      if (isIntentOrAccessError(error)) {
        report.discordFallbackUsed = true;
        report.discordFallbackReason =
          'Server Members Intent disabled or restricted; using passive message capture + MCP sync.';
      } else {
        report.errors.push(
          error instanceof Error ? error.message : 'Discord member sweep failed.',
        );
      }
    }
  }
}
