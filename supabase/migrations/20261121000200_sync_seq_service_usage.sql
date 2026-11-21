-- next_sync_seq() runs with the caller's rights (nextval on public.sync_seq), so the fx-banxico
-- job's service_role also needs usage on the sequence (runa-prod grants none by default).
grant usage on sequence public.sync_seq to service_role;
