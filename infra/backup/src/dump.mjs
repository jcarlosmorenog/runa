// Pure pieces of the nightly backup (Notion epic "Nightly off-site backups (AWS)", ADR-0006):
// building data.sql, counting its rows and naming the S3 objects. No I/O, so tests run anywhere.

/** Time zone the schedule and object names follow (the owner's day). */
export const BACKUP_TIME_ZONE = 'America/Mexico_City';

/** auth tables a backup carries (read through the backup.auth_* views): who owns the rows. */
export const AUTH_TABLES = ['users', 'identities'];

/** A COPY block in pg_dump's text format, so data.sql loads with plain psql. */
export function copyBlock(table, columns, rows) {
  const body = rows.endsWith('\n') || rows === '' ? rows : `${rows}\n`;
  return `COPY ${table} (${columns.map((c) => `"${c}"`).join(', ')}) FROM stdin;\n${body}\\.\n`;
}

/**
 * data.sql: auth rows first, then pg_dump's public data. Triggers and FK checks are off while it
 * loads (session_replication_role = replica), like `supabase db dump --data-only`.
 */
export function dataSql({ authBlocks, publicData }) {
  return [
    '-- Runa Prod data backup. Load into a project that already has the migrations:',
    '--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f data.sql',
    'SET session_replication_role = replica;',
    '',
    ...authBlocks,
    publicData,
    'RESET session_replication_role;',
    '',
  ].join('\n');
}

/** Rows per table in COPY blocks (text format escapes newlines, so one line is one row). */
export function countCopyRows(sql) {
  const counts = {};
  let table = null;
  for (const line of sql.split('\n')) {
    const copy = line.match(/^COPY "?(\w+)"?\."?(\w+)"? /);
    if (copy) {
      table = `${copy[1]}.${copy[2]}`;
      counts[table] ??= 0;
    } else if (line === '\\.') table = null;
    else if (table) counts[table] += 1;
  }
  return counts;
}

function localParts(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return parts;
}

/**
 * S3 keys for a run: always daily/, plus monthly/ on the 1st (owner's time zone). Lifecycle rules
 * expire daily/ after 31 days and monthly/ after 366, so 30 daily + 12 monthly stay.
 */
export function objectKeys(date, timeZone = BACKUP_TIME_ZONE) {
  const p = localParts(date, timeZone);
  const keys = [`daily/runa-prod-${p.year}${p.month}${p.day}-${p.hour}${p.minute}.tar.gz.age`];
  if (p.day === '01') keys.push(`monthly/runa-prod-${p.year}${p.month}.tar.gz.age`);
  return keys;
}

/** manifest.json: what the restore drill compares against. */
export function manifest({ startedAt, serverVersion, pgDumpVersion, gitSha, counts }) {
  return {
    format: 1,
    project: 'runa-prod',
    startedAt: startedAt.toISOString(),
    serverVersion,
    pgDumpVersion,
    gitSha: gitSha ?? null,
    counts,
  };
}
