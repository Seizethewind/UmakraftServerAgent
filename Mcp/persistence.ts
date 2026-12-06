import fs from 'node:fs';
import path from 'node:path';
import type {McpServerConfig} from './types.ts';

export interface McpServerPersistence {
  load: () => McpServerConfig[];
  save: (servers: McpServerConfig[]) => void;
}

export function createMcpPersistence(persistDir: string): McpServerPersistence {
  const resolvedBase = path.resolve(persistDir);
  const resolvedTarget = path.resolve(resolvedBase, 'mcp-servers.json');

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('MCP persistence path escapes base storage directory.');
  }

  function load(): McpServerConfig[] {
    try {
      if (!fs.existsSync(resolvedTarget)) {
        return [];
      }
      const raw = fs.readFileSync(resolvedTarget, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as McpServerConfig[]) : [];
    } catch {
      return [];
    }
  }

  function save(servers: McpServerConfig[]): void {
    fs.mkdirSync(resolvedBase, {recursive: true});
    fs.writeFileSync(resolvedTarget, JSON.stringify(servers, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  return {load, save};
}
