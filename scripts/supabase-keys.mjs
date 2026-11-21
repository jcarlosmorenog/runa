// The linked Supabase project (runa-dev) and its API keys, read from the Supabase CLI
// (`supabase login` + `supabase link`). Keys stay in memory: never written to disk.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');

/** The local stack (`supabase start`): its URL and keys from `supabase status`. */
export function localStack() {
  const output = execFileSync('supabase', ['status', '--output', 'json'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const status = JSON.parse(output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1));
  return {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
  };
}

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
