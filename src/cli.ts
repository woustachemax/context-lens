#!/usr/bin/env node
import * as path from 'path';
import { computeContext } from './scan';
import { OverrideStore } from './overrides';
import { renderSnapshot } from './render';
import { runApp } from './app';

interface ParsedArgs {
  root: string;
  task: string;
  budget: number;
  threshold: number;
  maxFiles: number;
  print: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const args = argv.slice(2);
  let root: string | undefined;
  let task = '';
  let budget = 8000;
  let threshold = 15;
  let maxFiles = 500;
  let print = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--print') {
      print = true;
    } else if (arg === '--task') {
      task = args[++i] ?? '';
    } else if (arg === '--budget') {
      budget = Number(args[++i]);
    } else if (arg === '--threshold') {
      threshold = Number(args[++i]);
    } else if (arg === '--max-files') {
      maxFiles = Number(args[++i]);
    } else if (!arg.startsWith('--') && !root) {
      root = arg;
    }
  }

  if (!root) {
    console.error('Usage: context-lens-tui <workspace-dir> --task "<description>" [--print] [--budget N] [--threshold N]');
    process.exit(1);
  }

  return { root: path.resolve(root), task, budget, threshold, maxFiles, print };
}

function main(): void {
  const args = parseArgs(process.argv);
  const store = new OverrideStore(args.root);
  const options = { tokenBudget: args.budget, threshold: args.threshold, maxFiles: args.maxFiles };

  if (args.print) {
    const snapshot = computeContext(args.root, args.task, store.get(), options);
    console.log(renderSnapshot(snapshot));
    return;
  }

  runApp(args.root, args.task, options);
}

main();
