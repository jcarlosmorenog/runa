# Runa backend (Supabase)

Schema, RLS and the sync RPCs the app calls (`push_changes`, `pull_changes`). Not yet run against
a database: the owner setup in Notion → Build plan §1 / §7 comes first.

1. Install the Supabase CLI and start Docker; `supabase init` here if `config.toml` is missing.
2. `supabase start`, then `supabase db reset` applies `migrations/`.
3. In the dashboard: Auth → Email → turn off sign-ups, set a custom SMTP sender, OTP expiry 600 s,
   and paste the code email from Notion (Flow 1 · Email).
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
