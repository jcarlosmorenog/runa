import type { RunaDatabase } from './database';
import { changeLog } from './schema';

type ChangeEntity = (typeof changeLog.$inferInsert)['entity'];
type ChangeOp = (typeof changeLog.$inferInsert)['op'];

/** Appends to the outbox. Call inside the same DB transaction as the write (Architecture · Sync 1). */
export function recordChange(
  tx: Pick<RunaDatabase, 'insert'>,
  entity: ChangeEntity,
  entityId: string,
  op: ChangeOp,
  changedAt: number,
): void {
  tx.insert(changeLog).values({ entity, entityId, op, changedAt }).run();
}
