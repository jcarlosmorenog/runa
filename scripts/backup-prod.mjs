// Backs up Runa Prod before a deploy: schema + data (public, and auth users so restored rows keep
// their owner) into ../backups/runa-prod/ (outside the repo, owner-only files). Read-only on the
// server. Session and token tables are left out: a restore makes everyone sign in again.
// Restore (new or reset project): `supabase db push` the migrations, then run the data file with
// psql (it disables triggers while loading). Tested against the local stack.
// Usage: pnpm backup:prod
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PROD_REF = 'lvzfxzymhooyksnhsnas';
const root = join(import.meta.dirname, '..');
const dir = join(root, '..', 'backups', 'runa-prod');
const SKIP = [
  'auth.sessions',
  'auth.refresh_tokens',
  'auth.mfa_amr_claims',
  'auth.one_time_tokens',
  'auth.flow_state',
  'auth.audit_log_entries',
];

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
mkdirSync(dir, { recursive: true, mode: 0o700 });
chmodSync(join(dir, '..'), 0o700);

function supabase(args) {
  return execFileSync('supabase', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const schemaFile = join(dir, `${stamp}-schema.sql`);
const dataFile = join(dir, `${stamp}-data.sql`);
supabase(['db', 'dump', `--remote=${PROD_REF}`, '--schema', 'public', '-f', schemaFile]);
supabase([
  'db',
  'dump',
  `--remote=${PROD_REF}`,
  '--data-only',
  '--use-copy',
  '--schema',
  'public,auth',
  ...SKIP.flatMap((table) => ['-x', table]),
  '-f',
  dataFile,
]);
// Of auth, keep only who owns the rows (users, identities): the rest (SSO, OAuth, MFA…) is empty
// for Runa and changes shape between Supabase versions, which breaks a restore elsewhere.
const KEEP_AUTH = new Set(['users', 'identities']);
let skipping = false;
const kept = readFileSync(dataFile, 'utf8')
  .split('\n')
  .filter((line) => {
    const copy = line.match(/^COPY "auth"\."(\w+)"/);
    if (copy) skipping = !KEEP_AUTH.has(copy[1]);
    if (!skipping) return true;
    if (line === '\\.') skipping = false;
    return false;
  });
writeFileSync(dataFile, kept.join('\n'));
for (const file of [schemaFile, dataFile]) chmodSync(file, 0o600);

// Rows per table in the dump (COPY blocks end with "\."), checked against the live counts.
const dumped = {};
let table = null;
for (const line of readFileSync(dataFile, 'utf8').split('\n')) {
  const copy = line.match(/^COPY "?(\w+)"?\."?(\w+)"?/);
  if (copy) table = `${copy[1]}.${copy[2]}`;
  else if (line === '\\.') table = null;
  else if (table) dumped[table] = (dumped[table] ?? 0) + 1;
}
const TABLES = [
  'accounts',
  'categories',
  'transactions',
  'postings',
  'schedules',
  'fx_rates',
  'loan_terms',
  'credit_card_terms',
  'investment_terms',
  'asset_terms',
  'sync_tombstones',
  'devices',
];
const sql = TABLES.map((t) => `select '${t}' t, count(*)::int n from public.${t}`).join(
  ' union all ',
);
const out = supabase(['db', 'query', `--remote=${PROD_REF}`, '--read-only', sql]);
const live = JSON.parse(out.slice(out.indexOf('{'))).rows;

let mismatch = false;
for (const { t, n } of live) {
  const got = dumped[`public.${t}`] ?? 0;
  if (got !== n) mismatch = true;
  console.log(
    `${t.padEnd(18)} live ${String(n).padStart(5)}  backup ${String(got).padStart(5)}${got === n ? '' : '  ✗'}`,
  );
}
console.log(`auth.users          backup ${String(dumped['auth.users'] ?? 0).padStart(5)}`);
console.log(
  `\n${schemaFile} (${statSync(schemaFile).size} B)\n${dataFile} (${statSync(dataFile).size} B)`,
);
if (mismatch) {
  console.error(
    '\nBackup does not match the live row counts (a write during the dump?). Run it again.',
  );
  process.exit(1);
}
console.log('\nBackup OK.');
