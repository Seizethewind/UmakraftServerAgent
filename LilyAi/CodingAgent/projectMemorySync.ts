import {searchProjectMemoryHybrid, type PersistenceTracker} from '../Database/index.ts';
import {
  normalizeProjectId,
  scrubMemorySecrets,
  type MemoryStore,
  type ProjectBlueprintStore,
  type ProjectMemoryEntry,
} from '../Memory/index.ts';

export async function buildCodingProjectContext(params: {
  projectId: string;
  query: string;
  projectMemory?: ProjectBlueprintStore;
  memory?: MemoryStore;
  persistence?: PersistenceTracker;
}): Promise<string> {
  const pid = normalizeProjectId(params.projectId);
  const parts: string[] = [];

  const bp = params.projectMemory?.getBlueprint(pid);
  if (bp) {
    const sections = [
      bp.summary ? `Summary: ${bp.summary}` : '',
      bp.stack ? `Stack: ${bp.stack}` : '',
      bp.architecture ? `Architecture: ${bp.architecture}` : '',
      bp.conventions ? `Conventions: ${bp.conventions}` : '',
      bp.keyPaths ? `Key Paths: ${bp.keyPaths}` : '',
    ].filter(Boolean);
    if (sections.length > 0) {
      parts.push(`## Project Blueprint (${bp.title} · v${bp.version})\n${sections.join('\n')}`);
    }
  }

  let entries: ProjectMemoryEntry[] = [];
  if (params.persistence?.bundle) {
    try {
      const res = await searchProjectMemoryHybrid(params.persistence.bundle.db, {
        query: params.query,
        projectId: pid,
        limit: 4,
        pgvectorEnabled: params.persistence.bundle.pgvectorEnabled,
      });
      entries = res.entries;
    } catch {
      entries = [];
    }
  }
  if (entries.length === 0 && params.projectMemory) {
    entries = params.projectMemory.searchMemoryEntries({query: params.query, projectId: pid, limit: 4});
  }
  if (entries.length > 0) {
    const lines = entries.map(
      (e) => `- [${e.category}] ${e.title}: ${e.summary}${e.verifiedOutcome ? ` (Outcome: ${e.verifiedOutcome})` : ''}`,
    );
    parts.push(`## Recent Project Memory (${pid})\n${lines.join('\n')}`);
  }

  const codingFacts = params.memory
    ?.recallFacts(params.query, {categories: ['coding_agent', 'project'], projectId: pid, allowOperator: true})
    .slice(0, 4);
  if (codingFacts && codingFacts.length > 0) {
    parts.push(`## Project & Coding Facts\n${codingFacts.map((f) => `- ${f.key}: ${f.value}`).join('\n')}`);
  }

  return parts.join('\n\n').slice(0, 3200);
}

export function recordCodingRunOutcome(params: {
  projectMemory?: ProjectBlueprintStore;
  memory?: MemoryStore;
  serverId: string;
  taskId: string;
  objective: string;
  answer: string;
  branch?: string;
  checkpointId?: string;
  ok: boolean;
  mutated: boolean;
  error?: string;
}): void {
  const pid = normalizeProjectId(params.serverId);
  const title = scrubMemorySecrets(params.objective).trim().slice(0, 120) || `Coding run on ${pid}`;
  const cleanSummary = scrubMemorySecrets(params.answer || params.error || 'No output recorded.').trim().slice(0, 900);
  const outcome = params.ok
    ? `Verified on branch ${params.branch ?? 'default'}${params.checkpointId ? ` (checkpoint ${params.checkpointId})` : ''}.`
    : `Failed: ${scrubMemorySecrets(params.error ?? 'Interrupted').slice(0, 220)}`;

  params.projectMemory?.addMemoryEntry({
    projectId: pid,
    category: 'coding_agent',
    taskId: params.taskId,
    title,
    summary: cleanSummary,
    decisions: params.branch ? [`Branch: ${params.branch}`] : [],
    verifiedOutcome: outcome,
  });

  params.memory?.rememberFact(`coding_last_${pid}`, `${title} — ${outcome}`, {
    category: 'coding_agent',
    projectId: pid,
    visibility: 'operator',
  });

  if (params.mutated && params.ok && params.projectMemory) {
    params.projectMemory.proposeBlueprintUpdate(pid, {
      reason: `Coding Agent completed "${title}" (${outcome}). Review and update architecture/key paths if needed.`,
      sourceTaskId: params.taskId,
      summary: cleanSummary.slice(0, 450),
    });
  }
}
