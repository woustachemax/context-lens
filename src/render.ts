import { ContextItem, ContextSnapshot } from './types';

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';
const CYAN = '\x1b[36m';

function statusColor(status: ContextItem['status']): string {
  if (status === 'pinned') return MAGENTA;
  if (status === 'included') return GREEN;
  return RED;
}

function statusLabel(status: ContextItem['status']): string {
  if (status === 'pinned') return 'PINNED';
  if (status === 'included') return 'INCLUDED';
  return 'EXCLUDED';
}

function renderBar(used: number, total: number, width: number): string {
  const ratio = total > 0 ? used / total : 0;
  const filled = Math.max(0, Math.min(width, Math.round(ratio * width)));
  return '#'.repeat(filled) + '-'.repeat(width - filled);
}

export function renderSnapshot(snapshot: ContextSnapshot): string {
  const lines: string[] = [];
  const pct = snapshot.tokenBudget > 0 ? Math.round((snapshot.tokensUsed / snapshot.tokenBudget) * 100) : 0;

  lines.push(`${BOLD}Context Lens${RESET} ${DIM}· task: "${snapshot.task}"${RESET}`);
  lines.push(
    `Tokens [${CYAN}${renderBar(snapshot.tokensUsed, snapshot.tokenBudget, 30)}${RESET}] ${snapshot.tokensUsed}/${snapshot.tokenBudget} (${pct}%)`,
  );
  lines.push('');

  for (const item of snapshot.items) {
    const color = statusColor(item.status);
    const label = statusLabel(item.status).padEnd(8);
    lines.push(
      `${color}${label}${RESET} score ${String(item.score).padStart(3)}  ${item.tokens.toString().padStart(5)} tok  ${item.relativePath}`,
    );
    if (item.reason) {
      lines.push(`${DIM}           reason: ${item.reason}${RESET}`);
    }
    if (item.symbolMatches && item.symbolMatches.length > 0) {
      for (const match of item.symbolMatches) {
        const range = match.lineStart && match.lineEnd ? ` (L${match.lineStart}-${match.lineEnd})` : '';
        lines.push(`${DIM}           ${YELLOW}${match.name}${RESET}${DIM}${range} score ${match.score}${RESET}`);
      }
    }
  }

  return lines.join('\n');
}
