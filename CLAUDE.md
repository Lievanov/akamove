# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run linting
- `npm test` - Reset + seed the local Supabase, then run the Playwright E2E suite (needs Docker and `supabase start`)
- `npm run test:seed` - Reset the local DB and seed fake studios/users (`e2e/fixtures.mjs`, password `Test1234!`)
- `npm run test:e2e` / `npm run test:e2e:ui` - Run Playwright only (headless / interactive)

### Mobile app (`mobile/`)

The student-only Expo app (backlog 003) — its own `package.json`, run everything from `mobile/`: `npx expo start`, `npx expo install <pkg>` (never plain `npm install` for native packages), `npx expo export` to check it bundles. Expo Router screens live in `mobile/src/app/`; read `mobile/AGENTS.md` before touching Expo APIs (SDK changes every release). Env in `mobile/.env.local` (see `.env.example`): same Supabase project as the web app.

**Roles:** staff/admin = a `user_tenant` row (the only thing that grants studio access). A student = a `student` row whose `profile_id` (FK to `profiles`) is their profile — staff can be students too, set only by the `link_student_account()` RPC the app calls on every sign-in (confirmed-email match, one record per studio). `profiles.role = 'student'` just labels a mobile-only account so the dashboard sends it away; it grants nothing, and users can't change it (migration 023). Students read only their own `student` rows.

**Public schedules:** every studio's schedule is public (product decision, no opt-in). The app reads it signed in or out through `public_studios(search)` and `public_studio_schedule(studio_id)` (migration 024) — SECURITY DEFINER functions that return only schedule fields. Never loosen table RLS for public data; add fields to those functions instead. The same goes for a student's own data: `my_punch_passes()` (025) returns their passes without staff-only fields, and QR check-in goes through the `*_punch_checkin` functions (026).

### Testing

Tests never touch the cloud Supabase (the shared dev project): they run against a local Supabase (`supabase/`, schema dumped from the cloud project in `supabase/migrations/`) via `.env.test`, and Playwright starts its own dev server on port 3100 (build dir `.next-e2e`). Fake emails land in Mailpit at http://127.0.0.1:54324. Logins are saved per role in `e2e/auth.setup.mjs`; use `test.use({ storageState: authFile("proAdmin") })` in specs.

### Languages and markets (backlog 007)

Country and language are separate (backlog 008). The studio's country is `tenant.market` (`us` | `sv`, picked at onboarding, fixed): it sets Stripe vs Wompi, payment methods and the default timezone, so read it from the active tenant, never from the language. The language is per person: `profiles.locale`, mirrored in the `NEXT_LOCALE` cookie; set with `useSetLocale()` / kept in step by `useLocaleSync()` (`app/components/utils/useLocaleChoice.js`). Admins change it in Settings, staff in the sidebar. Spanish / El Salvador is the main market (2026-12-21): without a choice every host is Spanish except an `en.` host (`en.localhost` in dev); `DEFAULT_MARKET` changes that default (the tests set `us`, so their `localhost:3100` is English and `sv.localhost:3100` Spanish), `MARKET_OVERRIDE` forces one market (`lib/market.js`). Onboarding offers only El Salvador; the US shows as disabled. Signed out, the landing page's EN/ES switch sets the cookie only. next-intl runs without i18n routing: `i18n/request.js` reads the cookie, then the host; the root layout provides messages to client components. Every UI string goes through `useTranslations` with keys in both `messages/en.json` and `messages/es.json` (`npm run i18n:check`); dates and money through `useFormat()`. Database values (plan names, statuses, reasons) stay in English; only their labels are translated. The mobile app has its own messages (`mobile/src/i18n/en.json`/`es.json`, `useI18n()` → `t`, `format`), checked by the same script; its language follows `profiles.locale`, else the phone. Supabase's auth emails (`supabase/templates/`) switch on the user's metadata `locale` (`saveProfileLocale` and sign-up set it); the cloud project's templates are pasted in by hand.

## Branches

`main` is production; `staging` is the integration branch. Work lands on `staging` first and is merged to `main` to release.

## Backlog

Planned work lives in `backlog/` (one markdown file per epic, indexed in `backlog/README.md`; finished epics move to `backlog/completed/`). Check it before starting feature work, tick off stories as they're completed in the same change, and keep the README's status sections in sync.

