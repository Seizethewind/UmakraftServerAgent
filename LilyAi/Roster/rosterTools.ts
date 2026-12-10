import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import {formatMemberlistText, lookupTrainerProfileFromMcp} from './mcpTrainerLookup.ts';
import type {RosterSyncService} from './rosterSyncScheduler.ts';
import type {RosterStore} from './types.ts';

export interface RosterToolWiringDeps {
  tools: ToolRegistry;
  roster: RosterStore;
  rosterSync: RosterSyncService;
  mcpSync: McpSecretSyncer;
}

const STR_PROP = (description: string) => ({type: 'string', description});

function registerSafe(tools: ToolRegistry, def: Parameters<ToolRegistry['register']>[0]): void {
  if (!tools.list().some((t) => t.name === def.name)) tools.register(def);
}

export function registerRosterAgentTools(deps: RosterToolWiringDeps): void {
  const {tools, roster, rosterSync, mcpSync} = deps;

  registerSafe(tools, {
    name: 'roster_list',
    description:
      'List members in the Member Roster (Discord User Name, Discord User ID, Trainer ID, and In-Game User Name). Use for memberlist requests.',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        linkedOnly: {type: 'boolean', description: 'When true, return only members with a linked Trainer ID.'},
      },
    },
    execute: async (input) => {
      const filter = input.linkedOnly === true ? 'linked' : 'all';
      const members = roster.searchMembers(undefined, filter);
      return {
        stats: roster.getStats(),
        syncReport: roster.getSyncReport(),
        members,
        formattedText: formatMemberlistText(members),
      };
    },
  });

  registerSafe(tools, {
    name: 'roster_lookup',
    description:
      'Find a member in the roster by Discord User Name, Discord User ID, Trainer ID, or In-Game User Name (IGN).',
    accessLevel: 'read',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {query: STR_PROP('Name, Discord ID, Trainer ID, or IGN to search.')},
      required: ['query'],
    },
    execute: async (input) => {
      const q = String(input.query ?? '').trim();
      const members = roster.searchMembers(q);
      return {
        query: q,
        count: members.length,
        members,
        formattedText: formatMemberlistText(members, q),
      };
    },
  });

  registerSafe(tools, {
    name: 'roster_link_self',
    description:
      'Link or update ONLY the current speaker’s own Discord account to their Umamusume Trainer ID and optional IGN.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        trainerId: STR_PROP('The speaker’s persistent Umamusume Trainer ID.'),
        ingameName: STR_PROP('Optional in-game Trainer name (auto-resolved via MCP if omitted).'),
      },
      required: ['trainerId'],
    },
    execute: async (input, ctx) => {
      const trainerId = String(input.trainerId ?? '').trim();
      const manualIgn = typeof input.ingameName === 'string' ? input.ingameName.trim() : undefined;
      const mcpHit = manualIgn
        ? {found: false, ingameName: null}
        : await lookupTrainerProfileFromMcp({mcpSync, tools, trainerId});
      const existing = roster.getMember(ctx.senderId);
      const entry = roster.linkSelf({
        discordUserId: ctx.senderId,
        discordUsername: existing?.discordUsername,
        trainerId,
        ingameName: manualIgn || mcpHit.ingameName || undefined,
        source: mcpHit.found ? 'mcp' : 'chat',
      });
      return {
        entry,
        formattedText: `Linked ${entry.discordUsername} (${entry.discordUserId}) -> Trainer ID ${entry.trainerId}${entry.ingameName ? `, IGN ${entry.ingameName}` : ''}.`,
      };
    },
  });

  registerSafe(tools, {
    name: 'roster_upsert',
    description: 'Owner/operator only: add or update any member entry in the roster.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {
        discordUserId: STR_PROP('Immutable Discord User ID'),
        discordUsername: STR_PROP('Discord display name'),
        trainerId: STR_PROP('Persistent Trainer ID (or empty string to unlink)'),
        ingameName: STR_PROP('In-game Trainer name (IGN)'),
      },
      required: ['discordUserId'],
    },
    execute: async (input) => {
      const trainerId = typeof input.trainerId === 'string' ? input.trainerId.trim() || null : undefined;
      let ingameName = typeof input.ingameName === 'string' ? input.ingameName.trim() || null : undefined;
      if (trainerId && ingameName === undefined) {
        const hit = await lookupTrainerProfileFromMcp({mcpSync, tools, trainerId});
        if (hit.ingameName) ingameName = hit.ingameName;
      }
      const entry = roster.upsertMember({
        discordUserId: String(input.discordUserId ?? ''),
        discordUsername: typeof input.discordUsername === 'string' ? input.discordUsername : undefined,
        trainerId,
        ingameName,
        linkSource: 'admin',
      });
      return {entry, formattedText: `Saved roster entry for ${entry.discordUsername} (${entry.discordUserId}).`};
    },
  });

  registerSafe(tools, {
    name: 'roster_unlink',
    description: 'Owner/operator only: remove a member entry from the roster by Discord User ID.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {
      type: 'object',
      properties: {discordUserId: STR_PROP('Discord User ID to remove')},
      required: ['discordUserId'],
    },
    execute: async (input) => {
      const id = String(input.discordUserId ?? '').trim();
      const removed = roster.removeMember(id);
      return {removed, discordUserId: id, formattedText: removed ? `Removed ${id} from roster.` : `Member ${id} was not found.`};
    },
  });

  registerSafe(tools, {
    name: 'roster_sync_now',
    description: 'Owner/operator only: run an immediate Discord + MCP name refresh across the member roster.',
    accessLevel: 'write',
    source: 'local',
    inputSchema: {type: 'object', properties: {}},
    execute: async () => {
      const report = await rosterSync.syncNow();
      return {
        report,
        formattedText: `Roster sync complete: Discord ${report.discordUpdated}/${report.discordChecked}, MCP IGN ${report.mcpUpdated}/${report.mcpChecked}.`,
      };
    },
  });
}
