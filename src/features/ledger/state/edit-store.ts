import { create } from 'zustand';

import type { Repeat } from '@/application/schedules';
import type { DayEntry } from '@/domain/ledger';
import { negate } from '@/domain/money';
import type { TimeOfDay } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { amountInputText } from '@/shared/format';

import { type Draft, type DraftFields, EMPTY_DRAFT, draftActions } from './draft';

export type EditableStatus = 'scheduled' | 'pending' | 'cleared' | 'void';

type EditFields = DraftFields & {
  entryId: string | null;
  day: LocalDate | null;
  time: TimeOfDay;
  status: EditableStatus;
  /** Errors show only after a Save attempt (Flow 2 D validation). */
  triedSave: boolean;
  /** Edit & confirm (Flow 4 C): Also update future ones. */
  alsoFuture: boolean;
};

type EditState = Draft &
  EditFields & {
    /** What was loaded, to tell whether anything changed (Save turns on only then). */
    initial: string;
    /** `repeat`: Edit series starts from the series' cadence (Flow 4 F). */
    load(entry: DayEntry, day: LocalDate, time: TimeOfDay, repeat?: Repeat | null): void;
    setDay(day: LocalDate): void;
    setTime(time: TimeOfDay): void;
    setStatus(status: 'pending' | 'cleared'): void;
    trySave(): void;
    setAlsoFuture(on: boolean): void;
  };

const EDITED_FIELDS = [
  'kind',
  'amountText',
  'accountId',
  'category',
  'description',
  'toAccountId',
  'feeOpen',
  'feeText',
  'receivedText',
  'label',
  'installments',
  'repeat',
  'day',
  'time',
  'status',
] as const satisfies readonly (keyof EditFields)[];

/** The fields that count as an edit, in a fixed order. */
export function editSnapshot(s: EditFields): string {
  return JSON.stringify(EDITED_FIELDS.map((key) => s[key]));
}

/** Draft fields for an existing entry: what each Edit sheet field starts with. */
export function draftFromEntry(entry: DayEntry): DraftFields {
  const isMove = entry.toAccount !== null;
  const own = entry.sent ?? entry.amount;
  return {
    ...EMPTY_DRAFT,
    kind: isMove ? 'transfer' : entry.kind === 'income' ? 'income' : 'expense',
    amountText: amountInputText(own.amountMinor < 0 ? negate(own) : own),
    accountId: entry.account.id,
    toAccountId: entry.toAccount?.id ?? null,
    category: isMove ? null : entry.category,
    label: isMove ? entry.category : null,
    description: entry.description,
    feeOpen: entry.fee !== null,
    feeText: entry.fee ? amountInputText(entry.fee) : '',
    receivedText: entry.sent ? amountInputText(entry.amount) : '',
    installments: entry.installments?.months ?? null,
  };
}

/** The Edit sheet's draft (Flow 2 D). Pickers opened with `?draft=edit` write here. */
export const useEditStore = create<EditState>()((set) => ({
  ...EMPTY_DRAFT,
  ...draftActions(set),
  entryId: null,
  day: null,
  time: { hours: 0, minutes: 0 },
  status: 'cleared',
  triedSave: false,
  alsoFuture: false,
  initial: '',
  load: (entry, day, time, repeat = null) => {
    const fields: EditFields = {
      ...draftFromEntry(entry),
      entryId: entry.id,
      day,
      time,
      repeat,
      status: entry.status,
      triedSave: false,
      alsoFuture: false,
    };
    set({ ...fields, initial: editSnapshot(fields) });
  },
  setDay: (day) => set({ day }),
  setTime: (time) => set({ time }),
  setStatus: (status) => set({ status }),
  trySave: () => set({ triedSave: true }),
  setAlsoFuture: (alsoFuture) => set({ alsoFuture }),
}));
