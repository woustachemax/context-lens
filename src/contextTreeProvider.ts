import * as vscode from 'vscode';
import { ContextItem, ContextSnapshot } from './types';

export type TreeNode =
  | { kind: 'message'; text: string }
  | { kind: 'budget'; snapshot: ContextSnapshot }
  | { kind: 'file'; item: ContextItem }
  | { kind: 'symbol'; item: ContextItem; name: string; score: number; lineStart?: number; lineEnd?: number };

const BAR_WIDTH = 20;

function renderBar(used: number, total: number): string {
  const ratio = total > 0 ? used / total : 0;
  const filled = Math.max(0, Math.min(BAR_WIDTH, Math.round(ratio * BAR_WIDTH)));
  return '█'.repeat(filled) + '░'.repeat(BAR_WIDTH - filled);
}

function statusIcon(status: ContextItem['status']): vscode.ThemeIcon {
  if (status === 'pinned') return new vscode.ThemeIcon('pinned', new vscode.ThemeColor('charts.purple'));
  if (status === 'included') return new vscode.ThemeIcon('check', new vscode.ThemeColor('charts.green'));
  return new vscode.ThemeIcon('circle-slash', new vscode.ThemeColor('charts.red'));
}

function statusLabel(status: ContextItem['status']): string {
  if (status === 'pinned') return 'Pinned';
  if (status === 'included') return 'Included';
  return 'Excluded';
}

export class ContextTreeProvider implements vscode.TreeDataProvider<TreeNode> {
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;

  private snapshot: ContextSnapshot | undefined;
  private message: string | undefined = 'Set a task description to compute context.';

  setSnapshot(snapshot: ContextSnapshot): void {
    this.snapshot = snapshot;
    this.message = undefined;
    this.emitter.fire();
  }

  setMessage(text: string): void {
    this.snapshot = undefined;
    this.message = text;
    this.emitter.fire();
  }

  getSnapshot(): ContextSnapshot | undefined {
    return this.snapshot;
  }

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      if (this.message) return [{ kind: 'message', text: this.message }];
      if (!this.snapshot) return [];

      const nodes: TreeNode[] = [{ kind: 'budget', snapshot: this.snapshot }];
      for (const item of this.snapshot.items) nodes.push({ kind: 'file', item });
      return nodes;
    }

    if (element.kind === 'file' && element.item.symbolMatches) {
      return element.item.symbolMatches.map((match) => ({
        kind: 'symbol' as const,
        item: element.item,
        name: match.name,
        score: match.score,
        lineStart: match.lineStart,
        lineEnd: match.lineEnd,
      }));
    }

    return [];
  }

  getTreeItem(node: TreeNode): vscode.TreeItem {
    if (node.kind === 'message') {
      const treeItem = new vscode.TreeItem(node.text, vscode.TreeItemCollapsibleState.None);
      treeItem.iconPath = new vscode.ThemeIcon('info');
      return treeItem;
    }

    if (node.kind === 'budget') {
      const { tokensUsed, tokenBudget, task } = node.snapshot;
      const pct = tokenBudget > 0 ? Math.round((tokensUsed / tokenBudget) * 100) : 0;
      const treeItem = new vscode.TreeItem(
        `${renderBar(tokensUsed, tokenBudget)} ${tokensUsed}/${tokenBudget} tok (${pct}%)`,
        vscode.TreeItemCollapsibleState.None,
      );
      treeItem.iconPath = new vscode.ThemeIcon(pct >= 100 ? 'warning' : 'dashboard');
      treeItem.tooltip = new vscode.MarkdownString(
        `**Task:** ${task}\n\n**Budget:** ${tokensUsed} / ${tokenBudget} tokens (${pct}%)`,
      );
      treeItem.contextValue = 'budget';
      return treeItem;
    }

    if (node.kind === 'symbol') {
      const range = node.lineStart && node.lineEnd ? ` (L${node.lineStart}-${node.lineEnd})` : '';
      const treeItem = new vscode.TreeItem(`${node.name}${range}`, vscode.TreeItemCollapsibleState.None);
      treeItem.description = `symbol match · score ${node.score}`;
      treeItem.iconPath = new vscode.ThemeIcon('symbol-function');
      treeItem.contextValue = 'symbol';
      if (node.lineStart) {
        treeItem.command = {
          command: 'contextLens.openFile',
          title: 'Open File',
          arguments: [node.item.uri, node.lineStart - 1],
        };
      }
      return treeItem;
    }

    const { item } = node;
    const hasSymbols = !!item.symbolMatches && item.symbolMatches.length > 0;
    const treeItem = new vscode.TreeItem(
      item.relativePath,
      hasSymbols ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
    );
    treeItem.description = `${statusLabel(item.status)} · score ${item.score} · ${item.tokens} tok`;

    const tooltipLines = [
      `**${item.relativePath}**`,
      '',
      `- Relevance score: ${item.score}/100`,
      `- Tokens: ${item.tokens}`,
      `- Status: ${statusLabel(item.status)}`,
    ];
    if (item.reason) tooltipLines.push(`- Reason: ${item.reason}`);
    if (hasSymbols) {
      tooltipLines.push(`- Best matching symbol: ${item.symbolMatches![0].name} (score ${item.symbolMatches![0].score})`);
    }
    treeItem.tooltip = new vscode.MarkdownString(tooltipLines.join('\n'));

    treeItem.iconPath = statusIcon(item.status);
    treeItem.resourceUri = item.uri;
    treeItem.contextValue = `file-${item.status}`;
    treeItem.command = {
      command: 'contextLens.openFile',
      title: 'Open File',
      arguments: [item.uri],
    };
    return treeItem;
  }
}
