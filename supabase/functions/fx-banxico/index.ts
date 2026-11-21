// Daily Banxico FIX (USD/MXN) into fx_rates for every user, so the app pulls it with sync and
// keeps it for offline use (Notion · Architecture: scheduled jobs). Deno, Supabase Edge Runtime.
// Secrets: BANXICO_TOKEN, FX_CRON_SECRET. Scheduled by migration 20261121000000_fx_banxico_cron.
import { createClient } from 'npm:@supabase/supabase-js@2';

/** Banxico SIE series: tipo de cambio FIX, pesos per dollar. */
const FIX_SERIES = 'SF43718';
const DAYS_BACK = 10;
const MAX_DAYS_BACK = 366;

type SieResponse = {
  bmx: { series: { idSerie: string; datos?: { fecha: string; dato: string }[] }[] };
};

/** dd/mm/yyyy → yyyy-mm-dd */
const toDay = (fecha: string) => {
  const [d, m, y] = fecha.split('/');
  return `${y}-${m}-${d}`;
};

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

Deno.serve(async (request) => {
  // Only the pg_cron job may run it: it sends FX_CRON_SECRET, kept in Vault (deployed with
  // verify_jwt off, since that secret isn't a JWT; the service-role key never leaves the function).
  const cronSecret = Deno.env.get('FX_CRON_SECRET');
  if (!cronSecret) return new Response('FX_CRON_SECRET is not set', { status: 500 });
  if (request.headers.get('Authorization') !== `Bearer ${cronSecret}`) {
    return new Response('forbidden', { status: 403 });
  }
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const token = Deno.env.get('BANXICO_TOKEN');
  if (!token) return new Response('BANXICO_TOKEN is not set', { status: 500 });

  // A one-off backfill may ask for more days: {"days": 60}. The cron sends no body.
  const asked = Number((await request.json().catch(() => ({})))?.days);
  const daysBack =
    Number.isInteger(asked) && asked > 0 ? Math.min(asked, MAX_DAYS_BACK) : DAYS_BACK;
  const end = new Date();
  const start = new Date(end.getTime() - daysBack * 86_400_000);
  const url = `https://www.banxico.org.mx/SieAPIRest/service/v1/series/${FIX_SERIES}/datos/${isoDay(start)}/${isoDay(end)}`;
  const response = await fetch(url, {
    headers: { 'Bmx-Token': token, Accept: 'application/json' },
  });
  if (!response.ok) return new Response(`Banxico ${response.status}`, { status: 502 });
  const body = (await response.json()) as SieResponse;
  const rates = (body.bmx.series[0]?.datos ?? [])
    // "N/E" = no rate that day (weekend, holiday).
    .filter((d) => /^\d+(\.\d+)?$/.test(d.dato))
    .map((d) => ({ date: toDay(d.fecha), rate: d.dato }));

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey);
  const { data: users, error: usersError } = await admin.auth.admin.listUsers();
  if (usersError) return new Response(usersError.message, { status: 500 });

  const now = Date.now();
  for (const user of users.users) {
    for (const rate of rates) {
      const { data: seq, error: seqError } = await admin.rpc('next_sync_seq');
      // Without a sequence number the row would never reach the app's pull.
      if (seqError || seq == null) {
        return new Response(seqError?.message ?? 'next_sync_seq returned nothing', { status: 500 });
      }
      const { error } = await admin.from('fx_rates').upsert(
        {
          owner_id: user.id,
          date: rate.date,
          base: 'USD',
          quote: 'MXN',
          rate: rate.rate,
          source: 'banxico',
          updated_at: now,
          server_seq: seq,
        },
        { onConflict: 'owner_id,date,base,quote,source' },
      );
      if (error) return new Response(error.message, { status: 500 });
    }
  }
  return Response.json({ rates: rates.length, users: users.users.length });
});
