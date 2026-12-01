-- backup_runs is readable by every signed-in account (backup_runs_read is `using (true)`), so
-- limit authenticated to the status the app shows (Flow 9 H). object_key (where the backup sits in
-- S3) and error (a failed command's message) stay with the owner: Lambda logs and the dashboard.
revoke select on public.backup_runs from authenticated;
grant select (id, started_at, finished_at, ok, bytes) on public.backup_runs to authenticated;
