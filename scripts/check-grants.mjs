// Grants guard (Notion: "Guard: every public table the app uses grants authenticated explicitly").
// runa-prod gives anon / authenticated / service_role no privileges on new objects, so a missing
// GRANT only shows up there (2026-11-19 devices, 2026-11-20 fx_rates + sync_seq). This compares the
// database with supabase/grants.json and with what the code calls, then (local stack only) plays
// the server jobs' own statements as their roles in a transaction that is always rolled back.
//
//   pnpm test:grants                      local stack (auto_expose_new_tables = false, like prod)
//   pnpm test:grants --remote=<ref>       a hosted project, read-only (no smoke tests)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const remote = process.argv.find((a) => a.startsWith('--remote='))?.slice('--remote='.length);
const manifest = JSON.parse(readFileSync(join(root, 'supabase/grants.json'), 'utf8'));

const API_ROLES = ['anon', 'authenticated', 'service_role'];
const ROLES = [...API_ROLES, 'runa_backup'];
const TABLE_PRIVS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
// Sequences: UPDATE also allows nextval(). supabase/seed.sql removes the local stack's default one.
const SEQUENCE_PRIVS = ['USAGE', 'SELECT', 'UPDATE'];

/** Runs SQL through the Supabase CLI; returns rows, or throws with the database's message. */
function query(sql) {
  const target = remote ? [`--remote=${remote}`, '--read-only'] : [];
  let out;
  try {
    // --agent yes: the JSON envelope ({rows} or {_tag: 'Error'}) everywhere, not a table in CI.
    out = execFileSync('supabase', ['db', 'query', '--agent', 'yes', ...target, sql], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    out = String(error.stdout || '') + String(error.stderr || '');
  }
  // The CLI may print notices around its JSON (an update hint, the target).
  let json;
  try {
    json = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch {
    throw new Error(`unexpected output from supabase db query:\n${out.trim()}`);
  }
  if (json._tag === 'Error') throw new Error(json.error.message);
  return json.rows;
}

const list = (values) => `'${values.join("','")}'`;
const privCase = (fn, name, privs) =>
  `array_remove(array[${privs
    .map((p) => `case when ${fn}(r.role, ${name}, '${p}') then '${p}' end`)
    .join(', ')}], null)`;

const objects = query(`
  with roles(role) as (select unnest(array[${list(ROLES)}])),
  rels as (
    select c.oid, n.nspname || '.' || c.relname as name, c.relkind, c.relrowsecurity as rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'backup') and c.relkind in ('r', 'p', 'v', 'm', 'S')
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  ),
  fns as (
    select p.oid, n.nspname || '.' || p.proname as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'backup') and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  )
  select 'table' as kind, t.name, t.relkind = 'r' and not t.rls as no_rls, r.role,
         ${privCase('has_table_privilege', 't.oid', TABLE_PRIVS)} as privs
  from rels t, roles r where t.relkind <> 'S'
  union all
  select 'sequence', s.name, false, r.role,
         ${privCase('has_sequence_privilege', 's.oid', SEQUENCE_PRIVS)}
  from rels s, roles r where s.relkind = 'S'
  union all
  select 'function', f.name, false, r.role,
         case when has_function_privilege(r.role, f.oid, 'EXECUTE')
              then array['EXECUTE'] else array[]::text[] end
  from fns f, roles r
`);

const failures = [];
const fail = (message) => failures.push(message);
const expected = (kind, name) =>
  kind === 'function'
    ? Object.fromEntries((manifest.functions[name] ?? []).map((role) => [role, ['EXECUTE']]))
    : (manifest[`${kind === 'table' ? 'tables' : 'sequences'}`][name] ?? {});
const listed = (kind, name) =>
  name in manifest[kind === 'table' ? 'tables' : kind === 'sequence' ? 'sequences' : 'functions'];

// 1. Every object is in grants.json, and every entry still exists.
const seen = new Set();
for (const o of objects) {
  const key = `${o.kind} ${o.name}`;
  if (seen.has(key)) continue;
  seen.add(key);
  if (!listed(o.kind, o.name)) {
    fail(`${key} is not in supabase/grants.json: add it with the roles its migration grants`);
  }
  if (o.no_rls) fail(`${key} has row level security off`);
}
for (const [section, kind] of [
  ['tables', 'table'],
  ['sequences', 'sequence'],
  ['functions', 'function'],
]) {
  for (const name of Object.keys(manifest[section])) {
    if (!seen.has(`${kind} ${name}`))
      fail(`grants.json lists ${kind} ${name}, which doesn't exist`);
  }
}

// 2. Each role holds what grants.json says, and API roles hold nothing more.
for (const o of objects) {
  if (!listed(o.kind, o.name)) continue;
  const want = expected(o.kind, o.name)[o.role] ?? [];
  const has = new Set(o.privs);
  for (const p of want) {
    if (!has.has(p)) {
      const on = o.kind === 'table' ? o.name : `${o.kind} ${o.name}`;
      fail(`${o.role} lacks ${p} on ${on}: add \`grant ${p.toLowerCase()} on ${on} to ${o.role}\``);
    }
  }
  const extra = o.privs.filter((p) => !want.includes(p));
  if (API_ROLES.includes(o.role) && extra.length) {
    fail(
      `${o.role} holds ${extra.join(', ')} on ${o.kind} ${o.name}, which grants.json doesn't list`,
    );
  }
  if (o.role === 'runa_backup') {
    // Reads: every public table and sequence, or the backup misses data (default privileges).
    const reads = o.kind !== 'function' && o.name.startsWith('public.');
    if (reads && !has.has('SELECT')) fail(`runa_backup can't read ${o.name}: the backup skips it`);
    const writes = extra.filter((p) => p !== 'SELECT' && p !== 'USAGE');
    if (writes.length) fail(`runa_backup holds ${writes.join(', ')} on ${o.kind} ${o.name}`);
  }
}

// 3. What the code calls: app RPCs need authenticated, the Edge Functions' calls service_role.
function sourceFiles(dir, test) {
  return readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && test(e.name))
    .map((e) => join(e.parentPath, e.name));
}
const appCode = sourceFiles('src', (n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');
for (const name of Object.keys(manifest.functions).filter((n) => n.startsWith('public.'))) {
  const fn = name.slice('public.'.length);
  if (appCode.includes(`'${fn}'`) && !manifest.functions[name].includes('authenticated')) {
    fail(`the app calls ${fn}, but grants.json doesn't give authenticated EXECUTE on it`);
  }
}
const CHAIN_PRIVS = {
  select: 'SELECT',
  insert: 'INSERT',
  upsert: 'INSERT',
  update: 'UPDATE',
  delete: 'DELETE',
};
for (const file of sourceFiles('supabase/functions', (n) => n.endsWith('.ts'))) {
  const code = readFileSync(file, 'utf8');
  const where = relative(root, file);
  for (const [, fn] of code.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)) {
    if (!manifest.functions[`public.${fn}`]?.includes('service_role')) {
      fail(`${where} calls ${fn} as service_role, which grants.json doesn't allow`);
    }
  }
  for (const [, table, chain] of code.matchAll(/\.from\(\s*'([a-z_]+)'\s*\)([^;]*)/g)) {
    const need = new Set();
    for (const [, method] of chain.matchAll(/\.(select|insert|upsert|update|delete)\(/g)) {
      need.add(CHAIN_PRIVS[method]);
      if (method === 'upsert') need.add('UPDATE').add('SELECT');
    }
    const has = manifest.tables[`public.${table}`]?.service_role ?? [];
    for (const p of need) {
      if (!has.includes(p)) fail(`${where} needs service_role ${p} on public.${table}`);
    }
  }
}

// 4. Local only: the server jobs' statements as their roles, rolled back. They catch what a
//    function body needs (next_sync_seq → usage on sync_seq), which catalog checks can't see.
const SMOKES = {
  'fx-banxico (service_role)': `
    insert into auth.users (id, aud, role, email) values
      ('00000000-0000-4000-8000-00000000f0f0', 'authenticated', 'authenticated', 'grants@example.com');
    set local role service_role;
    insert into public.fx_rates (owner_id, date, base, quote, rate, source, updated_at, server_seq)
      values ('00000000-0000-4000-8000-00000000f0f0', '2026-01-02', 'USD', 'MXN', '18.00',
              'banxico', 0, public.next_sync_seq())
    on conflict (owner_id, date, base, quote, source)
      do update set rate = excluded.rate, server_seq = excluded.server_seq;`,
  'nightly backup (runa_backup)': `
    grant runa_backup to current_user; -- to switch to it; rolled back with the rest
    set local role runa_backup;
    perform backup.refresh_auth_views();
    perform count(*) from backup.auth_users;
    perform count(*) from backup.auth_identities;
    for t in select c.oid::regclass from pg_class c
             where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
      execute format('select count(*) from %s', t);
    end loop;
    insert into public.backup_runs (started_at, ok) values (now(), true);`,
};
if (!remote) {
  for (const [name, body] of Object.entries(SMOKES)) {
    try {
      query(`do $smoke$ declare t regclass; begin ${body}
             raise exception 'smoke-ok'; end $smoke$`);
      fail(`smoke ${name}: did not run to the end`);
    } catch (error) {
      if (!String(error.message).includes('smoke-ok')) {
        fail(`smoke ${name}: ${String(error.message).replace(/^failed to execute query: /, '')}`);
      }
    }
  }
}

const target = remote ? `project ${remote} (read-only)` : 'local stack';
const count = new Set(objects.map((o) => `${o.kind} ${o.name}`)).size;
if (failures.length) {
  console.error(`Grants check failed on the ${target}:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `Grants OK on the ${target}: ${count} objects match supabase/grants.json` +
    (remote ? '.' : `; smoke tests passed: ${Object.keys(SMOKES).join(', ')}.`),
);
