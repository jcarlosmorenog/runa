/**
 * In-process signal that the database changed. Every repository write notifies after it commits;
 * live queries re-run on it. Driver-agnostic, so it works the same on expo-sqlite and in Jest.
 */
export class ChangeFeed {
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
