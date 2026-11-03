-- Sync is for signed-in users only. Functions are executable by PUBLIC by default and Supabase
-- also grants anon, so a client whose session had dropped could pull and read "nothing on the
-- server" (Restoring would then treat a returning user as new). Now anon gets a 401, which the
-- app reads as "signed out" (Flow 9 H). Found by the live tests on runa-dev.
revoke execute on function public.push_changes(jsonb, int) from public, anon;
revoke execute on function public.pull_changes(bigint, int, int) from public, anon;
revoke execute on function public.check_protocol(int) from public, anon;
grant execute on function public.check_protocol(int) to authenticated;
