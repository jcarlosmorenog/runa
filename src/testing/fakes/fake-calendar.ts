import type { LocalCalendar, TimeOfDay } from '@/domain/ports';
import { type LocalDate, localDate } from '@/domain/time';

/** A fixed "today"; times are UTC; atCurrentTime is noon of the day plus `offsetMs`. */
export class FakeCalendar implements LocalCalendar {
  constructor(
    private current: LocalDate = localDate('2026-10-14'),
    private readonly offsetMs = 0,
  ) {}

  today(): LocalDate {
    return this.current;
  }

  timeZone(): string {
    return 'America/Mexico_City';
  }

  atCurrentTime(day: LocalDate): number {
    return Date.parse(`${day}T12:00:00Z`) + this.offsetMs;
  }

  /** UTC stands in for the phone's zone. */
  instantAt(day: LocalDate, { hours, minutes }: TimeOfDay): number {
    return Date.parse(`${day}T00:00:00Z`) + (hours * 60 + minutes) * 60_000;
  }

  timeOf(instant: number): TimeOfDay {
    const at = new Date(instant);
    return { hours: at.getUTCHours(), minutes: at.getUTCMinutes() };
  }

  setToday(day: LocalDate): void {
    this.current = day;
  }
}
