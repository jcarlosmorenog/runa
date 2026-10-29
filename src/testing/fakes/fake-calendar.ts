import type { LocalCalendar } from '@/domain/ports';
import { type LocalDate, localDate } from '@/domain/time';

/** A fixed "today" in Mexico City; atCurrentTime is noon UTC of the day plus `offsetMs`. */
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

  setToday(day: LocalDate): void {
    this.current = day;
  }
}
