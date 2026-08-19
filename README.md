# Context Lens

A VS Code extension that adds a visibility and control layer on top of an AI coding agent's repo context. AI coding tools compress and prioritize files before feeding them to the model, but the process is opaque as you can't see what got included, what got dropped, or why. Context Lens surfaces that decision as a live tree view and lets you override it.

## What it shows

A tree view in its own Activity Bar container ("Context Lens" - "Agent Context"):

- **Token budget bar** — the first row, always visible: tokens used vs. total budget, live.
- **One row per candidate file** — relative path, relevance score (0-100), token count, and a status badge (`Included` / `Excluded` / `Pinned`).
- **Exclusion reasons** — hover any excluded file for why it didn't make it in: `Below relevance threshold`, `Token budget exceeded`, `No task-relevant symbols found`, or `Manually excluded`.
- **Manual overrides** — right-click a file to **Pin to Context** (force-include, bypassing scoring) or **Exclude from Context** (force-drop). Both persist per-workspace via `workspaceState`.
- **Symbol-level drill-down** — for JS/TS files, expand a row to see which specific function or class matched the task, with its own score and line range. Clicking a symbol jumps straight to it.

The list re-scores automatically on file save/create/delete (debounced ~800ms) and whenever you change the task description or an override.

## Running it

```bash
npm install
npm run compile
```

Then press **F5** (or Run → Start Debugging) to launch an Extension Development Host. Open any folder in that window, click the Context Lens icon in the Activity Bar, and run **Context Lens: Set Task Description** (the edit icon in the view's title bar) to describe what the agent is "working on." Files are scored against that text.

## Mock vs. real: the integration boundary

Superbrain's real context engine isn't exposed for this extension to hook into, so v1 ships with a **self-contained mock scoring layer** that makes it fully demoable against any open workspace, with no external dependency.

Everything the mock does lives behind one interface, `IContextEngine` (`src/types.ts`):

```ts
interface IContextEngine {
  computeContext(task: string, overrides: Overrides): Promise<ContextSnapshot>;
}
```

`src/contextEngine.ts` (`MockContextEngine`) is the only implementation today. It:

1. Scans the workspace (`vscode.workspace.findFiles`, respecting `contextLens.excludeGlobs` and `contextLens.maxFiles`).
2. Tokenizes each file and the task description, and scores relevance with TF-IDF (term frequency in the file × inverse document frequency across the scanned set), normalized to 0-100 against the top score in the workspace.
3. Estimates tokens per file as `content.length / 4` — a standard rough approximation, not a real tokenizer.
4. Walks the ranked list applying pins, exclusions, the relevance threshold, and the token budget in order, attaching an exclusion reason at whichever step drops a file.
5. For the highest-scoring JS/TS files, parses each into functions and classes (`src/symbolExtractor.ts`) and scores those symbols individually against the task, so a file row can expand into the specific matches that justify its score.

**This is the entire integration point.** To wire up Superbrain's real context engine, write a second class that implements `IContextEngine` — pulling actual relevance scores, real token counts, and real inclusion/exclusion decisions from Superbrain's internals instead of computing them locally — and swap the one line in `src/extension.ts` that constructs `new MockContextEngine()`. Nothing in `contextTreeProvider.ts`, the commands, or the override persistence needs to change, since they only depend on the `ContextSnapshot` / `ContextItem` shape, not on how it was produced.

## Configuration

| Setting | Default | Meaning |
|---|---|---|
| `contextLens.tokenBudget` | `8000` | Total mock token budget for the context window. |
| `contextLens.relevanceThreshold` | `15` | Minimum score (0-100) to be eligible for inclusion. |
| `contextLens.excludeGlobs` | node_modules, .git, build output, binaries, lockfiles | Never scanned as candidates. |
| `contextLens.maxFiles` | `500` | Cap on files scanned per refresh. |

## Project layout

```
src/
  extension.ts          activation, commands, file watcher, refresh loop
  contextEngine.ts       IContextEngine + MockContextEngine (TF-IDF scoring)
  contextTreeProvider.ts TreeDataProvider rendering budget bar + file rows
  overrideStore.ts       per-workspace persistence for pin/exclude overrides
  types.ts                shared types: ContextItem, ContextSnapshot, IContextEngine
```

## Known limitations (v1)

- Token counts are a character-based estimate, not a real tokenizer.
- Relevance scoring is a local TF-IDF over the open workspace, not the agent's actual reasoning about what it needs.
- Symbol extraction covers JS/TS/JSX/TSX only; other languages score at whole-file granularity.
- Symbol scoring runs on the top-ranked files only (`SYMBOL_MATCH_BUDGET` in `contextEngine.ts`), to keep re-scoring fast on large repos.

## Credits

`src/symbolExtractor.ts` adapts the AST-based function/class extraction from [QuackStack](https://github.com/woustachemax/QuackStack)'s `src/lib/chunker.ts` walking a Babel AST to pull out `FunctionDeclaration`, `ClassDeclaration`, and named `ArrowFunctionExpression` nodes. QuackStack uses this to chunk code for embedding generation; here it's repurposed to identify which symbol inside a file actually matched the task, surfaced as expandable rows under each file.
