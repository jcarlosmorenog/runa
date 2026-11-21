-- Local stack only (runs on `supabase db reset` / first `supabase start`; never pushed): the last
-- step to match runa-prod's grants. With auto_expose_new_tables = false the local stack still
-- gives anon / authenticated / service_role UPDATE on new sequences, which is enough for nextval();
-- runa-prod gives none, so a job missing `grant usage on sequence` would pass here and fail there.
-- `pnpm test:grants` relies on this.
alter default privileges for role postgres in schema public
  revoke update on sequences from anon, authenticated, service_role;
revoke update on all sequences in schema public from anon, authenticated, service_role;
