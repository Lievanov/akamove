# Proof of concept: RitmoPass without Supabase (backlog 009, phase 0)

Throwaway code. The main app doesn't use it. Result on 2026-12-22: **works locally**; Cloud SQL and a
real Google sign-in are still to be checked.

## Run it
Needs Docker, and `npm install` in the repo root (the browser test uses its Playwright).

    cd poc/009 && npm install
    npm run db:up && npm run migrate && npm run build
    npm run test:db; npm run test:login; npm run test:browser
    npm run db:down      # deletes this test database

Ports: 55432 (Postgres), 58025/58026 (Mailpit), 3200–3202 (app).

## What it proves
- The repo's migrations run on plain Postgres 17 as a role that is **not a superuser**.
  `scripts/translate.mjs` lists every change they need
- Better Auth 1.7.31 on Next.js 14.2: sign-up, confirmation, sign-in, reset, EN/ES emails, UUID user IDs,
  profile creation, staff invites only after the email is confirmed
- RLS keeps working with `app.user_id()` in place of `auth.uid()`. 400 mixed requests from two studios
  over **one** shared connection, some failing, never see each other's data
- Three database logins that can't reach each other's data: web, server jobs, Better Auth
- `pg_cron` runs jobs; the login rate limit is shared between two copies of the app

## What to carry into the real work
- **`service_role` can't rely on skipping RLS.** We may not be able to grant that on Cloud SQL, so each
  table has a "server jobs" policy. New tables need one too; a test checks it
- **The rate limit trusts `X-Forwarded-For` by default, which a visitor can fake.** The tests do exactly
  that. Configure it for Cloud Run and test it there before launch
- **Test isolation on the raw connection.** The first version of that test passed even with a leak put in
  on purpose, because the helper overwrote the leftover user. The current one catches it

## Not covered
- Real Cloud SQL, a real Google account, account linking between Google and password sign-in
- The Expo app (paused, 015), Resend, Cloud KMS
