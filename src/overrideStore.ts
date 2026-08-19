import * as vscode from 'vscode';
import { Overrides } from './types';

const PINNED_KEY = 'contextLens.pinned';
const EXCLUDED_KEY = 'contextLens.excluded';

export class OverrideStore {
  constructor(private memento: vscode.Memento) {}

  get(): Overrides {
    return {
      pinned: new Set(this.memento.get<string[]>(PINNED_KEY, [])),
      excluded: new Set(this.memento.get<string[]>(EXCLUDED_KEY, [])),
    };
  }

  async pin(relativePath: string): Promise<void> {
    const overrides = this.get();
    overrides.excluded.delete(relativePath);
    overrides.pinned.add(relativePath);
    await this.persist(overrides);
  }

  async exclude(relativePath: string): Promise<void> {
    const overrides = this.get();
    overrides.pinned.delete(relativePath);
    overrides.excluded.add(relativePath);
    await this.persist(overrides);
  }

  async clear(relativePath: string): Promise<void> {
    const overrides = this.get();
    overrides.pinned.delete(relativePath);
    overrides.excluded.delete(relativePath);
    await this.persist(overrides);
  }

  private async persist(overrides: Overrides): Promise<void> {
    await this.memento.update(PINNED_KEY, [...overrides.pinned]);
    await this.memento.update(EXCLUDED_KEY, [...overrides.excluded]);
  }
}
