/**
 * Messages along the `cause` chain Drizzle wraps driver errors in, outermost first.
 * Checked by shape, not `instanceof Error`: errors thrown by native drivers can come from
 * another JS realm.
 */
export function errorMessages(error: unknown): string[] {
  const messages: string[] = [];
  for (let e = error, depth = 0; typeof e === 'object' && e !== null && depth < 10; depth++) {
    const { message, cause } = e as { message?: unknown; cause?: unknown };
    if (typeof message === 'string') messages.push(message);
    e = cause;
  }
  return messages;
}

/** True if `error` is a UNIQUE violation on `target` (`table.column`), on any SQLite driver. */
export function isUniqueViolation(error: unknown, target: string): boolean {
  return errorMessages(error).some((m) => m.includes(`UNIQUE constraint failed: ${target}`));
}
