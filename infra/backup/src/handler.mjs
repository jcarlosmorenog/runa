// Nightly backup of Runa Prod (Notion epic "Nightly off-site backups (AWS)", ADR-0006).
// pg_dump (schema + data of public, auth owners via backup.auth_* views) → manifest.json →
// tar.gz → age (owner's public key) → S3 daily/ (+ monthly/ on the 1st) → a backup_runs row.
// Signs in as runa_backup (read-only except backup_runs). Logs counts and sizes only: real
// financial data never reaches CloudWatch, and no plaintext outlives the run.
//
// Env: AGE_RECIPIENT (age1…), BUCKET, DB_URL_PARAM (SSM SecureString name), GIT_SHA.
// Local runs: DB_URL instead of DB_URL_PARAM, OUTPUT_DIR instead of BUCKET.
import { execFile } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { AUTH_TABLES, copyBlock, countCopyRows, dataSql, manifest, objectKeys } from './dump.mjs';

const run = promisify(execFile);
const MAX_BUFFER = 512 * 1024 * 1024;

async function dbUrl() {
  if (process.env.DB_URL) return process.env.DB_URL;
  const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm');
  const out = await new SSMClient({}).send(
    new GetParameterCommand({ Name: process.env.DB_URL_PARAM, WithDecryption: true }),
  );
  return out.Parameter.Value;
}

/**
 * libpq settings from the DB URL, passed as environment variables: never on the command line,
 * where a failed command's message (logged and kept in backup_runs) would show the password.
 */
export function pgEnv(url) {
  const u = new URL(url);
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.slice(1) || 'postgres',
    PGSSLMODE: u.searchParams.get('sslmode') ?? 'require',
    PGCONNECT_TIMEOUT: '20',
  };
}

let env = process.env;
const tool = (cmd, args) => run(cmd, args, { env, maxBuffer: MAX_BUFFER });

/** Runs psql with SQL on stdin; returns stdout. Errors carry psql's message, never row data. */
async function psql(sql) {
  const child = tool('psql', ['--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '-At']);
  child.child.stdin.end(sql);
  const { stdout } = await child;
  return stdout;
}

async function authBlocks() {
  await psql('select backup.refresh_auth_views();');
  const blocks = [];
  for (const t of AUTH_TABLES) {
    const columns = (
      await psql(
        `select column_name from information_schema.columns
          where table_schema = 'backup' and table_name = 'auth_${t}' order by ordinal_position;`,
      )
    )
      .split('\n')
      .filter(Boolean);
    const list = columns.map((c) => `"${c}"`).join(', ');
    const rows = await psql(`\\copy (select ${list} from backup.auth_${t}) to stdout`);
    blocks.push(copyBlock(`auth.${t}`, columns, rows));
  }
  return blocks;
}

async function record(run) {
  const q = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
  await psql(
    `insert into public.backup_runs (started_at, ok, bytes, object_key, error)
     values (${q(run.startedAt.toISOString())}, ${run.ok}, ${run.bytes ?? 'null'},
             ${q(run.objectKey)}, ${q(run.error)});`,
  );
}

async function upload(file, keys) {
  if (process.env.OUTPUT_DIR) {
    for (const key of keys) copyFileSync(file, join(process.env.OUTPUT_DIR, key.replace('/', '-')));
    return;
  }
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({});
  const body = readFileSync(file);
  for (const key of keys) {
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.BUCKET,
        Key: key,
        Body: body,
        ContentType: 'application/octet-stream',
        ChecksumAlgorithm: 'SHA256',
      }),
    );
  }
}

export async function backup(startedAt = new Date()) {
  const recipient = process.env.AGE_RECIPIENT;
  if (!recipient?.startsWith('age1')) throw new Error('AGE_RECIPIENT is not an age public key');
  env = { ...process.env, ...pgEnv(await dbUrl()) };
  const dir = mkdtempSync(join(tmpdir(), 'runa-backup-'));
  try {
    const plain = join(dir, 'plain');
    mkdirSync(plain);
    const serverVersion = (await psql('show server_version;')).trim();
    const pgDumpVersion = (await tool('pg_dump', ['--version'])).stdout.trim();
    const dump = (args) => tool('pg_dump', args);

    await dump(['--schema-only', '--schema=public', '--file', join(plain, 'schema.sql')]);
    const publicData = (await dump(['--data-only', '--schema=public'])).stdout;
    const data = dataSql({ authBlocks: await authBlocks(), publicData });
    writeFileSync(join(plain, 'data.sql'), data);
    const counts = countCopyRows(data);
    writeFileSync(
      join(plain, 'manifest.json'),
      JSON.stringify(
        manifest({ startedAt, serverVersion, pgDumpVersion, gitSha: process.env.GIT_SHA, counts }),
        null,
        2,
      ),
    );

    const archive = join(dir, 'backup.tar.gz');
    const sealed = join(dir, 'backup.tar.gz.age');
    await tool('tar', ['-czf', archive, '-C', plain, 'schema.sql', 'data.sql', 'manifest.json']);
    await tool('age', ['--encrypt', '--recipient', recipient, '--output', sealed, archive]);
    rmSync(plain, { recursive: true, force: true });
    rmSync(archive, { force: true });

    const keys = objectKeys(startedAt);
    const bytes = statSync(sealed).size;
    await upload(sealed, keys);
    await record({ startedAt, ok: true, bytes, objectKey: keys[0] });
    return { keys, bytes, counts, serverVersion };
  } catch (error) {
    // stderr only: pg_dump / psql errors name objects, not row data, and no secret is in argv.
    const message = String(error?.stderr || error?.message || error)
      .trim()
      .slice(0, 500);
    await record({ startedAt, ok: false, error: message }).catch(() => {});
    throw new Error(message);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Lambda entry. Throwing marks the invocation failed, which the Errors alarm emails. */
export async function handler() {
  const result = await backup();
  console.log(
    JSON.stringify({
      ok: true,
      keys: result.keys,
      bytes: result.bytes,
      serverVersion: result.serverVersion,
      counts: result.counts,
    }),
  );
  return { ok: true, keys: result.keys, bytes: result.bytes };
}
