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
}

export interface UnverifiedDocView extends UnverifiedDoc {
  progress?: RewriteProgress;
}

export interface CreateUnverifiedDocInput {
  title: string;
  originalFilename: string;
  sourceType: DocSourceType;
  pageCount: number | null;
  rawText: string;
  rewrittenText?: string;
  tags?: string[];
  status?: UnverifiedDocStatus;
  errorMessage?: string | null;
}

export interface UpdateUnverifiedDocInput {
  title?: string;
  rewrittenText?: string;
  tags?: string[];
  status?: UnverifiedDocStatus;
  errorMessage?: string | null;
}
