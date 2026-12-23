---
status: in-progress
priority: high
depends_on: []
---
# Remove Supabase and move to Google Cloud

## Goal
No Supabase at all: not the hosted service, not its self-hosted servers, not its npm packages.
Everything runs on Google Cloud **before the first studio signs up**, so no studio ever has to be
migrated. Blocks 005. Pipeline and services: `docs/ci-cd/README.md`.

## Decisions
- 2026-12-21: migrate now, before any studio signs up
- 2026-12-22: no Supabase software, including self-hosted. No Firebase suite; use Google Cloud's own services
- 2026-12-22: staging and production start empty. No data or user import
- 2026-12-22, login: the user would take Identity Platform only if it were the better option for moving
  to Expo later. It isn't (see [Login](#login-better-auth-or-identity-platform)), so **Better Auth**
- 2026-12-22: Better Auth and **Kysely + `pg`** for queries both passed the local proof of concept (phase 0)

## What replaces what
| Supabase today | Replacement |
|---|---|
| Postgres | Cloud SQL for PostgreSQL 17 |
| Data API called from the browser and the phone | Our own API routes in the Next.js app |
| `supabase-js` queries | Kysely + `pg`, on the server only |
| Supabase Auth | Better Auth, inside the Next.js app, users in our database |
| `auth.uid()` in RLS | Our own SQL function, set by the server for each request |
| Service role key | A separate database connection used only by server jobs and webhooks |
| Studios' payment keys, encrypted by the app with `PAYMENT_KEYS_SECRET` (007) | Column encrypted with a Cloud KMS key |
| Auth emails | Our own EN/ES templates, sent through Resend. Google Cloud has no email service |
| Supabase CLI (local, tests) | Docker Compose: Postgres + Mailpit |

PostgREST isn't a Supabase product, but it is dropped too: its JavaScript client is a Supabase
package, and without it there is one service fewer to run and secure.

