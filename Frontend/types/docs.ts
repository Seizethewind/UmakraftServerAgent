export type DocSourceType = 'pdf' | 'txt' | 'md';

export type UnverifiedDocStatus =
  | 'pending'
  | 'rewriting'
  | 'ready'
  | 'failed';

export interface RewriteProgress {
  completed: number;
  total: number;
}

export interface UnverifiedDoc {
  id: string;
  title: string;
  originalFilename: string;
  sourceType: DocSourceType;
  pageCount: number | null;
  rawText: string;
  rewrittenText: string;
  tags: string[];
  status: UnverifiedDocStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  progress?: RewriteProgress;
}

export type UnverifiedDocSummary = Omit<UnverifiedDoc, 'rawText' | 'rewrittenText'>;

export interface UnverifiedDocsStats {
  total: number;
  rewriting: number;
  ready: number;
  failed: number;
  persisted: boolean;
}

export interface KnowledgeDocItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  source: string;
  updatedAt: string;
}
