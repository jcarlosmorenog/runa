import type { IdGenerator } from '@/domain/ports';

/** Deterministic ids: `id-0001`, `id-0002`, … */
export class SequentialIds implements IdGenerator {
  private count = 0;

  constructor(private readonly prefix = 'id') {}

  next(): string {
    this.count += 1;
    return `${this.prefix}-${String(this.count).padStart(4, '0')}`;
  }
}
