-- Daily Banxico FIX into fx_rates (Notion · Architecture: scheduled jobs; README step 6).
-- pg_cron calls the fx-banxico Edge Function on weekdays at 18:30 UTC = 12:30 Mexico City (no
-- DST since 2022), after Banxico publishes the FIX at 12:00. The URL and the shared secret live
-- in Vault per project (fx_banxico_url, fx_cron_secret), never in git; where they are missing
-- (local stack, runa-dev) the job does nothing.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'fx-banxico',
  '30 18 * * 1-5',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'fx_banxico_url'),
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'fx_cron_secret')
    ),
    timeout_milliseconds := 30000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'fx_banxico_url')
    and exists (select 1 from vault.decrypted_secrets where name = 'fx_cron_secret');
  $job$
);
