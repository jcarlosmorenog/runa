// The linked Supabase project (runa-dev) and its API keys, read from the Supabase CLI
// (`supabase login` + `supabase link`). Keys stay in memory: never written to disk.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');

export function linkedProject() {
  const ref = readFileSync(join(root, 'supabase/.temp/project-ref'), 'utf8').trim();
  const output = execFileSync(
    'supabase',
    ['projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json'],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const keys = JSON.parse(output);
  const key = (type) => keys.find((k) => k.type === type)?.api_key;
  return {
    url: `https://${ref}.supabase.co`,
    publishableKey: key('publishable'),
    secretKey: key('secret'),
  };
}