## Architecture Overview

This is a Next.js 14 application — the studio-management dashboard for RitmoPass, a platform for dance studios (classes, private lessons, students, payments, events). Built with:
- **Database**: Supabase (PostgreSQL) with authentication
- **UI**: Tailwind CSS with a headless Radix UI component kit — see `app/components/ui/` and the `tailwind-ui-kit` skill (MUI has been fully removed from the codebase)
- **State Management**: React Hook Form for forms
- **Authentication**: Google OAuth via Supabase Auth

### Core Data Model

The application manages these main entities (see `api/db.sql`):
- `student` - Student information with classes array
- `class` - Individual classes with levels and ordering
- `class_type` - Class categorization
- `period` - Time periods containing classes, locations, and schedules
- `payment` - Student payments linked to classes and periods
- `instructor` - Instructors assigned to classes
- `location` - Physical studio locations, each with its own per-period schedule
- `event` / `event_payment` - Special events with day-of vs. advance pricing
- `private_lesson` - One-off private lessons, separate from recurring classes
- `punch_pass_type` / `punch_pass` / `punch_pass_entry` - Punch passes: a studio's pass catalog, passes sold to students (own price, not a `payment` row), and one entry per class attended. Punches go through the `record_punch` RPC, which uses the oldest usable pass first
- `credit` - Student account credits (applied via the Payment form's credit fields)
- `notes` - Free-form notes attached to students
- `profiles` - Auth-linked user profiles (Google OAuth, push tokens); keyed on `id` matching `auth.users.id`, linked to `student` by email
- `tenant.market` - `'us'` (English, pays RitmoPass through Stripe: `tenant_billing`) or `'sv'` (Spanish, prepays through Wompi payment links: `wompi_billing` + `wompi_payment`, routes in `app/api/billing/wompi/`, `lib/wompi/`). Fixed at creation. An unpaid sv studio gets 10 days of grace, then a read-only month (a trigger blocks writes, inside RPCs too), then Starter
- `settings` - Generic key/value store (default class prices, private-lesson studio fee, studio timezone)
- `deletion_requests` - Log of account-deletion requests (Play Store compliance)

### Project Structure

- `api/` - Backend data-access modules organized by entity (`class`, `credit`, `events`, `punch_pass`, `instructor`, `location`, `notes`, `payment`, `period`, `private_lesson`, `profiles`, `settings`, `student`, `charts`)
- `app/` - Next.js App Router pages and components
  - `dashboard/` - Main application interface with nested routes (see Dashboard Sections below)
  - `api/` - Next.js Route Handlers for account deletion and Stripe billing
  - `components/` - Reusable components organized by function (`ui/` — shared Tailwind kit, `form/`, `charts/`, `lists/`, `notes/`, `oauth/`, `utils/`)
  - `delete-account/` - Public account-deletion request page (Play Store compliance)
- `lib/supabase/` - Supabase client configuration

### Dashboard Sections (`app/dashboard/`)

- **Check-in** (`check-in/`) - Front-desk QR scanner (camera, decoded with `jsqr`): reads the code a student shows from their punch pass in the mobile app, shows who it is and their balance, and records the punch on confirm (migration 026, `api/punch_pass/checkin.js`). All roles
- **Students** (`students/`) - Roster, student detail/edit pages, new-student flow. The detail page holds the punch pass card (sell a pass, record/correct/undo entries)
- **Classes** (`classes/`) - Class catalog by type with each class's weekly schedule and enrollment count for a period (`?periodId=`, default latest); `classes/[id]` is a class's roster (schedule + students who paid for it). Bulk update flow in `classes/update`
- **Periods** (`periods/`) - Create/edit periods, per-location schedules, class assignment
- **Instructors** (`instructors/`) - Instructor roster and detail pages
- **Locations** (`locations/`) - Studio location roster and detail pages
- **Events** (`events/`) - Event roster, detail, and creation, with day-of vs. advance pricing
- **Private Lessons** (`private-lessons/`) - Lesson roster, detail pages, and a dedicated **reports** view (period revenue: classes + private lessons + events by date range)
- **Payments** (`payments/`) - Tabs (`?tab=`): payments roster, Enrollments (who paid for which class, by period) and Punch passes (pass sales). `payments/[studentId]` records a payment with Classes / Event / Punch pass tabs (`?sell=punch-pass` opens the last); plus the edit flow
- **Notes** (`notes/`) - Student notes
- **Settings** (`settings/`) - Default class prices, private-lesson studio fee, studio timezone; punch pass types (`settings/punch-passes/`)

### Key Components

- **Forms**: Located in `app/components/form/` - CRUD forms for classes, class types, events, instructors, locations, payments, periods, private lessons, students (`ClassItemForm`, `ClassTypeForm`, `EventForm`, `EventPaymentFields`, `InstructorForm`, `LocationForm`, `PaymentForm`, `PeriodForm`, `PrivateLessonForm`, `StudentForm`, plus `SortableItem`/`UseClassDialog`/`ClassByType` helpers)
- **Charts**: In `app/components/charts/` - Analytics and data visualization (active/inactive students, student count by period, class-by-period breakdowns, events by period, private lessons by period, period revenue summary, total students)
- **Navigation**: Dashboard uses sidebar navigation via `DashboardNavbar`, gated by `app/dashboard/layout.jsx`'s role-based access check
- **Authentication**: Google OAuth handled by `GoogleOAuth.jsx`
- **Push Notifications**: none are sent today. The old `app/api/notifications/*` routes were removed (backlog 006, C1: unauthenticated, notified every studio's users); rebuild them with auth and per-studio tokens when the mobile app (backlog 003) ships. `profiles.push_token` is kept for that app.
- **Account Deletion**: `app/api/account/delete` and `app/api/account/delete-request` back the public `app/delete-account` deletion flow required for Play Store compliance (the in-app deletion path it also mentions assumes the not-yet-existing mobile app). A studio's only admin is refused (409). Requests are processed by hand per `docs/runbooks/deletion-requests.md`
- **Server-only code**: `lib/supabase/admin.js` (service role, bypasses RLS) imports `server-only`; never import it from client code. Search filters passed to `.or()` go through `ilikeAny` (`lib/supabase/filters.js`) so user input can't add filters
- **UI Components**: `app/components/ui/` holds the Tailwind + Radix UI component kit (`Button`, `TextInput`, `Select`, `Combobox`, `DatePicker`, `Dialog`, `Tabs`, `Checkbox`, `Switch`, `Chip`, `ClassChips`, `PriceListEditor`, `Table`, `Pagination`, `Alert`, `Toast`, `PageHeader`, `BackButton`) used throughout the app. See the `tailwind-ui-kit` skill (`.claude/skills/tailwind-ui-kit/SKILL.md`) for the full inventory and brand tokens.

### Database Integration

- Supabase client configured in `lib/supabase/client.js`
- Environment variables: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Row Level Security (RLS) enabled for profiles table
- Uses UUID primary keys for all main entities

### Push Notifications (Expo Push Notification Service)

**Current status: no student-facing mobile app exists yet.** The description below documents how the push infrastructure is designed to work once such an app exists (or for any future client that registers an Expo push token) — it is not describing a currently-shipping app.

Students would receive push notifications on a future RitmoPass mobile app (iOS + Android). That app would register an Expo push token on login and save it to the profiles.push_token column in Supabase.

To send a push notification from any server-side route or action:

// Fetch the student's push token from Supabase, then:
await fetch("https://exp.host/--/api/v2/push/send", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    to: pushToken,            // "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"
    title: "Your title here",
    body: "Your message here",
    data: { /* any extra payload */ },
  }),
});

Rules:
- Any route that sends must verify the caller (bearer token + admin of the studio), load the period/event server-side by id, send only to that studio's users' tokens, and send at most once per period/event (backlog 006, C1).
- push_token may be null if the student denied permissions — always check before sending.
- To send to multiple students, pass an array of token objects to the same endpoint (up to 100 per batch).
- EPNS is free and handles APNs/FCM routing — do not call APNs or FCM directly.
- Supabase URL: https://qsliwzvnwcnelqtwctyr.supabase.co
- The profiles table is keyed on id (matches auth.users.id). Students are in the student table, linked to profiles by email.