export interface ToolContext {
  channel: string;
  senderId: string;
  conversationId: string;
}

export type ToolAccessLevel = 'read' | 'write';
export type ToolSourceKind = 'local' | 'mcp';

export interface ToolDefinition<
  TInput extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
> {
  name: string;
  description: string;
  accessLevel?: ToolAccessLevel;
  source?: ToolSourceKind;
  inputSchema?: Record<string, unknown>;
  execute: (input: TInput, context: ToolContext) => Promise<TOutput>;
}

export interface ToolSummary {
  name: string;
  description: string;
  accessLevel: ToolAccessLevel;
  source: ToolSourceKind;
  inputSchema?: Record<string, unknown>;
}

export interface ToolExecutionResult {
  ok: boolean;
  toolName: string;
  output?: unknown;
  error?: string;
}

export interface ToolRegistry {
  register: (tool: ToolDefinition) => void;
  upsert: (tool: ToolDefinition) => void;
  remove?: (name: string) => boolean;
  list: () => ReadonlyArray<ToolSummary>;
  execute: (
    name: string,
    input: Record<string, unknown>,
    context: ToolContext,
  ) => Promise<ToolExecutionResult>;
}

export type WebSearchProviderName = 'duckduckgo' | 'wikipedia';

export interface WebSearchResultItem {
  title: string;
  url: string;
  snippet: string;
  domain: string;
  source: WebSearchProviderName;
}

export interface WebSearchInput extends Record<string, unknown> {
  query: string;
  maxResults?: number;
}

export interface WebSearchOutput {
  query: string;
  providerUsed: WebSearchProviderName;
  totalResults: number;
  results: WebSearchResultItem[];
  formattedText: string;
}

export interface ExtractedPageContent {
  url: string;
  finalUrl: string;
  title: string;
  description: string;
  headings: string[];
  excerpt: string;
  keySentences: string[];
  wordCount: number;
}

export interface FailedResearchSource {
  url: string;
  reason: string;
}

export interface WebResearchInput extends Record<string, unknown> {
  query?: string;
  urls?: string[];
  maxPages?: number;
  maxFindingsPerPage?: number;
}

export interface WebResearchOutput {
  topic: string;
  queriesUsed: string[];
  summaryPoints: string[];
  sources: ExtractedPageContent[];
  failedSources: FailedResearchSource[];
  formattedText: string;
}
