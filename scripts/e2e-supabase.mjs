// Runs the Maestro flows in e2e/live/ against the linked project (runa-dev), on the simulator.
// Needs Metro started with `pnpm start` (it reads runa-dev from .env.local; METRO_PORT if not on
// 8081). Each run signs in as a new throwaway user (an example.com address, so no email goes out;
// the flow reads the code from the admin API) and deletes it at the end. Run via
// `pnpm e2e:supabase [flow.yaml]`.
import { spawnSync } from 'node:child_process';

import { linkedProject, root } from './supabase-keys.mjs';

const project = linkedProject();
const email = `runa-live-test-e2e-${Date.now()}@example.com`;
const admin = (path, init = {}) =>
  fetch(`${project.url}/auth/v1/admin/${path}`, {
    ...init,
    headers: {
      apikey: project.secretKey,
      Authorization: `Bearer ${project.secretKey}`,
      'Content-Type': 'application/json',
    },
  });

const created = await admin('users', {
  method: 'POST',
  body: JSON.stringify({ email, email_confirm: true }),
});
if (!created.ok) throw new Error(`Could not create the test user: ${await created.text()}`);
const { id } = await created.json();

let status = 1;
try {
  const flows = process.argv.slice(2);
  const result = spawnSync(
    'maestro',
    [
      'test',
      '--test-output-dir',
      'e2e/output',
      '-e',
      `EMAIL=${email}`,
      '-e',
      `SUPABASE_URL=${project.url}`,
      '-e',
      `SUPABASE_SECRET_KEY=${project.secretKey}`,
      '-e',
      `METRO_PORT=${process.env.METRO_PORT ?? 8081}`,
      ...(flows.length > 0 ? flows : ['e2e/live']),
    ],
    { cwd: root, stdio: 'inherit' },
  );
  status = result.status ?? 1;
} finally {
  // Deleting the user deletes everything it synced.
  await admin(`users/${id}`, { method: 'DELETE' });
}
process.exit(status);
