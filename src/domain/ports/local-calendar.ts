import type { LocalDate } from '../time/local-date';

/** A wall-clock time on the phone, 24 h. */
export type TimeOfDay = { readonly hours: number; readonly minutes: number };

/** The phone's calendar: which day it is and where "now" falls on a chosen day (Flow 2 rules). */
export interface LocalCalendar {
  /** Today in the phone's time zone. */
  today(): LocalDate;
  /** IANA name, e.g. America/Mexico_City. */
  timeZone(): string;
  /** The instant on `day` at the current wall-clock time: date from the navigator, time = now. */
  atCurrentTime(day: LocalDate): number;
  /** The instant on `day` at `time` (Edit sheet: Date + Time rows). */
  instantAt(day: LocalDate, time: TimeOfDay): number;
  /** The wall-clock time of an instant. */
  timeOf(instant: number): TimeOfDay;
}
