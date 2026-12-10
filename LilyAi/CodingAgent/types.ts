export type CodingAgentEventType =
  | 'status'
  | 'checkpoint'
  | 'branch'
  | 'tool_start'
  | 'tool_result'
  | 'verify'
  | 'delta'
  | 'error'
  | 'done';

export interface CodingAgentStepEvent {
  type: CodingAgentEventType;
  timestamp: string;
  message: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  ok?: boolean;
  checkpointId?: string;
  branch?: string;
  modelName?: string;
  outputPreview?: string;
}

export interface CodingAgentRunRequest {
  serverId: string;
  objective: string;
  model?: string;
  autoCheckpoint?: boolean;
  isolateBranch?: boolean;
  maxRounds?: number;
}

export interface CodingAgentRunResult {
  ok: boolean;
  serverId: string;
  modelName: string;
  providerId: string;
  checkpointId?: string;
  branch?: string;
  answer: string;
  roundsUsed: number;
  promptTokens: number;
  completionTokens: number;
  error?: string;
}

export interface CodingWorkspaceSummary {
  serverId: string;
  serverName: string;
  endpoint: string;
  transport: string;
  capabilityCount: number;
  hasWriteTools: boolean;
  hasCheckpointTools: boolean;
  hasGitTools: boolean;
  toolNames: string[];
}

export interface CodingWorkspaceInspection {
  serverId: string;
  discoveredCount: number;
  branch?: string;
  filesPreview?: string;
  resumeContext?: string;
  toolNames: string[];
}
