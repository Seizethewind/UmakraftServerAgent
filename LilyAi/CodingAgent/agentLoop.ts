import {getMcpToolAccessLevel, type McpSecretSyncer} from '../../Mcp/index.ts';
import type {McpBridge} from '../../Mcp/types.ts';
import type {PersistenceTracker, UsageLogStore} from '../Database/index.ts';
import {classifyToolOutputsForSelfHeal, GatewayTurnGuard} from '../Gateway/codingErrorClassifier.ts';
import {applyContextBudget, syncTaskSessionAndContext} from '../Gateway/contextBudgeter.ts';
import type {GatewayRuntime} from '../Gateway/gatewayRuntime.ts';
import {buildCodingKnowledgeContext} from '../Gateway/knowledgeContext.ts';
import {dispatchWithRouterFailover} from '../Gateway/streamFailover.ts';
import {resolveRouterPrimaryTarget} from '../Gateway/upstreamAdapter.ts';
import type {KnowledgeStore} from '../Knowledge/knowledgeStore.ts';
import type {MemoryStore, ProjectBlueprintStore} from '../Memory/index.ts';
import type {ModelRouter} from '../ModelRouter/index.ts';
import type {LlmChatMessage, LlmToolDefinition} from '../ModelRouter/toolTypes.ts';
import {extractTextPayload} from './payloadHelpers.ts';
import {buildCodingProjectContext, recordCodingRunOutcome} from './projectMemorySync.ts';
import {
  ensurePreMutationSafeguards,
  inspectSandboxWorkspace,
  isMainBranchCommitBlocked,
  saveSandboxHandoffNote,
  type GuardState,
} from './sandboxGuard.ts';
import type {CodingAgentRunRequest, CodingAgentRunResult, CodingAgentStepEvent} from './types.ts';

export interface CodingAgentDeps {
  mcp: McpBridge;
  mcpSync?: McpSecretSyncer;
  modelRouter: ModelRouter;
  knowledge: KnowledgeStore;
  projectMemory?: ProjectBlueprintStore;
  memory?: MemoryStore;
  persistence?: PersistenceTracker;
  usageLogs?: UsageLogStore;
  gateway?: GatewayRuntime;
}

const nowIso = () => new Date().toISOString();

function buildSystemPrompt(serverName: string, branch?: string, files?: string, kb?: string, resume?: string, projCtx?: string): string {
  return [
    `You are LilyAi Autonomous Coding Agent operating inside MCP workspace "${serverName}".`,
    'Work methodically: inspect files before editing, use targeted patches/writes, verify with workspace check/test tools, and fix failures before concluding.',
    branch ? `Active Git branch: ${branch}` : '',
    projCtx ?? '',
    files ? `Workspace file inventory snapshot:\n${files.slice(0, 1800)}` : '',
    resume ? `Prior handoff context:\n${resume}` : '',
    kb ?? '',
  ].filter(Boolean).join('\n\n');
}

