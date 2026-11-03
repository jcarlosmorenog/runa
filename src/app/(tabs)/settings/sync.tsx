import { SyncBackupScreen } from '@/features/settings';
import { UnsyncedEntries } from '@/features/ledger';

/** Flow 9 H2: Sync & backup (Settings feature) with the waiting entries (Ledger feature). */
export default function SyncBackupRoute() {
  return <SyncBackupScreen waiting={<UnsyncedEntries />} />;
}
