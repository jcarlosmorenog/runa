/** A file for the iOS share sheet (Flow 9 I Export). */
export type ExportFile = {
  readonly name: string;
  readonly mimeType: string;
  readonly content: string;
};

/** Writes the file where iOS can clear it and opens the share sheet. */
export interface FileExporter {
  share(file: ExportFile): Promise<'shared' | 'cancelled'>;
}