export async function runAutonomousCodingAgent(params: {
  deps: CodingAgentDeps;
  request: CodingAgentRunRequest;
  emit: (event: CodingAgentStepEvent) => void;
  signal?: AbortSignal;
}): Promise<CodingAgentRunResult> {
  const {deps, request, emit, signal} = params;
  const server = deps.mcp.getServer(request.serverId);
  if (!server) throw new Error(`MCP server "${request.serverId}" is not registered.`);

  const autoCheckpoint = request.autoCheckpoint !== false;
  const isolateBranch = request.isolateBranch !== false;
  const resilience = deps.gateway?.resilience;
  const taskSessions = deps.gateway?.taskSessions;
  const maxRounds = Math.min(16, Math.max(2, request.maxRounds ?? resilience?.getConfig().maxToolRounds ?? 8));
  const startMs = Date.now();

  emit({type: 'status', timestamp: nowIso(), message: `Inspecting workspace "${server.name}"...`});
  const inspection = await inspectSandboxWorkspace(deps.mcp, request.serverId);
  if (deps.mcpSync) await deps.mcpSync.syncServer(request.serverId).catch(() => undefined);

  const serverCaps = deps.mcp.listCapabilities().filter((c) => c.serverId === request.serverId && c.name !== 'http');
  if (serverCaps.length === 0) throw new Error(`No MCP tools discovered on "${server.name}".`);

  const capsByName = new Map(serverCaps.map((c) => [c.name, c]));
  const toolDecls: LlmToolDefinition[] = serverCaps.map((c) => ({
    name: c.name,
    description: c.description,
    parameters: c.inputSchema && typeof c.inputSchema === 'object' ? c.inputSchema : {type: 'object', properties: {}},
    accessLevel: getMcpToolAccessLevel(c.name),
  }));
  const allowedNames = new Set(toolDecls.map((t) => t.name));

  const [rag, projCtx] = await Promise.all([
    buildCodingKnowledgeContext({query: request.objective, knowledge: deps.knowledge, persistence: deps.persistence}),
    buildCodingProjectContext({projectId: server.id, query: request.objective, projectMemory: deps.projectMemory, memory: deps.memory, persistence: deps.persistence}),
  ]);
  const basePrompt = buildSystemPrompt(server.name, inspection.branch, inspection.filesPreview, rag.block, inspection.resumeContext, projCtx);
  const guard = new GatewayTurnGuard();
  const guardState: GuardState = {prepared: false, mutated: false, branch: inspection.branch};
  const taskId = `agent-${request.serverId}-${Date.now().toString(36)}`;
  let messages: LlmChatMessage[] = [{role: 'user', content: request.objective}];

  let totalPrompt = 0;
  let totalCompletion = 0;
  let finalModel = resolveRouterPrimaryTarget(deps.modelRouter, request.model).primaryModel || 'auto';
  let finalProviderId = deps.modelRouter.getActiveProviderId();
  let finalAnswer = '';
  let roundsUsed = 0;

  try {
    for (let round = 0; round < maxRounds; round += 1) {
      if (signal?.aborted) throw new Error('Coding agent run aborted by user.');
      roundsUsed = round + 1;

      const selfHeal = classifyToolOutputsForSelfHeal(messages, deps.knowledge);
      let roundSystem = selfHeal.promptHint ? `${basePrompt}\n\n${selfHeal.promptHint}` : basePrompt;
      roundSystem = syncTaskSessionAndContext({taskSessions, keyId: `coding-agent:${request.serverId}`, taskId, systemPrompt: roundSystem, messages, detectedNote: selfHeal.detectedNote});
      messages = applyContextBudget(roundSystem, messages).messages;

      const output = await dispatchWithRouterFailover({
        modelRouter: deps.modelRouter,
        resilience,
        input: {requestedModel: request.model, systemPrompt: roundSystem, messages, tools: toolDecls, stream: true, onDelta: (d) => emit({type: 'delta', timestamp: nowIso(), message: d})},
      });
      totalPrompt += output.promptTokens;
      totalCompletion += output.completionTokens;
      finalModel = output.modelName;
      finalProviderId = output.providerId;

      if (!output.toolCalls?.length) {
        finalAnswer = output.text;
        break;
      }
      const invalid = guard.findInvalidToolFeedback(output.toolCalls, allowedNames);
      if (invalid) {
        if (invalid.fatalReason) { finalAnswer = invalid.fatalReason; break; }
        messages = [...messages, {role: 'assistant', content: output.text, toolCalls: output.toolCalls}, ...invalid.repairMessages];
        continue;
      }
      const loopErr = guard.isDuplicateLoop(output.toolCalls);
      if (loopErr) { finalAnswer = output.text ? `${output.text}\n\n${loopErr}` : loopErr; break; }

      messages = [...messages, {role: 'assistant', content: output.text, toolCalls: output.toolCalls}];
      for (const call of output.toolCalls) {
        if (signal?.aborted) throw new Error('Coding agent run aborted by user.');
        if (getMcpToolAccessLevel(call.name) === 'write') {
          await ensurePreMutationSafeguards({mcp: deps.mcp, serverId: request.serverId, capsByName, objective: request.objective, autoCheckpoint, isolateBranch, state: guardState, emit});
          guardState.mutated = true;
        }
        const commitBlock = isMainBranchCommitBlocked(call.name, guardState, isolateBranch);
        if (commitBlock) {
          emit({type: 'tool_result', timestamp: nowIso(), toolName: call.name, ok: false, message: commitBlock});
          messages.push({role: 'tool', toolCallId: call.id, name: call.name, content: commitBlock});
          continue;
        }
        emit({type: 'tool_start', timestamp: nowIso(), toolName: call.name, toolArgs: call.arguments, message: `Running ${call.name}`});
        let resultText = guard.getCachedToolResult(call.id);
        let ok = true;
        if (resultText === undefined) {
          const res = await deps.mcp.invoke(`${request.serverId}:${call.name}`, call.arguments);
          ok = res.ok;
          resultText = res.ok ? extractTextPayload(res.output) : `ERROR: ${res.error ?? 'Tool execution failed.'}`;
          guard.cacheToolResult(call.id, resultText);
        }
        emit({
          type: call.name === 'verify_workspace' || call.name === 'run_command' ? 'verify' : 'tool_result',
          timestamp: nowIso(),
          toolName: call.name,
          ok,
          message: ok ? `${call.name} completed.` : `${call.name} failed.`,
          outputPreview: resultText.slice(0, 600),
        });
        messages.push({role: 'tool', toolCallId: call.id, name: call.name, content: resultText.slice(0, 6000)});
      }
    }

    if (!finalAnswer) {
      finalAnswer = `Reached ${roundsUsed} tool rounds without a final summary.`;
      await saveSandboxHandoffNote(deps.mcp, request.serverId, capsByName, `Paused after ${roundsUsed} rounds on: ${request.objective}`);
    }
    deps.usageLogs?.record({
      id: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channel: 'gateway', providerId: finalProviderId, modelName: finalModel,
      promptTokens: totalPrompt, completionTokens: totalCompletion,
      latencyMs: Math.max(1, Date.now() - startMs), timestamp: nowIso(),
    });
    recordCodingRunOutcome({
      projectMemory: deps.projectMemory, memory: deps.memory, serverId: request.serverId,
      taskId, objective: request.objective, answer: finalAnswer, branch: guardState.branch,
      checkpointId: guardState.checkpointId, ok: true, mutated: guardState.mutated,
    });
    emit({type: 'done', timestamp: nowIso(), modelName: finalModel, branch: guardState.branch, checkpointId: guardState.checkpointId, ok: true, message: 'Completed.'});
    return {ok: true, serverId: request.serverId, modelName: finalModel, providerId: finalProviderId, checkpointId: guardState.checkpointId, branch: guardState.branch, answer: finalAnswer, roundsUsed, promptTokens: totalPrompt, completionTokens: totalCompletion};
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Coding agent run failed.';
    if (guardState.mutated) await saveSandboxHandoffNote(deps.mcp, request.serverId, capsByName, `Run interrupted (${message}) for objective: ${request.objective}`);
    recordCodingRunOutcome({
      projectMemory: deps.projectMemory, memory: deps.memory, serverId: request.serverId,
      taskId, objective: request.objective, answer: finalAnswer, branch: guardState.branch,
      checkpointId: guardState.checkpointId, ok: false, mutated: guardState.mutated, error: message,
    });
    emit({type: 'error', timestamp: nowIso(), ok: false, message});
    return {ok: false, serverId: request.serverId, modelName: finalModel, providerId: finalProviderId, checkpointId: guardState.checkpointId, branch: guardState.branch, answer: finalAnswer, roundsUsed, promptTokens: totalPrompt, completionTokens: totalCompletion, error: message};
  }
}
