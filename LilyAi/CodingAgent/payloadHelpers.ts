import {formatMcpOutput} from '../../Mcp/multiServerSync.ts';
import type {McpCapability} from '../../Mcp/types.ts';

export type CapMeta = Pick<McpCapability, 'serverId' | 'name' | 'description' | 'inputSchema'>;

export function extractTextPayload(raw: unknown): string {
  const formatted = formatMcpOutput('mcp', raw);
  if (typeof formatted === 'string') return formatted;
  if (formatted && typeof formatted === 'object') {
    const rec = formatted as {formattedText?: unknown; result?: unknown};
    if (typeof rec.formattedText === 'string') return rec.formattedText;
    try {
      return JSON.stringify(rec.result ?? formatted);
    } catch {
      return String(formatted);
    }
  }
  return String(formatted ?? '');
}

function tryParseJsonText(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function pickSchemaKey(
  cap: CapMeta | undefined,
  candidates: string[],
  fallback: string,
): string {
  const props = cap?.inputSchema?.properties as Record<string, unknown> | undefined;
  if (props) {
    const found = candidates.find((k) => k in props);
    if (found) return found;
  }
  return fallback;
}

export function parseCheckpointId(raw: unknown): string | undefined {
  const text = extractTextPayload(raw);
  const obj = tryParseJsonText(text);
  const direct = obj?.checkpointId ?? obj?.checkpoint_id ?? obj?.id;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const match = /(?:checkpoint(?:_id|Id)?|id)\s*[:=]\s*["']?([a-zA-Z0-9._-]{3,64})/i.exec(text);
  return match?.[1];
}

export function parseBranchName(raw: unknown): string | undefined {
  const text = extractTextPayload(raw);
  const obj = tryParseJsonText(text);
  const direct = obj?.branch ?? obj?.currentBranch ?? obj?.current ?? obj?.head;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const match = /(?:on branch|current branch|branch)\s*[:\s]+["']?([a-zA-Z0-9._/-]+)/i.exec(text);
  return match?.[1];
}

export function buildBranchSlug(objective: string): string {
  const clean = objective
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `agent/${clean || 'task'}-${Date.now().toString(36).slice(-4)}`;
}
