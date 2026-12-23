---
status: idea
priority: high
depends_on: [001-punch-pass, 002-same-period-and-auto-create, 006-security-privacy-compliance, 007-spanish-and-wompi, 009-leave-supabase, 010-limited-classes-and-booking, 012-n1co-payments, 013-student-web-portal]
---
# Production launch (Google Cloud)

## Goal
Move the app from the dev setup (Vercel Hobby + hosted Supabase) to production on **Google Cloud**
before the first paying studio: Cloud Run for the app, Cloud SQL for the database. No Firebase and
no Supabase (decided 2026-12-22). Removing Supabase is 009 and comes first. Services,
variables and the deploy pipeline: `docs/ci-cd/README.md`.

The daily `/api/billing/reconcile` cron in `vercel.json` moves to Cloud Scheduler. The route already
checks `Authorization: Bearer $CRON_SECRET`, so it can be called unchanged.

## Required before launch (decided 2026-12-22)
- Booking, including students booking for themselves: 010, all steps
- Student website: 013, all phases
- Students pay online, each studio with its own connected account: 007 phase 5 and 013 phase 4
- Both Wompi and N1co: 012 A and B

## Stories — hosting
- [ ] Two GCP projects, staging and production, each with a budget alert
- [ ] PR checks and branch rulesets on GitHub
- [ ] Dockerfile; one image per environment (`NEXT_PUBLIC_*` values are baked in at build time)
- [ ] Workload Identity Federation for GitHub Actions; secrets in Secret Manager
- [ ] Staging: automatic deploy from `staging`, then a smoke check
- [ ] Production: deploy from `main` after manual approval, then a smoke check
- [ ] Set `APP_ENV=production` in production (read by `lib/env.js` since 007); otherwise it accepts
      test payments
- [ ] Cloud Scheduler job: daily 09:00 UTC `GET /api/billing/reconcile` with the `CRON_SECRET` bearer header
- [ ] The same for the two jobs added in 007: `/api/payments/reconcile` and `/api/emails/reminders`
      (times in `vercel.json`)
- [ ] Custom domain + SSL; switch DNS once the Cloud Run URL is verified
- [ ] Remove `vercel.json` and update the Vercel references in CLAUDE.md and backlog 002

## Stories — database and auth
- [ ] 009 is done, and production runs on its own Cloud SQL instance
- [ ] Production domain set in the auth redirect URLs and the Google OAuth client
- [ ] All migrations applied by the pipeline and the verification scripts pass

## Stories — Stripe
- [ ] Switch to live-mode keys and run `npm run stripe:setup` against live mode
- [ ] Live webhook endpoint at the production domain; store its signing secret as `STRIPE_WEBHOOK_SECRET`
- [ ] Stripe Tax registrations and live customer portal configuration

## Stories — launch checks
- [ ] Smoke test in production: sign-up → trial → checkout → webhook → plan change → cancel
- [ ] A real student payment to a studio's own connected account, once with Wompi and once with N1co: the pass or payment appears, once
- [ ] Error monitoring/logging (Cloud Logging alerts on 5xx at minimum)
- [ ] Privacy policy and terms pages live (also needed by 013 and 003) — see 006 Phase 4

## Open questions
- Which region, given that the first studios are in El Salvador? Proposed: `us-east1`
- Launch before the studio app (003, PWA) and check-in (004), or wait for them? The native app (015) is paused and doesn't hold the launch
