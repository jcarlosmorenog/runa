import type { ExportFile, FileExporter } from '@/domain/ports';

/** Keeps the shared files; answers `next`. */
export class FakeFileExporter implements FileExporter {
  readonly shared: ExportFile[] = [];
  next: 'shared' | 'cancelled' = 'shared';

  async share(file: ExportFile): Promise<'shared' | 'cancelled'> {
    this.shared.push(file);
    return this.next;
  }
}
