import * as fs from 'fs';
import * as path from 'path';
import { Overrides } from './types';

const FILE_NAME = '.context-lens-overrides.json';

interface StoredOverrides {
  pinned: string[];
  excluded: string[];
}

export class OverrideStore {
  private filePath: string;

  constructor(workspaceRoot: string) {
    this.filePath = path.join(workspaceRoot, FILE_NAME);
  }

  get(): Overrides {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed: StoredOverrides = JSON.parse(raw);
      return {
        pinned: new Set(parsed.pinned ?? []),
        excluded: new Set(parsed.excluded ?? []),
      };
    } catch {
      return { pinned: new Set(), excluded: new Set() };
    }
  }

  pin(relativePath: string): void {
    const overrides = this.get();
    overrides.excluded.delete(relativePath);
    overrides.pinned.add(relativePath);
    this.persist(overrides);
  }

  exclude(relativePath: string): void {
    const overrides = this.get();
    overrides.pinned.delete(relativePath);
    overrides.excluded.add(relativePath);
    this.persist(overrides);
  }

  clear(relativePath: string): void {
    const overrides = this.get();
    overrides.pinned.delete(relativePath);
    overrides.excluded.delete(relativePath);
    this.persist(overrides);
  }

  private persist(overrides: Overrides): void {
    const data: StoredOverrides = {
      pinned: [...overrides.pinned],
      excluded: [...overrides.excluded],
    };
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2));
  }
}
