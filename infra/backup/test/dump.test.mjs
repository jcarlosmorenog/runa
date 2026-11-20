// pnpm test:backup
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { copyBlock, countCopyRows, dataSql, manifest, objectKeys } from '../src/dump.mjs';
import { pgEnv } from '../src/handler.mjs';

test('copyBlock writes a COPY block psql can load', () => {
  assert.equal(
    copyBlock('auth.users', ['id', 'email'], 'u1\ta@x\nu2\tb@x\n'),
    'COPY auth.users ("id", "email") FROM stdin;\nu1\ta@x\nu2\tb@x\n\\.\n',
  );
  assert.equal(copyBlock('auth.users', ['id'], ''), 'COPY auth.users ("id") FROM stdin;\n\\.\n');
});

test('data.sql loads auth first with triggers off, and counts every table', () => {
  const sql = dataSql({
    authBlocks: [copyBlock('auth.users', ['id'], 'u1\n')],
    publicData:
      'COPY public.accounts (id, name) FROM stdin;\na1\tCash\na2\tBank\n\\.\n\n' +
      'COPY public.fx_rates (date) FROM stdin;\n\\.\n',
  });
  assert.match(sql, /^SET session_replication_role = replica;$/m);
  assert.ok(sql.indexOf('auth.users') < sql.indexOf('public.accounts'));
  assert.deepEqual(countCopyRows(sql), {
    'auth.users': 1,
    'public.accounts': 2,
    'public.fx_rates': 0,
  });
});

test('objects: daily every night; monthly too on the 1st, in Mexico City time', () => {
  // 2026-12-01 00:00 in Mexico City (UTC-6) is 06:00 UTC.
  assert.deepEqual(objectKeys(new Date('2026-12-01T06:00:00Z')), [
    'daily/runa-prod-20261201-0000.tar.gz.age',
    'monthly/runa-prod-202612.tar.gz.age',
  ]);
  // 05:59 UTC on the 1st is still 23:59 on Nov 30 there: no monthly copy.
  assert.deepEqual(objectKeys(new Date('2026-12-01T05:59:00Z')), [
    'daily/runa-prod-20261130-2359.tar.gz.age',
  ]);
});

test('manifest records versions and counts', () => {
  const m = manifest({
    startedAt: new Date('2026-11-20T06:00:00Z'),
    serverVersion: '17.12',
    pgDumpVersion: 'pg_dump (PostgreSQL) 17.7',
    gitSha: 'abc',
    counts: { 'public.accounts': 2 },
  });
  assert.equal(m.startedAt, '2026-11-20T06:00:00.000Z');
  assert.deepEqual(m.counts, { 'public.accounts': 2 });
});

test('pgEnv keeps the password out of argv and requires TLS by default', () => {
  const env = pgEnv('postgresql://runa_backup.ref:p%40ss@pooler.example.com:5432/postgres');
  assert.deepEqual(
    { ...env, PGCONNECT_TIMEOUT: undefined },
    {
      PGHOST: 'pooler.example.com',
      PGPORT: '5432',
      PGUSER: 'runa_backup.ref',
      PGPASSWORD: 'p@ss',
      PGDATABASE: 'postgres',
      PGSSLMODE: 'require',
      PGCONNECT_TIMEOUT: undefined,
    },
  );
});
