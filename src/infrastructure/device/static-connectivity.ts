import type { Connectivity, Query } from '@/domain/ports';

/** Connectivity that only changes when told (tests; builds without a backend). */
export class StaticConnectivity implements Connectivity {
  private readonly listeners = new Set<(online: boolean) => void>();
  private readonly query: Query<boolean> = {
    get: async () => this.isOnline,
    observe: (listener) => {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    },
  };

  constructor(private isOnline = true) {}

  online(): Query<boolean> {
    return this.query;
  }

  set(online: boolean): void {
    this.isOnline = online;
    for (const listener of [...this.listeners]) listener(online);
  }
}
