import type { Clock, LocalCalendar, TimeOfDay } from '@/domain/ports';
import { type LocalDate, dateParts, localDate } from '@/domain/time';

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

/** The phone's time zone, through JS Date's local time (Flow 2: the day is the phone's local day). */
export class DeviceCalendar implements LocalCalendar {
  constructor(private readonly clock: Clock) {}

  today(): LocalDate {
    const now = new Date(this.clock.now());
    const pad = (n: number) => String(n).padStart(2, '0');
    return localDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  }

  timeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  atCurrentTime(day: LocalDate): number {
    const now = new Date(this.clock.now());
    const { year, month, day: date } = dateParts(day);
    return new Date(
      year,
      month - 1,
      date,
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
      now.getMilliseconds(),
    ).getTime();
  }

  instantAt(day: LocalDate, { hours, minutes }: TimeOfDay): number {
    const { year, month, day: date } = dateParts(day);
    return new Date(year, month - 1, date, hours, minutes).getTime();
  }

  timeOf(instant: number): TimeOfDay {
    const at = new Date(instant);
    return { hours: at.getHours(), minutes: at.getMinutes() };
  }
}
