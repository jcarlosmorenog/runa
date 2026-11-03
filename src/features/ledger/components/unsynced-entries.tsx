import { Fragment } from 'react';

import { useServices } from '@/di';
import { useObservable } from '@/shared/use-observable';
import { ListDivider, Surface } from '@/ui';

import { useEntryActions } from '../hooks/use-entry-actions';
import { EntryRow } from './entry-row';

/** Flow 9 H · Waiting changes: entries not synced yet, as Ledger rows. */
export function UnsyncedEntries() {
  const services = useServices();
  const actions = useEntryActions();
  const entries = useObservable(services.ledger.unsyncedEntries()) ?? [];
  if (entries.length === 0) return null;
  return (
    <Surface padded={false} testID="unsynced-entries">
      {entries.map((entry, index) => (
        <Fragment key={entry.id}>
          {index > 0 && <ListDivider />}
          <EntryRow
            entry={entry}
            onOpen={actions.open}
            onMenu={actions.menu}
            onDuplicate={actions.duplicate}
            onDelete={actions.remove}
          />
        </Fragment>
      ))}
    </Surface>
  );
}
