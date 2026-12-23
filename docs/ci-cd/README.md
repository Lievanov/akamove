# RitmoPass CI/CD

**Status: plan, nothing is built yet.** There is no Dockerfile, no GitHub workflow and no GCP
setup in this repo.

- **Pipeline:** GitHub Actions
- **Hosting:** Google Cloud (Cloud Run + Cloud SQL), no Firebase. Launch work: `backlog/005-production-launch.md`
- **Order:** removing Supabase completely (`backlog/009-leave-supabase.md`) happens before launch and
  before any studio signs up. Until it's done, the app needs the Supabase variables below.

## Environments

| | Staging | Production |
|---|---|---|
| Branch | `staging` | `main` |
| GCP project | Its own | Its own |
| Deploy | Automatic on merge | After manual approval |
| Stripe | Sandbox keys | Live keys |
| Wompi | Test payments accepted | Real payments only |

Use the same region for everything. Proposed: `us-east1` (not final).

## Branches and merging

| PR | Merge method | Why |
|---|---|---|
| Feature → `staging` | Rebase | Linear history |
| `staging` → `main` | Merge commit | GitHub's rebase creates new commit IDs, so the two branches would diverge |
| Hotfix → `main` | Merge commit | Then merge `main` back into `staging` |

Set with a GitHub ruleset on each branch: PR required, PR checks must pass, only the merge method
above, no force pushes. A solo maintainer needs 0 required PR approvals (you can't approve your own PR).
Don't require branches to be up to date on `main`: each release's merge commit exists only there.

## Pipeline

### 1. Pull request (to `staging` or `main`)
1. `npm run lint`
2. `npm run i18n:check`
3. `npm run build`
4. `npm test`: the full Playwright suite. Needs Docker and a local Supabase on the runner until
   the migration
5. `npx expo export` in `mobile/`, only when `mobile/` changed

The full suite runs here and not against staging: the specs use local Supabase and Mailpit
addresses, and the seed script refuses any host but localhost.

### 2. Push to `staging`
1. Build the image and push it to Artifact Registry
2. Run the database migrations
3. Deploy to Cloud Run
4. Smoke check the deployed URL: login, dashboard, public schedule, sandbox checkout
5. On failure, roll back to the previous Cloud Run revision

### 3. Push to `main`
1. Build the image and push it
2. List the pending migrations
3. **Wait for manual approval** (GitHub environment `production`)
4. Run the database migrations
5. Deploy to Cloud Run
6. Read-only smoke check
7. On failure, roll back to the previous Cloud Run revision

### Rules
- `NEXT_PUBLIC_*` values are baked in at build time: build one image per environment.
- Rolling back a revision doesn't roll back the database. Migrations must work with the previous
  app version: add first, remove in a later release.
- Never delete or recreate the production database from the pipeline.
- Never run reset or seed scripts against a cloud database.
- The repo is public: never expose secrets to workflows triggered by PRs from forks.
- Required reviewers on a GitHub environment are free for public repos. On a private repo they need
  GitHub Enterprise; use a manually started production workflow instead.

## GCP services

| Service | Use | Notes |
|---|---|---|
| Cloud Run `web` | Next.js app: pages, API routes and login (Better Auth) | Min instances 0, low max instances |
| Cloud SQL | Postgres 17, `db-f1-micro`, 10 GB | Enterprise edition; backups and deletion protection on; flag `cloudsql.enable_pg_cron=on` |
| Cloud KMS | Encrypts studios' own payment keys | Replaces the planned Supabase Vault |
| Artifact Registry | Docker images | Cleanup policy: keep the last few |
| Secret Manager | Secrets listed below | |
| Cloud Scheduler | Daily 09:00 UTC `GET /api/billing/reconcile` | Header `Authorization: Bearer $CRON_SECRET`; replaces `vercel.json` |
| Cloud Logging / Monitoring | Alerts for 5xx and failed jobs | |
| Budget alert | One per project | |
| Workload Identity Federation | GitHub Actions → GCP | No service account JSON keys |

Connect to Cloud SQL with Cloud Run's built-in connection, and keep DB pools small.

Outside Google Cloud: GitHub Actions, and Resend for email (Google Cloud has no email service).

Not needed now: PostgREST, Identity Platform, Kubernetes, Terraform, load balancer, VPC connector, Redis.

## Environment variables

`*` = removed by backlog 009. Expected in their place (final names set there): database connections for
the app and for server jobs, the Better Auth secret and URL, the Google OAuth client ID and secret,
and the Resend API key.

| Kind | Variables |
|---|---|
| Build + runtime | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`\*, `NEXT_PUBLIC_SUPABASE_ANON_KEY`\* |
| Secret | `SUPABASE_SERVICE_ROLE_KEY`\*, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `WOMPI_API_SECRET` |
| Plain | `STRIPE_PORTAL_CONFIGURATION_ID`, `WOMPI_APP_ID`, `DEFAULT_MARKET` (optional) |
| Optional overrides | `WOMPI_API_URL`, `WOMPI_TOKEN_URL` |
| Never in production | `WOMPI_FAKE`, `WOMPI_ALLOW_TEST`, `MARKET_OVERRIDE` |

`lib/wompi/client.js` also accepts `WOMPI_CLIENT_ID` and `WOMPI_CLIENT_SECRET`, and they win if both
names are set. Set only one pair.

## Must fix before production

- [ ] **Test payments would be accepted.** `lib/wompi/apply.js` and `lib/wompi/client.js` detect
      production with `VERCEL_ENV === "production"`, which is unset on GCP. Use `APP_ENV=production`,
      set on the production service.
- [ ] **Scheduled database jobs are missing.** `supabase/migrations` doesn't schedule
      `expire-due-trials` (hourly, :00) or `auto-create-periods` (hourly, :10). Create both in each
      database.
- [ ] **Two migration folders.** `api/db/migrations` is run by hand and `supabase/migrations` is its
      copy for tests. Pick one source before the pipeline runs migrations.
- [ ] **`.env.test` isn't in git.** CI needs a committed template or a step that creates it.

## Open issues

1. **Better Auth and Kysely passed locally** (`poc/009`). Real Cloud SQL and Google sign-in are still to be checked.
2. **`db-f1-micro` in production.** It is a shared-core machine meant for testing, reported as
   outside the Cloud SQL SLA (confirm on Google's SLA page) and with a low connection limit. Fine for
   staging; consider a dedicated-core machine for production.

## Order of work

- [ ] 1. PR checks and branch rulesets (independent of hosting)
- [ ] 2. Proof of concept (009, phase 0): local part done
- [ ] 3. Queries, login and database off Supabase (009, phases 1–3), and the `APP_ENV` fix
- [ ] 4. Staging: GCP project, database, deploy + smoke check
- [ ] 5. Production: GCP project, approval gate, scheduler, alerts, budget
