import type {McpSecretSyncer} from '../../Mcp/index.ts';
import type {ToolRegistry} from '../../Tools/index.ts';
import type {RosterMemberEntry} from './types.ts';

export interface TrainerLookupResult {
  found: boolean;
  ingameName: string | null;
  sourceTool?: string;
}

const NAME_KEYS = [
  'ingameName',
  'ingame_name',
  'trainerName',
  'trainer_name',
  'name',
  'displayName',
  'display_name',
  'username',
];

function extractNameFromObject(val: unknown, depth = 0): string | null {
  if (!val || typeof val !== 'object' || depth > 3) return null;
  const rec = val as Record<string, unknown>;
  for (const key of NAME_KEYS) {
    const candidate = rec[key];
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  for (const nestedKey of ['result', 'data', 'trainer', 'profile']) {
    if (rec[nestedKey]) {
      const hit = extractNameFromObject(rec[nestedKey], depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

function extractNameFromText(text: string): string | null {
  const match = text.match(
    /(?:^|\n)\s*(?:IGN|In[- ]?Game Name|Trainer Name|Name|Username)\s*[:=]\s*([^\n,|]+)/i,
  );
  if (match?.[1]?.trim()) return match[1].trim();
  const jsonStart = text.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(text.slice(jsonStart));
      return extractNameFromObject(parsed);
    } catch {
      return null;
    }
  }
  return null;
}

export function extractTrainerNameFromOutput(output: unknown): string | null {
  if (!output) return null;
  if (typeof output === 'string') return extractNameFromText(output);
  if (typeof output === 'object') {
    const rec = output as Record<string, unknown>;
    if (typeof rec.formattedText === 'string') {
      const fromText = extractNameFromText(rec.formattedText);
      if (fromText) return fromText;
    }
    return extractNameFromObject(rec);
  }
  return null;
}

export async function lookupTrainerProfileFromMcp(params: {
  mcpSync?: McpSecretSyncer;
  tools?: ToolRegistry;
  trainerId: string;
}): Promise<TrainerLookupResult> {
  const {mcpSync, tools, trainerId} = params;
  if (!tools || !trainerId.trim()) {
    return {found: false, ingameName: null};
  }
  if (mcpSync) {
    await Promise.race([
      mcpSync.ensureSynced().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  }
  const profileTool = tools.list().find((t) => t.name === 'uma_trainer_profile');
  if (!profileTool) {
    return {found: false, ingameName: null};
  }

  const props =
    profileTool.inputSchema &&
    typeof profileTool.inputSchema === 'object' &&
    profileTool.inputSchema.properties &&
    typeof profileTool.inputSchema.properties === 'object'
      ? Object.keys(profileTool.inputSchema.properties as Record<string, unknown>)
      : [];
  const paramKey =
    props.find((k) => /^(trainer_id|trainerId|viewer_id|viewerId|id)$/i.test(k)) ??
    'trainer_id';

  const result = await tools.execute(
    profileTool.name,
    {[paramKey]: trainerId.trim()},
    {channel: 'http', senderId: 'roster-sync', conversationId: 'roster-sync'},
  );
  if (!result.ok) {
    return {found: false, ingameName: null, sourceTool: profileTool.name};
  }
  const ingameName = extractTrainerNameFromOutput(result.output);
  return {
    found: Boolean(ingameName),
    ingameName,
    sourceTool: profileTool.name,
  };
}

export function formatMemberlistText(
  entries: RosterMemberEntry[],
  query?: string,
): string {
  if (entries.length === 0) {
    return query
      ? `No roster members matched "${query}".`
      : 'Member roster is empty right now. Members are saved automatically when talking to me, or via /link <trainerId>.';
  }
  const header = query
    ? `Memberlist matching "${query}" (${entries.length}):`
    : `Memberlist (${entries.length} member${entries.length === 1 ? '' : 's'}):`;
  const lines = entries.slice(0, 35).map((m, idx) => {
    const trainer = m.trainerId ?? 'Unlinked';
    const ign = m.ingameName ?? '—';
    return `${idx + 1}. Discord: ${m.discordUsername} (ID: ${m.discordUserId}) | Trainer ID: ${trainer} | IGN: ${ign}`;
  });
  if (entries.length > 35) {
    lines.push(`...and ${entries.length - 35} more in the web Roster view.`);
  }
  return [header, ...lines].join('\n');
}
