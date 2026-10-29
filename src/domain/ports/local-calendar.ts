import type { LocalDate } from '../time/local-date';

/** The phone's calendar: which day it is and where "now" falls on a chosen day (Flow 2 rules). */
export interface LocalCalendar {
  /** Today in the phone's time zone. */
  today(): LocalDate;
  /** IANA name, e.g. America/Mexico_City. */
  timeZone(): string;
  /** The instant on `day` at the current wall-clock time: date from the navigator, time = now. */
  atCurrentTime(day: LocalDate): number;
}
