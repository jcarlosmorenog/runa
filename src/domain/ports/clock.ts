export interface Clock {
  /** Current instant, epoch milliseconds. */
  now(): number;
}
