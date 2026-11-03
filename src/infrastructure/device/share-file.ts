import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';

import type { ExportFile, FileExporter } from '@/domain/ports';

/** Writes the export to the cache folder (iOS may clear it) and opens the iOS share sheet. */
export class ShareSheetExporter implements FileExporter {
  async share(file: ExportFile): Promise<'shared' | 'cancelled'> {
    const target = new File(Paths.cache, file.name);
    if (target.exists) target.delete();
    target.create();
    target.write(file.content);
    const result = await Share.share({ url: target.uri });
    return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }
}
