import type { SyncTransport } from '@/domain/ports';
import { SyncError, type SyncRecord } from '@/domain/sync';

const category = (id: string, updatedAt: number, name = 'Food'): SyncRecord => ({
  entity: 'category',
  id,
  updatedAt,
  deleted: false,
  data: { row: { id, name, updated_at: updatedAt } },
});

const entry = (id: string, amounts: number[]): SyncRecord => ({
  entity: 'transaction',
  id,
  updatedAt: 1,
  deleted: false,
  data: {
    row: { id },
    postings: amounts.map((amount_minor, line) => ({ line, amount_minor, currency: 'MXN' })),
  },
});

/**
 * Architecture · Sync, for every SyncTransport (Supabase RPCs and the in-memory server): pushes
 * are idempotent upserts, last write wins, unbalanced transactions are refused, pulls page by
 * cursor oldest first.
 */
export function describeSyncTransportContract(
  name: string,
  create: () => Promise<{ transport: SyncTransport; fail: (code: SyncError['code']) => void }>,
) {
  describe(`${name} (SyncTransport contract)`, () => {
    test('push then pull everything; the same push twice changes nothing', async () => {
      const { transport } = await create();
      await transport.push([category('a', 1), category('b', 1)]);
      await transport.push([category('a', 1)]);
      const page = await transport.pull(null, 100);
      expect(page.records.map((r) => r.id).sort()).toEqual(['a', 'b']);
      expect(page.hasMore).toBe(false);
      expect(await transport.pull(page.cursor, 100)).toMatchObject({ records: [] });
    });

    test('last write wins; pages follow the cursor', async () => {
      const { transport } = await create();
      await transport.push([category('a', 5, 'New')]);
      await transport.push([category('a', 3, 'Old'), category('b', 1), category('c', 1)]);
      const first = await transport.pull(null, 2);
      expect(first.hasMore).toBe(true);
      const rest = await transport.pull(first.cursor, 2);
      const all = [...first.records, ...rest.records];
      expect(all.find((r) => r.id === 'a')?.data).toMatchObject({ row: { name: 'New' } });
      expect(all.map((r) => r.id).sort()).toEqual(['a', 'b', 'c']);
    });

    test('a transaction that does not balance is refused; the rest goes through', async () => {
      const { transport } = await create();
      const result = await transport.push([entry('ok', [100, -100]), entry('bad', [100, -90])]);
      expect(result.rejected).toEqual([{ entity: 'transaction', id: 'bad', code: 'unbalanced' }]);
      expect((await transport.pull(null, 100)).records.map((r) => r.id)).toEqual(['ok']);
    });

    test('failures throw a SyncError with their code', async () => {
      const { transport, fail } = await create();
      fail('unauthorized');
      await expect(transport.push([category('a', 1)])).rejects.toEqual(
        new SyncError('unauthorized'),
      );
    });
  });
}
