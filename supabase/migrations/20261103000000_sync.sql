-- Runa sync (Notion · Architecture: Offline, Sync & Security). Mirrors the app's SQLite schema
-- (same ids and column names) plus owner_id and server_seq. Whole aggregates travel through
-- push_changes / pull_changes; last write wins on updated_at; every table has RLS on owner_id.
-- NOT YET RUN against a database (needs the Supabase CLI + Docker, Build plan §1).

create sequence public.sync_seq;

create table public.categories (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  name_key text not null,
  type text not null,
  parent_id text,
  icon text not null,
  color text not null,
  hidden boolean not null default false,
  sort_order integer not null default 0,
  built_in text,
  seed_key text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null
);

create table public.accounts (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  type text not null,
  currency text not null,
  institution text,
  icon text not null,
  color text not null,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null
);

create table public.credit_card_terms (
  account_id text primary key references public.accounts on delete cascade,
  owner_id uuid not null default auth.uid(),
  credit_limit_minor bigint,
  statement_day integer not null check (statement_day between 1 and 31),
  due_day integer not null check (due_day between 1 and 31),
  last4 text,
  statement_override_minor bigint,
  statement_override_for text
);

create table public.loan_terms (
  account_id text primary key references public.accounts on delete cascade,
  owner_id uuid not null default auth.uid(),
  annual_rate text not null,
  interest_vat_rate text not null,
  method text not null default 'fixed_payment',
  payment_minor bigint not null,
  term_months integer,
  payments_before integer not null default 0 check (payments_before >= 0),
  pay_from_account_id text
);

create table public.asset_terms (
  account_id text primary key references public.accounts on delete cascade,
  owner_id uuid not null default auth.uid(),
  asset_kind text not null,
  purchase_price_minor bigint,
  acquired_on text,
  linked_loan_id text,
  borrower text,
  lending_rate text,
  expected_repayment_on text
);

create table public.investment_terms (
  account_id text primary key references public.accounts on delete cascade,
  owner_id uuid not null default auth.uid(),
  track_by text not null
);

create table public.schedules (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  frequency text not null,
  rrule text,
  amount_varies boolean not null default false,
  loan_account_id text,
  occurrences_left integer,
  end_date text,
  keep_repeating boolean not null default false,
  template text not null,
  start_on text,
  next_index integer,
  next_date text not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null
);

create table public.transactions (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  seq integer not null,
  kind text not null,
  occurred_on text not null,
  occurred_at bigint not null,
  time_zone text not null,
  status text not null,
  description text not null default '',
  label_category_id text,
  fx_base text,
  fx_quote text,
  fx_rate text,
  source text not null default 'manual',
  schedule_id text,
  installment_months integer,
  installment_first_statement text,
  investment text,
  category_source text,
  category_confidence double precision,
  category_model_version text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null
);

create table public.postings (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  transaction_id text not null references public.transactions on delete cascade,
  line integer not null,
  account_id text,
  category_id text,
  system_account text,
  amount_minor bigint not null check (amount_minor <> 0),
  currency text not null,
  amount_base_minor bigint,
  role text,
  unique (transaction_id, line),
  check ((account_id is not null)::int + (category_id is not null)::int
    + (system_account is not null)::int = 1)
);

create table public.fx_rates (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  date text not null,
  base text not null,
  quote text not null,
  rate text not null,
  source text not null,
  updated_at bigint not null,
  server_seq bigint not null,
  primary key (owner_id, date, base, quote, source)
);

-- Hard deletes (fx rates) travel as tombstones; purged after 90 days (Architecture · Sync 6).
create table public.sync_tombstones (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  entity text not null,
  id text not null,
  updated_at bigint not null,
  server_seq bigint not null,
  primary key (owner_id, entity, id)
);

create index on public.categories (owner_id, server_seq);
create index on public.accounts (owner_id, server_seq);
create index on public.schedules (owner_id, server_seq);
create index on public.transactions (owner_id, server_seq);
create index on public.fx_rates (owner_id, server_seq);
create index on public.sync_tombstones (owner_id, server_seq);
create index on public.postings (transaction_id);

