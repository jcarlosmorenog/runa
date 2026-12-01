# Setting up Runa on a new machine

Everything needed to go from a fresh clone to developing, testing, releasing and checking
backups. Secrets never live in the repo: this page says where each one comes from.

## Tools

| Tool                     | Notes                                                                           |
| ------------------------ | ------------------------------------------------------------------------------- |
| Node 24, pnpm 11         | `packageManager` in package.json pins pnpm                                      |
| Docker                   | runs the local Supabase stack                                                   |
| Supabase CLI ≥ 3.0       | CI pins 3.0.0. `supabase login` once per machine                                |
| Xcode + an iOS simulator | for `pnpm ios` (dev client)                                                     |
| Maestro                  | e2e flows in `e2e/`                                                             |
| EAS CLI                  | run as `npx eas-cli@latest …`: `eas.json` needs ≥ 27, an old global `eas` fails |
| AWS CLI + SAM CLI        | nightly backup stack (`infra/backup`)                                           |
| age                      | decrypting backups                                                              |

## Environments

| Name      | Supabase                                                                          | Used by                                                                                                         |
| --------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| local     | `supabase start` (127.0.0.1:54321)                                                | tests, grants guard, restore drills. Grants match prod (`auto_expose_new_tables = false` + `supabase/seed.sql`) |
| runa-dev  | `cdxjmdpycjcalteaimal` (Free plan: pauses when idle, restore it in the dashboard) | dev client, EAS `development` and `preview`                                                                     |
| Runa Prod | `lvzfxzymhooyksnhsnas`                                                            | EAS `production` → TestFlight                                                                                   |

runa-dev predates Supabase's change to default privileges, so its roles hold more than
`supabase/grants.json` lists and `pnpm test:grants --remote=cdxjmdpycjcalteaimal` reports
extras only (nothing missing). The local stack is the faithful copy of prod's grants.

**Supabase CLI v3 targets the local stack by default.** Always pass `--remote=<ref>` for a hosted
project (a bare `--remote` means the linked one, runa-dev). Hosted migrations need `--yes` after a
`--dry-run`; agent runs can't confirm the prompt.

## Secrets and where they come from

| What                                                     | Where it lives                        | How to get it on a new machine                                                                                     |
| -------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `.env.local` (app → Supabase URL + publishable key)      | EAS environment variables             | `npx eas-cli@latest env:pull --environment development`                                                            |
| Supabase API keys for scripts                            | Supabase                              | read at runtime from the CLI (`supabase login`); never written to disk                                             |
| `supabase/.temp/project-ref`                             | generated                             | `supabase link --project-ref cdxjmdpycjcalteaimal` (runa-dev)                                                      |
| `supabase/.env` (Gmail SMTP for runa-dev sign-in emails) | owner                                 | optional: only used by `supabase config push` for runa-dev. e2e reads the code from the admin API instead of email |
| `BANXICO_TOKEN`, `FX_CRON_SECRET`                        | Supabase secrets + Vault, per project | already set on prod; see `supabase/README.md` step 6 for a new project                                             |
| AWS credentials                                          | owner's AWS account, IAM user         | `aws login --profile runa`                                                                                         |
| Backup DB URL, alert email                               | SSM Parameter Store (`/runa/prod/…`)  | nothing to do locally                                                                                              |
| **age private key** (decrypts backups)                   | owner's password manager              | `~/.config/age/runa-backup.txt`, `chmod 600`. Without it no backup can be restored                                 |
| App Store / signing                                      | EAS (remote credentials)              | nothing to do locally                                                                                              |

## Fresh clone

```bash
pnpm install
npx eas-cli@latest env:pull --environment development   # .env.local → runa-dev
supabase link --project-ref cdxjmdpycjcalteaimal
supabase start

pnpm typecheck && pnpm lint && pnpm test
pnpm test:grants                 # local stack
pnpm test:supabase --local       # live suite, local stack
pnpm test:supabase               # live suite, runa-dev

pnpm ios                         # build the dev client, run on the simulator
```

## Releasing

EAS builds, the `production` environment points at Runa Prod, distribution is TestFlight.
`appVersionSource` is remote: bump `version` in `app.config.ts` for a new marketing version, the
build number auto-increments.

```bash
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios --profile production
```

Before pushing migrations to prod: `pnpm backup:prod`, then
`supabase db push --remote=lvzfxzymhooyksnhsnas --dry-run`, then the same with `--yes`, then
`pnpm test:grants --remote=lvzfxzymhooyksnhsnas`.

## Backups

**Nightly (AWS, stack `runa-prod-backup`, us-east-1):** an EventBridge schedule runs the
`runa-prod-backup` Lambda at 00:00 America/Mexico_City. It dumps prod as `runa_backup`
(read-only), packs `schema.sql`, `data.sql`, `manifest.json` into a tar.gz, encrypts it to the
owner's age public key and writes `daily/` (kept 31 days) and, on the 1st, `monthly/` (366 days),
then records a row in `public.backup_runs`. Alarms `runa-prod-backup-failed` and
`runa-prod-backup-missed` email the owner; a monthly reminder asks for a restore drill.

Check it:

```bash
export AWS_PROFILE=runa AWS_REGION=us-east-1
BUCKET=$(aws cloudformation describe-stack-resource --stack-name runa-prod-backup \
  --logical-resource-id BackupBucket --query StackResourceDetail.PhysicalResourceId --output text)
aws s3 ls "s3://$BUCKET/daily/"
aws cloudwatch describe-alarms --alarm-name-prefix runa-prod-backup \
  --query 'MetricAlarms[].[AlarmName,StateValue]' --output text
supabase db query --remote=lvzfxzymhooyksnhsnas --read-only \
  "select started_at, ok, bytes from public.backup_runs order by id desc limit 7"
```

Deploy changes: `cd infra/backup && sam build && sam deploy --parameter-overrides GitSha=$(git rev-parse --short HEAD)`.

**Manual (before a deploy):** `pnpm backup:prod` writes schema + data to `../backups/runa-prod/`
(outside the repo, owner-only) and checks row counts against prod.

**Restore drill (local stack only):**

```bash
# A nightly backup: decrypt and unpack
aws s3 cp "s3://$BUCKET/daily/<file>.tar.gz.age" /tmp/runa-drill/
age -d -i ~/.config/age/runa-backup.txt /tmp/runa-drill/<file>.tar.gz.age | tar -xz -C /tmp/runa-drill

# Load it: migrations from a reset, then the data (it disables triggers while loading)
supabase db reset --local
docker exec -i $(docker ps --format '{{.Names}}' | grep supabase_db) \
  psql -U postgres -v ON_ERROR_STOP=1 -q < /tmp/runa-drill/data.sql
# Compare row counts with manifest.json, then wipe: supabase db reset --local; rm -rf /tmp/runa-drill
```

The same `psql` step loads a `pnpm backup:prod` data file.
