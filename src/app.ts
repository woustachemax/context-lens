import * as blessed from 'blessed';
import { computeContext } from './scan';
import { OverrideStore } from './overrides';
import { ContextItem, ContextSnapshot, ScanOptions } from './types';

type Row = { kind: 'file'; item: ContextItem } | { kind: 'symbol'; item: ContextItem; name: string; score: number };

function statusTag(status: ContextItem['status']): string {
  if (status === 'pinned') return '{magenta-fg}{bold}PINNED  {/bold}{/magenta-fg}';
  if (status === 'included') return '{green-fg}INCLUDED{/green-fg}';
  return '{red-fg}EXCLUDED{/red-fg}';
}

function escapeTags(text: string): string {
  return text.replace(/[{}]/g, (ch) => (ch === '{' ? '{ob}' : '{cb}'));
}

function buildRows(items: ContextItem[], expanded: Set<string>): Row[] {
  const rows: Row[] = [];
  for (const item of items) {
    rows.push({ kind: 'file', item });
    if (expanded.has(item.relativePath) && item.symbolMatches) {
      for (const match of item.symbolMatches) {
        rows.push({ kind: 'symbol', item, name: match.name, score: match.score });
      }
    }
  }
  return rows;
}

function rowLabel(row: Row): string {
  if (row.kind === 'symbol') {
    return `      {yellow-fg}${escapeTags(row.name)}{/yellow-fg} {grey-fg}score ${row.score}{/grey-fg}`;
  }
  const item = row.item;
  const hasSymbols = !!item.symbolMatches && item.symbolMatches.length > 0;
  const marker = hasSymbols ? (item.symbolMatches ? '▸ ' : '  ') : '  ';
  const reason = item.reason ? `  {grey-fg}(${escapeTags(item.reason)}){/grey-fg}` : '';
  return `${marker}${statusTag(item.status)} score ${String(item.score).padStart(3)}  ${String(item.tokens).padStart(5)} tok  ${escapeTags(item.relativePath)}${reason}`;
}

export function runApp(root: string, task: string, options: ScanOptions): void {
  const store = new OverrideStore(root);
  const expanded = new Set<string>();
  let snapshot: ContextSnapshot;
  let rows: Row[] = [];

  const screen = blessed.screen({ smartCSR: true, title: 'Context Lens' });

  const header = blessed.box({
    top: 0,
    left: 0,
    width: '100%',
    height: 3,
    tags: true,
    border: { type: 'line' },
    style: { border: { fg: 'cyan' } },
  });

  const list = blessed.list({
    top: 3,
    left: 0,
    width: '100%',
    height: '100%-6',
    tags: true,
    keys: true,
    vi: true,
    mouse: true,
    border: { type: 'line' },
    style: {
      border: { fg: 'grey' },
      selected: { bg: 'blue', fg: 'white' },
    },
  });

  const footer = blessed.box({
    bottom: 0,
    left: 0,
    width: '100%',
    height: 3,
    tags: true,
    border: { type: 'line' },
    style: { border: { fg: 'grey' } },
    content: ' {bold}up/down{/bold} move  {bold}enter{/bold} expand  {bold}p{/bold} pin  {bold}x{/bold} exclude  {bold}c{/bold} clear  {bold}r{/bold} rescan  {bold}q{/bold} quit',
  });

  screen.append(header);
  screen.append(list);
  screen.append(footer);

  function renderBar(used: number, total: number, width: number): string {
    const ratio = total > 0 ? used / total : 0;
    const filled = Math.max(0, Math.min(width, Math.round(ratio * width)));
    return '#'.repeat(filled) + '-'.repeat(width - filled);
  }

  function refresh(preserveIndex: boolean): void {
    const prevIndex = (list as unknown as { selected: number }).selected ?? 0;
    snapshot = computeContext(root, task, store.get(), options);
    rows = buildRows(snapshot.items, expanded);

    const pct = snapshot.tokenBudget > 0 ? Math.round((snapshot.tokensUsed / snapshot.tokenBudget) * 100) : 0;
    header.setContent(
      ` {bold}Context Lens{/bold}  task: "${escapeTags(task)}"\n` +
        ` Tokens [{cyan-fg}${renderBar(snapshot.tokensUsed, snapshot.tokenBudget, 30)}{/cyan-fg}] ${snapshot.tokensUsed}/${snapshot.tokenBudget} (${pct}%)`,
    );

    list.setItems(rows.map(rowLabel) as unknown as blessed.Widgets.BlessedElement[]);
    if (preserveIndex) {
      list.select(Math.min(prevIndex, Math.max(0, rows.length - 1)));
    }
    screen.render();
  }

  function selectedRow(): Row | undefined {
    const idx = (list as unknown as { selected: number }).selected ?? 0;
    return rows[idx];
  }

  list.on('select', () => {
    const row = selectedRow();
    if (!row || row.kind !== 'file') return;
    if (!row.item.symbolMatches || row.item.symbolMatches.length === 0) return;
    if (expanded.has(row.item.relativePath)) {
      expanded.delete(row.item.relativePath);
    } else {
      expanded.add(row.item.relativePath);
    }
    refresh(true);
  });

  screen.key(['p'], () => {
    const row = selectedRow();
    if (!row) return;
    store.pin(row.item.relativePath);
    refresh(true);
  });

  screen.key(['x'], () => {
    const row = selectedRow();
    if (!row) return;
    store.exclude(row.item.relativePath);
    refresh(true);
  });

  screen.key(['c'], () => {
    const row = selectedRow();
    if (!row) return;
    store.clear(row.item.relativePath);
    refresh(true);
  });

  screen.key(['r'], () => refresh(true));
  screen.key(['q', 'C-c'], () => process.exit(0));

  list.focus();
  refresh(false);
  screen.render();
}