-- RLS: each row belongs to the signed-in owner (R1: one user, but never trust the client).
do $$
declare t text;
begin
  foreach t in array array['categories', 'accounts', 'credit_card_terms', 'loan_terms',
    'asset_terms', 'investment_terms', 'schedules', 'transactions', 'postings', 'fx_rates',
    'sync_tombstones']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated '
      'using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage on sequence public.sync_seq to authenticated;

-- The oldest app protocol the server accepts (Flow 9 H · App too old).
create or replace function public.check_protocol(protocol int) returns void
language plpgsql immutable as $$
begin
  if protocol < 1 then
    raise exception 'runa_protocol: update Runa to keep syncing';
  end if;
end $$;

/**
 * Upserts whole aggregates in one transaction. Last write wins per aggregate; a transaction whose
 * postings don't balance per currency is refused (listed in the result), the rest goes through.
 */
create or replace function public.push_changes(batch jsonb, protocol int) returns jsonb
language plpgsql security invoker as $$
declare
  rec jsonb;
  rec_entity text;
  rec_id text;
  stamp bigint;
  data jsonb;
  existing bigint;
  rejected jsonb := '[]'::jsonb;
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'jwt expired' using errcode = '28000';
  end if;
  perform public.check_protocol(protocol);
  for rec in select * from jsonb_array_elements(batch) loop
    rec_entity := rec->>'entity';
    rec_id := rec->>'id';
    stamp := (rec->>'updated_at')::bigint;
    data := nullif(rec->'data', 'null'::jsonb);  -- a delete sends JSON null

    -- Last write wins: an older version than the server's changes nothing.
    existing := case rec_entity
      when 'category' then (select updated_at from public.categories where id = rec_id)
      when 'account' then (select updated_at from public.accounts where id = rec_id)
      when 'schedule' then (select updated_at from public.schedules where id = rec_id)
      when 'transaction' then (select updated_at from public.transactions where id = rec_id)
      else (select updated_at from public.sync_tombstones
            where owner_id = me and sync_tombstones.entity = 'fx_rate' and id = rec_id)
    end;
    if existing is not null and existing > stamp then
      continue;
    end if;

    if rec_entity = 'transaction' and data is not null and exists (
      select 1 from jsonb_to_recordset(data->'postings') as p(currency text, amount_minor bigint)
      group by p.currency having sum(p.amount_minor) <> 0
    ) then
      rejected := rejected || jsonb_build_object('entity', rec_entity, 'id', rec_id, 'code', 'unbalanced');
      continue;
    end if;

    if rec_entity = 'category' then
      insert into public.categories
        select (jsonb_populate_record(null::public.categories,
          (data->'row') || jsonb_build_object('owner_id', me, 'server_seq', nextval('public.sync_seq')))).*
      on conflict (id) do update set (name, name_key, type, parent_id, icon, color, hidden,
        sort_order, built_in, seed_key, created_at, updated_at, deleted_at, server_seq) =
        (excluded.name, excluded.name_key, excluded.type, excluded.parent_id, excluded.icon,
         excluded.color, excluded.hidden, excluded.sort_order, excluded.built_in, excluded.seed_key,
         excluded.created_at, excluded.updated_at, excluded.deleted_at, excluded.server_seq)
        where categories.owner_id = me;
    elsif rec_entity = 'account' then
      insert into public.accounts
        select (jsonb_populate_record(null::public.accounts,
          (data->'row') || jsonb_build_object('owner_id', me, 'server_seq', nextval('public.sync_seq')))).*
      on conflict (id) do update set (name, type, currency, institution, icon, color, archived,
        sort_order, created_at, updated_at, deleted_at, server_seq) =
        (excluded.name, excluded.type, excluded.currency, excluded.institution, excluded.icon,
         excluded.color, excluded.archived, excluded.sort_order, excluded.created_at,
         excluded.updated_at, excluded.deleted_at, excluded.server_seq)
        where accounts.owner_id = me;
      delete from public.credit_card_terms where account_id = rec_id;
      delete from public.loan_terms where account_id = rec_id;
      delete from public.asset_terms where account_id = rec_id;
      delete from public.investment_terms where account_id = rec_id;
      if jsonb_typeof(data->'credit_card_terms') = 'object' then
        insert into public.credit_card_terms select (jsonb_populate_record(
          null::public.credit_card_terms, (data->'credit_card_terms') || jsonb_build_object('owner_id', me))).*;
      end if;
      if jsonb_typeof(data->'loan_terms') = 'object' then
        insert into public.loan_terms select (jsonb_populate_record(
          null::public.loan_terms, (data->'loan_terms') || jsonb_build_object('owner_id', me))).*;
      end if;
      if jsonb_typeof(data->'asset_terms') = 'object' then
        insert into public.asset_terms select (jsonb_populate_record(
          null::public.asset_terms, (data->'asset_terms') || jsonb_build_object('owner_id', me))).*;
      end if;
      if jsonb_typeof(data->'investment_terms') = 'object' then
        insert into public.investment_terms select (jsonb_populate_record(
          null::public.investment_terms, (data->'investment_terms') || jsonb_build_object('owner_id', me))).*;
      end if;
    elsif rec_entity = 'schedule' then
      insert into public.schedules
        select (jsonb_populate_record(null::public.schedules,
          (data->'row') || jsonb_build_object('owner_id', me, 'server_seq', nextval('public.sync_seq')))).*
      on conflict (id) do update set (frequency, rrule, amount_varies, loan_account_id,
        occurrences_left, end_date, keep_repeating, template, start_on, next_index, next_date,
        created_at, updated_at, deleted_at, server_seq) =
        (excluded.frequency, excluded.rrule, excluded.amount_varies, excluded.loan_account_id,
         excluded.occurrences_left, excluded.end_date, excluded.keep_repeating, excluded.template,
         excluded.start_on, excluded.next_index, excluded.next_date, excluded.created_at,
         excluded.updated_at, excluded.deleted_at, excluded.server_seq)
        where schedules.owner_id = me;
    elsif rec_entity = 'transaction' then
      insert into public.transactions
        select (jsonb_populate_record(null::public.transactions,
          (data->'row') || jsonb_build_object('owner_id', me, 'server_seq', nextval('public.sync_seq')))).*
      on conflict (id) do update set (seq, kind, occurred_on, occurred_at, time_zone, status,
        description, label_category_id, fx_base, fx_quote, fx_rate, source, schedule_id,
        installment_months, installment_first_statement, investment, category_source,
        category_confidence, category_model_version, created_at, updated_at, deleted_at,
        server_seq) =
        (excluded.seq, excluded.kind, excluded.occurred_on, excluded.occurred_at,
         excluded.time_zone, excluded.status, excluded.description, excluded.label_category_id,
         excluded.fx_base, excluded.fx_quote, excluded.fx_rate, excluded.source,
         excluded.schedule_id, excluded.installment_months, excluded.installment_first_statement,
         excluded.investment, excluded.category_source, excluded.category_confidence,
         excluded.category_model_version, excluded.created_at, excluded.updated_at,
         excluded.deleted_at, excluded.server_seq)
        where transactions.owner_id = me;
      delete from public.postings where transaction_id = rec_id;
      insert into public.postings
        select (jsonb_populate_record(null::public.postings, p || jsonb_build_object('owner_id', me))).*
        from jsonb_array_elements(coalesce(data->'postings', '[]'::jsonb)) as p;
    elsif rec_entity = 'fx_rate' then
      if data is null then
        delete from public.fx_rates
          where owner_id = me and date || ':' || base || ':' || quote || ':' || source = rec_id;
        insert into public.sync_tombstones (owner_id, entity, id, updated_at, server_seq)
          values (me, 'fx_rate', rec_id, stamp, nextval('public.sync_seq'))
          on conflict (owner_id, entity, id) do update
          set updated_at = excluded.updated_at, server_seq = excluded.server_seq;
      else
        insert into public.fx_rates
          select (jsonb_populate_record(null::public.fx_rates,
            (data->'row') || jsonb_build_object('owner_id', me, 'server_seq', nextval('public.sync_seq')))).*
        on conflict (owner_id, date, base, quote, source) do update
          set rate = excluded.rate, updated_at = excluded.updated_at, server_seq = excluded.server_seq;
        delete from public.sync_tombstones
          where owner_id = me and sync_tombstones.entity = 'fx_rate' and id = rec_id;
      end if;
    end if;
  end loop;
  return jsonb_build_object('rejected', rejected);
