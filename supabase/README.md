# Runa backend (Supabase)

Schema, RLS and the sync RPCs the app calls (`push_changes`, `pull_changes`). Two projects:
**runa-dev** (linked, us-east-1) and **runa-prod** (later, Notion → Build plan §1).

1. Local: Docker running, `supabase start`, then `supabase db reset` applies `migrations/`.
2. A project: `supabase link --project-ref <ref>`, `supabase db push --remote`, and
   `supabase config push` (Auth: sign-ups off, 6-digit codes, OTP expiry 600 s; check
   `supabase config diff` first). For prod also set a custom SMTP sender and paste the code email
   from Notion (Flow 1 · Email).
3. Live tests: `pnpm test:supabase` runs `src/**/*-live.test.ts` against the linked project with
   its keys from the CLI (a throwaway user per run, deleted at the end).
4. Invite the owner (Auth → Users → Invite).
5. Put `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`
   (never the secret key) and restart Metro.
6. FX: `supabase secrets set BANXICO_TOKEN=…`, `supabase functions deploy fx-banxico`, then
   schedule it with pg_cron + pg_net on weekdays after the FIX is published (12:00 Mexico City):
   `select cron.schedule('fx-banxico', '30 18 * * 1-5', $$select net.http_post(
url := '<project-url>/functions/v1/fx-banxico',
headers := jsonb_build_object('Authorization', 'Bearer ' || '<service-role-key from Vault>'))$$);`
7. Nightly backups (dump → age → bucket, 30 daily + 12 monthly) need a runner with `pg_dump`
   (GitHub Actions or a small worker), not an Edge Function: see Notion → Build plan §7.
