import type { Clipboard } from '@/domain/ports';

/** Keeps what was copied. */
export class FakeClipboard implements Clipboard {
  readonly copied: string[] = [];

  async copy(text: string): Promise<void> {
    this.copied.push(text);
  }
}
