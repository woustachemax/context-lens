export type ContextStatus = 'included' | 'excluded' | 'pinned';

export interface SymbolMatch {
  name: string;
  score: number;
  lineStart?: number;
  lineEnd?: number;
}

export interface ContextItem {
  absPath: string;
  relativePath: string;
  score: number;
  tokens: number;
  status: ContextStatus;
  reason?: string;
  symbolMatches?: SymbolMatch[];
}

export interface ContextSnapshot {
  items: ContextItem[];
  tokenBudget: number;
  tokensUsed: number;
  task: string;
}

export interface Overrides {
  pinned: Set<string>;
  excluded: Set<string>;
}

export interface ScanOptions {
  tokenBudget: number;
  threshold: number;
  maxFiles: number;
}
