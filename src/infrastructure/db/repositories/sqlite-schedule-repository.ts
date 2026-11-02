import { and, asc, eq, isNull } from 'drizzle-orm';

import type { Clock, ScheduleReader, ScheduleWriter } from '@/domain/ports';
import {
  type Recurrence,
  type Schedule,
  type ScheduleTemplate,
  type SeriesEnd,
  nextDateOf,
  occurrence,
} from '@/domain/schedules';
import { localDate } from '@/domain/time';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { schedules } from '../schema';

type ScheduleRow = typeof schedules.$inferSelect;

const RRULE_UNIT = { days: 'DAILY', weeks: 'WEEKLY', months: 'MONTHLY' } as const;
const UNIT_OF = { DAILY: 'days', WEEKLY: 'weeks', MONTHLY: 'months' } as const;

function toRecurrence(row: ScheduleRow): Recurrence {
  if (row.frequency !== 'custom') return { frequency: row.frequency };
  const match = /FREQ=(DAILY|WEEKLY|MONTHLY);INTERVAL=(\d+)/.exec(row.rrule ?? '');
  const freq = (match?.[1] ?? 'MONTHLY') as keyof typeof UNIT_OF;
  return { frequency: 'custom', every: Number(match?.[2] ?? 1), unit: UNIT_OF[freq] };
}

function toEnd(row: ScheduleRow): SeriesEnd {
  if (row.occurrencesLeft !== null) return { kind: 'after', times: row.occurrencesLeft };
  if (row.endDate) return { kind: 'on', date: localDate(row.endDate) };
  return { kind: 'never' };
}

export function toSchedule(row: ScheduleRow): Schedule {
  return {
    id: row.id,
    recurrence: toRecurrence(row),
    startOn: localDate(row.startOn ?? row.nextDate),
    end: toEnd(row),
    amountVaries: row.amountVaries,
    template: JSON.parse(row.template) as ScheduleTemplate,
    nextIndex: row.nextIndex,
    loanAccountId: row.loanAccountId,
  };
}

export class SqliteScheduleRepository implements ScheduleReader, ScheduleWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async getSchedule(id: string): Promise<Schedule | null> {
    const row = this.db
      .select()
      .from(schedules)
      .where(and(eq(schedules.id, id), isNull(schedules.deletedAt)))
      .get();
    return row ? toSchedule(row) : null;
  }

  async listSchedules(): Promise<Schedule[]> {
    return this.db
      .select()
      .from(schedules)
      .where(isNull(schedules.deletedAt))
      .orderBy(asc(schedules.createdAt), asc(schedules.id))
      .all()
      .map(toSchedule);
  }

  async saveSchedule(schedule: Schedule): Promise<void> {
    const now = this.clock.now();
    const { recurrence, end } = schedule;
    const fields = {
      frequency: recurrence.frequency,
      rrule:
        recurrence.frequency === 'custom'
          ? `FREQ=${RRULE_UNIT[recurrence.unit]};INTERVAL=${recurrence.every}`
          : null,
      amountVaries: schedule.amountVaries,
      loanAccountId: schedule.loanAccountId,
      occurrencesLeft: end.kind === 'after' ? end.times : null,
      endDate: end.kind === 'on' ? end.date : null,
      keepRepeating: schedule.nextIndex !== null,
      template: JSON.stringify(schedule.template),
      startOn: schedule.startOn,
      nextIndex: schedule.nextIndex,
      // NOT NULL column: the start once every occurrence exists.
      nextDate: nextDateOf(schedule) ?? occurrence(schedule.startOn, recurrence, 0),
    };
    this.db.transaction((tx) => {
      tx.insert(schedules)
        .values({ id: schedule.id, ...fields, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({ target: schedules.id, set: { ...fields, updatedAt: now } })
        .run();
      recordChange(tx, 'schedule', schedule.id, 'upsert', now);
    });
    this.changes.notify();
  }

  async deleteSchedule(id: string): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      tx.update(schedules)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(schedules.id, id), isNull(schedules.deletedAt)))
        .run();
      recordChange(tx, 'schedule', id, 'delete', now);
    });
    this.changes.notify();
  }
}
