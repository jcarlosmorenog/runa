export interface IdGenerator {
  /** A new client-generated id (UUIDv7 in the app). */
  next(): string;
}
