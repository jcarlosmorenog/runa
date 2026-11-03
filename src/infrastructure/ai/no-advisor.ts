import type { Advice, Advisor } from '@/domain/ports';

/** v1 has no advisor (AI harness: "v1: none or a stub"); v2 plugs Foundation Models in here. */
export class NoAdvisor implements Advisor {
  async advise(): Promise<Advice[]> {
    return [];
  }
}
