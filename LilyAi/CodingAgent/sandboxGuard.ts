import type {McpBridge} from '../../Mcp/types.ts';
import {
  buildBranchSlug,
  extractTextPayload,
  parseBranchName,
  parseCheckpointId,
  pickSchemaKey,
  type CapMeta,
} from './payloadHelpers.ts';
import type {CodingAgentStepEvent, CodingWorkspaceInspection} from './types.ts';

export interface GuardState {
  prepared: boolean;
  mutated: boolean;
  checkpointId?: string;
  branch?: string;
}

type EmitFn = (ev: CodingAgentStepEvent) => void;
const nowIso = () => new Date().toISOString();

export async function inspectSandboxWorkspace(
  mcp: McpBridge,
  serverId: string,
): Promise<CodingWorkspaceInspection> {
  const discovery = await mcp.discoverTools(serverId);
  const toolNames = discovery.capabilities.map((c) => c.name);
  const has = (name: string) => toolNames.includes(name);

  let branch: string | undefined;
  let filesPreview: string | undefined;
  let resumeContext: string | undefined;

  if (has('git_status')) {
    const res = await mcp.invoke(`${serverId}:git_status`, {});
    if (res.ok) branch = parseBranchName(res.output);
  }
  if (has('list_files')) {
    const res = await mcp.invoke(`${serverId}:list_files`, {});
    if (res.ok) filesPreview = extractTextPayload(res.output).slice(0, 3000);
  }
  if (has('get_resume_context')) {
    const res = await mcp.invoke(`${serverId}:get_resume_context`, {});
    if (res.ok) resumeContext = extractTextPayload(res.output).slice(0, 1500);
  }

  return {serverId, discoveredCount: discovery.discoveredCount, branch, filesPreview, resumeContext, toolNames};
}

export async function ensurePreMutationSafeguards(params: {
  mcp: McpBridge;
  serverId: string;
  capsByName: Map<string, CapMeta>;
  objective: string;
  autoCheckpoint: boolean;
  isolateBranch: boolean;
  state: GuardState;
  emit: EmitFn;
}): Promise<void> {
  const {mcp, serverId, capsByName, objective, autoCheckpoint, isolateBranch, state, emit} = params;
  if (state.prepared) return;
  state.prepared = true;

  if (autoCheckpoint && capsByName.has('create_checkpoint')) {
    const labelKey = pickSchemaKey(capsByName.get('create_checkpoint'), ['label', 'name', 'message', 'reason', 'description'], 'label');
    const cpRes = await mcp.invoke(`${serverId}:create_checkpoint`, {[labelKey]: `coding-agent: ${objective.slice(0, 80)}`});
    if (cpRes.ok) {
      state.checkpointId = parseCheckpointId(cpRes.output) ?? 'latest';
      emit({
        type: 'checkpoint',
        timestamp: nowIso(),
        checkpointId: state.checkpointId,
        ok: true,
        message: `Checkpoint created (${state.checkpointId}) before workspace edits.`,
        outputPreview: extractTextPayload(cpRes.output).slice(0, 400),
      });
    } else {
      emit({type: 'checkpoint', timestamp: nowIso(), ok: false, message: `Pre-edit checkpoint warning: ${cpRes.error ?? 'create_checkpoint failed.'}`});
    }
  }

  if (isolateBranch && capsByName.has('git_status')) {
    const statusRes = await mcp.invoke(`${serverId}:git_status`, {});
    const current = statusRes.ok ? parseBranchName(statusRes.output) : undefined;
    if (current) state.branch = current;

    if ((!current || !current.startsWith('agent/')) && capsByName.has('git_branch')) {
      const brCap = capsByName.get('git_branch');
      const props = (brCap?.inputSchema?.properties ?? {}) as Record<string, unknown>;
      const branchKey = pickSchemaKey(brCap, ['branch', 'name', 'branchName', 'ref'], 'branch');
      const targetBranch = buildBranchSlug(objective);
      const args: Record<string, unknown> = {[branchKey]: targetBranch};
      if ('create' in props) args.create = true;
      if ('checkout' in props) args.checkout = true;
      if ('action' in props) args.action = 'create';

      const brRes = await mcp.invoke(`${serverId}:git_branch`, args);
      if (brRes.ok) {
        state.branch = targetBranch;
        emit({type: 'branch', timestamp: nowIso(), branch: targetBranch, ok: true, message: `Switched workspace to isolated branch "${targetBranch}".`});
      } else {
        emit({type: 'branch', timestamp: nowIso(), branch: current, ok: false, message: `Branch switch notice: ${brRes.error ?? 'could not create agent branch.'}`});
      }
    }
  }
}

export function isMainBranchCommitBlocked(toolName: string, state: GuardState, isolateBranch: boolean): string | null {
  if (!isolateBranch || toolName !== 'git_commit') return null;
  const br = (state.branch ?? '').toLowerCase();
  if (br === 'main' || br === 'master' || (br && !br.startsWith('agent/'))) {
    return `Blocked git_commit on protected branch "${state.branch}". Switch to an agent/* branch first.`;
  }
  return null;
}

export async function rollbackSandboxCheckpoint(mcp: McpBridge, serverId: string, checkpointId: string) {
  const cap = mcp.listCapabilities().find((c) => c.serverId === serverId && c.name === 'rollback_checkpoint');
  if (!cap) return {ok: false, error: 'Server does not expose rollback_checkpoint.'};
  const key = pickSchemaKey(cap, ['checkpointId', 'checkpoint_id', 'id', 'label'], 'checkpointId');
  const res = await mcp.invoke(`${serverId}:rollback_checkpoint`, {[key]: checkpointId});
  return res.ok ? {ok: true, output: extractTextPayload(res.output)} : {ok: false, error: res.error ?? 'Rollback failed.'};
}

export async function saveSandboxHandoffNote(mcp: McpBridge, serverId: string, capsByName: Map<string, CapMeta>, note: string) {
  const cap = capsByName.get('save_handoff_note');
  if (!cap) return;
  const key = pickSchemaKey(cap, ['note', 'summary', 'content', 'message', 'text'], 'note');
  await mcp.invoke(`${serverId}:save_handoff_note`, {[key]: note.slice(0, 1800)}).catch(() => undefined);
}
