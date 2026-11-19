-- The devices table relied on Supabase's default privileges for `authenticated`. Projects created
-- since late 2026 (runa-prod) no longer get them, so register_device / check_in_device /
-- list_devices / sign_out_device (security invoker) failed with 42501 and Restoring stopped.
-- Grant explicitly, like the sync tables; RLS (devices_owner) still limits rows to the owner.
grant select, insert, update on public.devices to authenticated;
