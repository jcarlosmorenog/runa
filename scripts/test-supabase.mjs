// Runs the live Supabase tests (src/**/*-live.test.ts) against the linked project (runa-dev).
// The keys come from the Supabase CLI (`supabase login` + `supabase link`) and only live in the
// Jest process's environment. Run via `pnpm test:supabase`.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const ref = readFileSync(join(root, 'supabase/.temp/project-ref'), 'utf8').trim();
const output = execFileSync(
  'supabase',
  ['projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
);
const keys = JSON.parse(output);
const key = (type) => keys.find((k) => k.type === type)?.api_key;

const result = spawnSync('pnpm', ['exec', 'jest', '--testPathPatterns=live\\.test\\.ts$'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    RUNA_LIVE_SUPABASE_URL: `https://${ref}.supabase.co`,
    RUNA_LIVE_SUPABASE_PUBLISHABLE_KEY: key('publishable'),
    RUNA_LIVE_SUPABASE_SECRET_KEY: key('secret'),
  },
});
process.exit(result.status ?? 1);
