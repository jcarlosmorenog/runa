-- Flow 9 J · Devices: each signed-in install of Runa (its install id), with the server's times.
-- Signing another device out marks it; that device learns it on its next check-in (before it
-- syncs) and clears itself. Signing in again on it lists it again.

create table public.devices (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  signed_in_at bigint not null,
  last_synced_at bigint,
  signed_out_at bigint
);

alter table public.devices enable row level security;
create policy devices_owner on public.devices for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke all on public.devices from anon;

create function public.epoch_ms() returns bigint
language sql stable as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

/** After a code is verified: this install is listed (again) as signed in. */
create function public.register_device(device_id text, device_name text) returns void
language plpgsql security invoker as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'jwt expired' using errcode = '28000';
  end if;
  insert into public.devices (id, owner_id, name, signed_in_at)
    values (device_id, me, device_name, public.epoch_ms())
  on conflict (id) do update
    set name = excluded.name, signed_in_at = excluded.signed_in_at, signed_out_at = null
    where devices.owner_id = me;
end $$;

/** Before each sync: stamps the last sync; true = another device signed this one out. */
create function public.check_in_device(device_id text, device_name text) returns boolean
language plpgsql security invoker as $$
declare
  me uuid := auth.uid();
  now_ms bigint := public.epoch_ms();
  signed_out boolean;
begin
  if me is null then
    raise exception 'jwt expired' using errcode = '28000';
  end if;
  select d.signed_out_at is not null into signed_out from public.devices d where d.id = device_id;
  if signed_out then
    return true;
  end if;
  insert into public.devices (id, owner_id, name, signed_in_at, last_synced_at)
    values (device_id, me, device_name, now_ms, now_ms)
  on conflict (id) do update set name = excluded.name, last_synced_at = excluded.last_synced_at
    where devices.owner_id = me;
  return false;
end $$;

/** Signed-in devices, most recently synced first. */
create function public.list_devices() returns jsonb
language sql security invoker stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'name', d.name, 'signed_in_at', d.signed_in_at,
      'last_synced_at', d.last_synced_at)
    order by d.last_synced_at desc nulls last, d.signed_in_at desc), '[]'::jsonb)
  from public.devices d
  where d.signed_out_at is null
$$;

create function public.sign_out_device(device_id text) returns void
language sql security invoker as $$
  update public.devices set signed_out_at = public.epoch_ms()
  where id = device_id and owner_id = auth.uid()
$$;

revoke execute on function public.epoch_ms() from public, anon;
revoke execute on function public.register_device(text, text) from public, anon;
revoke execute on function public.check_in_device(text, text) from public, anon;
revoke execute on function public.list_devices() from public, anon;
revoke execute on function public.sign_out_device(text) from public, anon;
grant execute on function public.epoch_ms() to authenticated;
grant execute on function public.register_device(text, text) to authenticated;
grant execute on function public.check_in_device(text, text) to authenticated;
grant execute on function public.list_devices() to authenticated;
grant execute on function public.sign_out_device(text) to authenticated;