## Login: Better Auth or Identity Platform
| | Better Auth | Identity Platform |
|---|---|---|
| What it is | Open-source library inside our app | Google Cloud service |
| Firebase | None | Google's web quickstart uses the `firebase` package; avoiding it means writing our own client on the REST API |
| Users | In our Postgres: foreign keys and RLS work directly | Outside our database: IDs to map and accounts to keep in sync |
| Emails EN/ES | Our templates and code | Google's templates, or our own sending |
| Tests | Run locally with the app | Google's local emulator is part of the Firebase tools; without it, tests need a real cloud project |
| Mobile (Expo), paused (015) | Official plugin | Firebase packages (Expo's guide: custom native code, no Expo Go), or our own client |
| Cost | No fee per user | Free up to 50,000 monthly active users, then per user |
| Security work | **Ours**: patch quickly, protect the secret and the user table | Google's |

**Better Auth**: no Firebase, an official Expo plugin for later, users next to the data they own, and less login code to
write. Identity Platform is Google Cloud's equivalent of AWS Cognito, and the pick if Google storing
the passwords matters most. With the native app paused it is workable without Firebase: our server
calls its REST API and keeps its own session.

The cost of Better Auth is patching. Its November 2026 release fixed 12 vulnerabilities; the critical
one was in the Expo plugin, so leave that plugin out until the native app resumes (015). Rules:
- Start on the latest 1.7.x (never below 1.7.16), with an exact version in `package.json`
- Dependabot alerts on, and security releases deployed the same week
- Only the plugins we need. Studios, roles and invites stay in our own tables

## How studios' data stays apart
RLS stays. It is the second barrier if an API route forgets a check.

1. The API route reads the user from the Better Auth session, never from the request body
2. It opens a transaction, switches to the restricted database role, and sets the user ID **for that
   transaction only**, so a pooled connection can't leak one user's ID into another's request
3. RLS policies read the ID through our own function instead of `auth.uid()`
4. Webhooks and nightly jobs use the separate privileged connection

## Size (measured 2026-12-22)
- 177 table queries in the web code (146 in `api/`), 14 RPC calls; 81 of the web calls write data
- Mobile: 2 table queries and 6 RPC calls
- About 90 RLS policies, 6 foreign keys to `auth.users`, one sign-up trigger
- Tests and seed: 73 table queries and 43 RPC calls through `supabase-js`
- Not used: Realtime, Storage, Edge Functions

## Phase 0 — proof of concept
Code and findings: `poc/009/README.md`. Passed locally on 2026-12-22; two checks need cloud accounts.
- [x] Docker Compose: Postgres 17 with `pg_cron`, and Mailpit
- [x] All migrations run on plain Postgres: our own roles, no `auth` functions from Supabase, no Vault
- [x] Better Auth with email/password, UUID user IDs, its tables in their own schema
- [x] One full path (students list) from the browser through an API route, a transaction and RLS
- [x] Test: two users of different studios in parallel on a pool of one connection never see each
      other's data
- [ ] Sign in with a real Google account, and with Google on an account that already has a password
- [ ] Check on a real Cloud SQL instance: roles, `pg_cron` and the privileged connection work without superuser

## Schema review (2026-12-23)
Done now, on Supabase (migration 032):
- [x] Lists show only the active studio; "active students" counts people, not payments
- [x] Classes with payments or attendance are archived instead of deleted
- [x] Credit keeps exact cents; deleting a studio deletes its data
- [x] Member policies check the user's studios once per query; indexes for the payment lists
- [x] Events and private lessons record a payment method, and count in "Taken in today" by method
- [x] Unused table, columns, views and `api/` functions removed
- [ ] Run 032 in the cloud dev project, together with the deploy

Left for the phases below:
- [ ] Replace the 7 remaining views with queries filtered by studio, as each area moves (phase 1)
- [ ] Private lessons: count `private_lesson_logs` instead of storing `lessons_used`, so two clicks at once can't lose one (phase 1)
- [ ] Record a payment and the student's new credit in one transaction (phase 1)
- [ ] Merge the identical insert/select/update/delete policies on `class`, `event_payment`, `instructors`, `notes` and `private_lessons` (phase 3)
- [ ] Start staging and production from one clean schema file instead of replaying the old migrations (phase 3)

## Phase 1 — move queries to the server (still on Supabase)
The server connects straight to Postgres and passes the signed-in user to RLS, so `auth.uid()` still
works. Each area lands on `staging` on its own, with the E2E suite passing.
- [ ] Shared helper: session → transaction → role + user ID; errors and input validation
- [ ] Function names and return values in `api/` stay the same, so the screens don't change
- [ ] Areas: students + notes · classes, periods, locations, instructors · payments + credits ·
      punch passes + check-in · events + private lessons · settings, team, studios · dashboard + charts
- [ ] Billing routes, webhooks and the nightly job on the privileged connection
- [ ] `/api` routes for student data: schedules, passes, check-in codes and account linking (013)
- [ ] No `.from(` or `.rpc(` left in browser code

## Phase 2 — replace login
- [ ] Better Auth tables; the 6 foreign keys and the profile trigger point to them
- [ ] `auth.uid()` and the `auth.jwt()` check in `guard_read_only_tenant()` replaced by our own function
- [ ] Web: sign-up, sign-in, Google, confirm email, resend, reset password, sign out
- [ ] Email must be verified before `accept_pending_invites()` or `link_student_account()` match by email
- [ ] Changing the password or deleting the account ends every session
- [ ] Rate limits stored in the database, not in memory (Cloud Run runs several instances), with the
      client IP read correctly behind Google's proxy. The default can be faked (`poc/009`)
- [ ] EN/ES emails through Resend, following `profiles.locale`

## Phase 3 — replace the database and tools
- [ ] One migrations folder and one runner with a history table; remove `api/db/migrations` and `supabase/`
- [ ] `expire-due-trials` and `auto-create-periods` scheduled by a migration
- [ ] Seed and E2E tests on `pg`; `isolation.spec` checks both RLS and the API routes
- [ ] Every table with studio data is covered by that spec automatically, not from a hand-written list (006, L1)
- [ ] Cloud SQL for staging: backups, deletion protection, a tested restore
- [ ] Every table has a policy for server jobs, so nothing depends on a role that skips RLS
- [ ] Pool size × max instances stays under the database's connection limit
- [ ] KMS key for studios' payment keys, and re-encrypt the ones saved with `PAYMENT_KEYS_SECRET`
      (`lib/payments/crypto.js`, 007 / 012)

## Phase 4 — finish
- [ ] Remove `@supabase/*` from the web, and every `SUPABASE` variable
- [ ] `grep -ri supabase` finds only history (changelog, completed epics) and the paused `mobile/`
- [ ] Update CLAUDE.md, `.env.example`, the runbooks and the subprocessor list in the privacy policy
- [ ] Full Playwright suite passes; staging checked by hand on a computer and a phone
- [ ] Close the hosted Supabase project

## Related work
- **The mobile app is paused (015, decided 2026-12-22)**, so moving it off Supabase is a story there. It
  stops working when the hosted project closes
- **010 and 013 come right after this epic, before launch** (see the work order in `README.md`). Every
  screen they add on `supabase-js` before then would have to be rewritten here
- 006 already requires a newer Next.js before launch. Do it as its own change, not inside this epic
- 014 needs photo storage: Cloud Storage

## Open questions
- Region: `us-east1` is proposed
