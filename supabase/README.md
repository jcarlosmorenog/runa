# Runa backend (Supabase)

Schema, RLS and the sync RPCs the app calls (`push_changes`, `pull_changes`). Two projects:
**runa-dev** (linked, us-east-1) and **runa-prod** (later, Notion → Build plan §1).

1. Local: Docker running, `supabase start`, then `supabase db reset` applies `migrations/` and
   `seed.sql`. Its grants match runa-prod's exactly: new objects give anon / authenticated /
   service_role nothing (`auto_expose_new_tables = false` + `seed.sql`), so every grant a role
   needs must be in a migration.
   **Grants guard** (also in CI): `pnpm test:grants` checks every table, sequence and function
   against `grants.json` and runs the server jobs as their roles; `pnpm test:supabase --local` runs
   the live suite here. A new table / RPC / job: add its grants to the migration and `grants.json`.
   `pnpm test:grants --remote=<ref>` checks a hosted project read-only.
2. A project: `supabase link --project-ref <ref>`, `supabase db push --remote`, and
   `supabase config push` (Auth: sign-ups off, 6-digit codes, OTP expiry 600 s; check
   `supabase config diff` first). For prod also set a custom SMTP sender and paste the code email
   from Notion (Flow 1 · Email).
3. Live tests: `pnpm test:supabase` runs `src/**/*-live.test.ts` against the linked project with
   its keys from the CLI (throwaway users, deleted at the end); `--local` against the local stack.
4. Invite the owner (Auth → Users → Invite).
5. Put `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`
   (never the secret key) and restart Metro.
6. FX (Banxico FIX): migration `20261121000000_fx_banxico_cron` schedules pg_cron on weekdays
   12:30 Mexico City. Per project: secrets `BANXICO_TOKEN` and `FX_CRON_SECRET` (random, via
   `read -s`), `supabase functions deploy fx-banxico`, and in Vault `fx_banxico_url`
   (`https://<ref>.supabase.co/functions/v1/fx-banxico`) + `fx_cron_secret` (same value). The
   job does nothing until both Vault entries exist. Backfill once: POST `{"days": 60}` with the
   secret. Check runs: `select * from cron.job_run_details` and `net._http_response`.
7. Nightly backups (dump → age → bucket, 30 daily + 12 monthly) need a runner with `pg_dump`
   (GitHub Actions or a small worker), not an Edge Function: see Notion → Build plan §7.
