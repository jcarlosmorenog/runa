-- fx-banxico writes rates for every user as service_role. Projects created since late 2026
-- (runa-prod) give service_role no table privileges by default, so its upsert failed with 42501
-- and next_sync_seq() was out of reach. Grant only what that job needs.
grant select, insert, update on public.fx_rates to service_role;
grant execute on function public.next_sync_seq() to service_role;
