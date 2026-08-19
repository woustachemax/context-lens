import * as vscode from 'vscode';
import * as path from 'path';
import { MockContextEngine } from './contextEngine';
import { ContextTreeProvider, TreeNode } from './contextTreeProvider';
import { OverrideStore } from './overrideStore';
import { IContextEngine } from './types';

const TASK_KEY = 'contextLens.task';

export function activate(context: vscode.ExtensionContext): void {
  const overrideStore = new OverrideStore(context.workspaceState);
  const engine: IContextEngine = new MockContextEngine();
  const provider = new ContextTreeProvider();

  const treeView = vscode.window.createTreeView('contextLens.tree', {
    treeDataProvider: provider,
  });
  context.subscriptions.push(treeView);

  let refreshInFlight: Promise<void> | undefined;
  let refreshQueued = false;

  async function refresh(): Promise<void> {
    if (refreshInFlight) {
      refreshQueued = true;
      return;
    }
    refreshInFlight = runRefresh();
    await refreshInFlight;
    refreshInFlight = undefined;
    if (refreshQueued) {
      refreshQueued = false;
      await refresh();
    }
  }

  async function runRefresh(): Promise<void> {
    const task = context.workspaceState.get<string>(TASK_KEY, '');
    if (!task.trim()) {
      provider.setMessage('Set a task description to compute context (Context Lens: Set Task Description).');
      return;
    }
    const snapshot = await engine.computeContext(task, overrideStore.get());
    provider.setSnapshot(snapshot);
  }

  function resolveRelativePath(node: TreeNode | undefined): string | undefined {
    return node && node.kind === 'file' ? node.item.relativePath : undefined;
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('contextLens.refresh', () => refresh()),

    vscode.commands.registerCommand('contextLens.setTask', async () => {
      const current = context.workspaceState.get<string>(TASK_KEY, '');
      const task = await vscode.window.showInputBox({
        title: 'Context Lens: Task Description',
        prompt: "Describe the agent's current task. Files are scored against this text.",
        value: current,
        placeHolder: 'e.g. add password reset flow to the auth module',
      });
      if (task === undefined) return;
      await context.workspaceState.update(TASK_KEY, task);
      await refresh();
    }),

    vscode.commands.registerCommand('contextLens.pin', async (node: TreeNode) => {
      const relativePath = resolveRelativePath(node);
      if (!relativePath) return;
      await overrideStore.pin(relativePath);
      await refresh();
    }),

    vscode.commands.registerCommand('contextLens.exclude', async (node: TreeNode) => {
      const relativePath = resolveRelativePath(node);
      if (!relativePath) return;
      await overrideStore.exclude(relativePath);
      await refresh();
    }),

    vscode.commands.registerCommand('contextLens.clearOverride', async (node: TreeNode) => {
      const relativePath = resolveRelativePath(node);
      if (!relativePath) return;
      await overrideStore.clear(relativePath);
      await refresh();
    }),

    vscode.commands.registerCommand('contextLens.openFile', async (uri: vscode.Uri, line?: number) => {
      const editor = await vscode.window.showTextDocument(uri);
      if (line !== undefined) {
        const position = new vscode.Position(line, 0);
        editor.selection = new vscode.Selection(position, position);
        editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
      }
    }),
  );

  const watcher = vscode.workspace.createFileSystemWatcher('**/*');
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleRefresh = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => refresh(), 800);
  };
  watcher.onDidChange(scheduleRefresh);
  watcher.onDidCreate(scheduleRefresh);
  watcher.onDidDelete(scheduleRefresh);
  context.subscriptions.push(watcher);

  const existingTask = context.workspaceState.get<string>(TASK_KEY, '');
  if (!existingTask && vscode.window.activeTextEditor) {
    const fileName = vscode.window.activeTextEditor.document.fileName;
    const guess = path.basename(fileName, path.extname(fileName)).replace(/[-_]/g, ' ');
    void context.workspaceState.update(TASK_KEY, guess);
  }

  void refresh();
}

export function deactivate(): void {}
