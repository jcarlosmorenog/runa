// Runs the live Supabase tests (src/**/*-live.test.ts) against the linked project (runa-dev), or
// with --local against the local stack, whose grants match runa-prod (see supabase/seed.sql).
// The keys only live in the Jest process's environment. Run via `pnpm test:supabase [--local]`.
import { spawnSync } from 'node:child_process';

import { linkedProject, localStack, root } from './supabase-keys.mjs';

const project = process.argv.includes('--local') ? localStack() : linkedProject();
const result = spawnSync('pnpm', ['exec', 'jest', '--testPathPatterns=live\\.test\\.ts$'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    RUNA_LIVE_SUPABASE_URL: project.url,
    RUNA_LIVE_SUPABASE_PUBLISHABLE_KEY: project.publishableKey,
    RUNA_LIVE_SUPABASE_SECRET_KEY: project.secretKey,
  },
});
process.exit(result.status ?? 1);
