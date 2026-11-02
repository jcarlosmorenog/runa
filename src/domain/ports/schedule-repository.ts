import type { Schedule } from '../schedules/schedule';

export interface ScheduleReader {
  getSchedule(id: string): Promise<Schedule | null>;
  /** Every live series, oldest first. */
  listSchedules(): Promise<Schedule[]>;
}

export interface ScheduleWriter {
  /** Insert or update by id. */
  saveSchedule(schedule: Schedule): Promise<void>;
  /** Soft delete: the series stops; its occurrences are deleted separately. */
  deleteSchedule(id: string): Promise<void>;
}