end $$;

/** Aggregates changed after `since`, oldest first, as the app's rows (column names). */
create or replace function public.pull_changes(since bigint, max_records int, protocol int)
returns jsonb language plpgsql security invoker stable as $$
declare
  page jsonb;
  last bigint;
  more boolean;
begin
  perform public.check_protocol(protocol);
  with changed as (
    select 'category' as entity, c.id, c.updated_at, c.deleted_at is not null as deleted,
      jsonb_build_object('row', to_jsonb(c) - 'owner_id' - 'server_seq') as data, c.server_seq
    from public.categories c where c.server_seq > since
    union all
    select 'account', a.id, a.updated_at, a.deleted_at is not null,
      jsonb_build_object(
        'row', to_jsonb(a) - 'owner_id' - 'server_seq',
        'credit_card_terms', (select to_jsonb(t) - 'owner_id' from public.credit_card_terms t where t.account_id = a.id),
        'loan_terms', (select to_jsonb(t) - 'owner_id' from public.loan_terms t where t.account_id = a.id),
        'asset_terms', (select to_jsonb(t) - 'owner_id' from public.asset_terms t where t.account_id = a.id),
        'investment_terms', (select to_jsonb(t) - 'owner_id' from public.investment_terms t where t.account_id = a.id)),
      a.server_seq
    from public.accounts a where a.server_seq > since
    union all
    select 'schedule', s.id, s.updated_at, s.deleted_at is not null,
      jsonb_build_object('row', to_jsonb(s) - 'owner_id' - 'server_seq'), s.server_seq
    from public.schedules s where s.server_seq > since
    union all
    select 'transaction', x.id, x.updated_at, x.deleted_at is not null,
      jsonb_build_object(
        'row', to_jsonb(x) - 'owner_id' - 'server_seq',
        'postings', coalesce((select jsonb_agg(to_jsonb(p) - 'owner_id' order by p.line)
          from public.postings p where p.transaction_id = x.id), '[]'::jsonb)),
      x.server_seq
    from public.transactions x where x.server_seq > since
    union all
    select 'fx_rate', r.date || ':' || r.base || ':' || r.quote || ':' || r.source, r.updated_at,
      false, jsonb_build_object('row', to_jsonb(r) - 'owner_id' - 'server_seq'), r.server_seq
    from public.fx_rates r where r.server_seq > since
    union all
    select t.entity, t.id, t.updated_at, true, null, t.server_seq
    from public.sync_tombstones t where t.server_seq > since
  ),
  ordered as (
    select * from changed order by server_seq limit max_records + 1
  )
  select
    coalesce(jsonb_agg(jsonb_build_object('entity', entity, 'id', id, 'updated_at', updated_at,
      'deleted', deleted, 'data', data) order by server_seq)
      filter (where rn <= max_records), '[]'::jsonb),
    max(server_seq) filter (where rn <= max_records),
    count(*) > max_records
  into page, last, more
  from (select ordered.*, row_number() over (order by server_seq) as rn from ordered) numbered;

  return jsonb_build_object('records', page, 'cursor', last, 'has_more', more);
end $$;

grant execute on function public.push_changes(jsonb, int) to authenticated;
grant execute on function public.pull_changes(bigint, int, int) to authenticated;

-- The FX Edge Function (service role) stamps each rate with the next sync position.
create or replace function public.next_sync_seq() returns bigint
language sql as $$ select nextval('public.sync_seq') $$;
revoke execute on function public.next_sync_seq() from public, anon, authenticated;
