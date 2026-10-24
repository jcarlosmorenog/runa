import type { Clock } from '@/domain/ports';

export class FakeClock implements Clock {
  constructor(private current = Date.UTC(2026, 9, 5, 18, 0)) {}

  now(): number {
    return this.current;
  }

  advance(ms: number): void {
    this.current += ms;
  }
}
