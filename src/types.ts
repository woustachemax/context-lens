import * as vscode from 'vscode';

export type ContextStatus = 'included' | 'excluded' | 'pinned';

export interface SymbolMatch {
  name: string;
  score: number;
  lineStart?: number;
  lineEnd?: number;
}

export interface ContextItem {
  uri: vscode.Uri;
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

export interface IContextEngine {
  computeContext(task: string, overrides: Overrides): Promise<ContextSnapshot>;
}
