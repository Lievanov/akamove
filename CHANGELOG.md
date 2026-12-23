# Changelog

All notable changes to the RitmoPass app (formerly aka Move) are documented in this file.

## 2026-12-23

### Added

- **Payment method for events and private lessons.** "Taken in today" now adds them to cash, card and the rest instead of listing them apart. Older ones show as "No method".

### Changed

- **Removing a class that has payments or attendance archives it.** It leaves the current schedule and can't be picked anymore, but past periods and payments still show it. Before, its payments lost the class.
- Payments, enrollments and students load faster in large databases.

### Fixed

- **People in more than one studio** saw the students, payments and classes of all of them mixed together; staff who are students at another studio saw themselves in the list.
- "Active students" in Settings → Membership counted a student once per payment.
- Student credit could be off by a fraction of a cent.
- **Onboarding in El Salvador:** Pro Studio is offered monthly, since its yearly price is over what Wompi takes in one payment, and the plan step says Wompi instead of Stripe.
- Google sign-in returns to the domain it started on once that domain is in Supabase's redirect URLs; before, a `/**` entry didn't match.

## 2026-12-22

### Added

- **Students can pay online (El Salvador).** Each studio connects its own Wompi or N1co account in Settings → Online payments; the money never passes through RitmoPass. From Record payment, staff create a link for classes, a punch pass, an event or a membership and send it by WhatsApp. When the student pays, the sale is recorded by itself and marked "Online". Payments → Online lists every link, and flags money to refund (paid twice, short, or after cancelling). If the provider's notice is lost, the payment is found when the student returns, when staff check the link, or overnight.
- **Memberships (El Salvador):** studios offer monthly or yearly memberships that students prepay, online or at the studio. They show on the student's page, in Check-in, To renew, Taken in today and the period report, with 10 days to renew after they end.
- **N1co** as a payment method when recording a payment by hand in El Salvador.
- **Emails** (once Resend is set up): plan reminders and receipts for studios, membership reminders and online payment receipts for students, in each person's language.
- **Invoice details** are asked for before a Salvadoran studio's first payment to RitmoPass, and saved with each payment. Issuing the DTE is still done by hand (`docs/runbooks/dte.md`).
- **Privacy and terms pages** (`/privacy`, `/terms`) in Spanish and English, linked from the landing page and marked as drafts until a lawyer reviews them.

### Changed

- **Next.js 14 → 16.5 and React 18 → 19**, which fixes the known security advisories. Lint now runs through the ESLint CLI. Run `npm install` after pulling; needs Node 20.9 or later.
- Salvadoran studios start in El Salvador's timezone, and their automatic periods are named in Spanish.
- The payments search finds a payment method by the name shown on screen ("efectivo").
- Stripe and Wompi plan payments go through the same routes (`app/api/billing/`); the studio's country picks the provider.
- An event stays selectable until its day ends in the studio's timezone. In El Salvador it disappeared at 6 pm.

## 2026-12-21

### Added

- **Check-in by name.** Staff find a student by name or phone, see what they paid for this period and their punch pass balance, then use an entry, record a payment or sell a pass, and come back to the same student. It warns when an entry was already used today. The QR camera opens with a button and stays on for that device. Attendance is still only recorded for punch passes.
- **To renew** (`/dashboard/students/renewals`, all roles, plus a card on Today): students who paid for the last period and not this one, and passes that ended in the last 30 days, expire within 7 days or have 2 entries or fewer left. Single-class (drop-in) payments don't count as paying for a period; inactive students are left out. Nothing stores an amount owed, so the list never says anyone owes money.
- **Taken in today** on Today: class payments and pass sales by payment method. Events and private lessons don't record a method, so they're listed apart. Amounts are before student credit.
- **Record payment** button on Today and Payments: find the student, take the payment, and return to the page you started from (`?returnTo=`, dashboard pages only).

### Changed

- **Events are managed by admins.** Events moved to the Admin part of the sidebar, and only admins can add, update or delete one (also enforced in the database, migration 029). Front desk still sees events and records payments for them. The student app shows each studio's upcoming events with both prices.
- **Shorter sidebar.** Instructors and Locations are now tabs of Settings (same addresses), and Notes sits with the everyday sections. The location picker moved from the sidebar to Today, the only page besides Check-in it affects, and can show all locations again.
- The Periods page explains what a period is. "Non-active" on Today opens the list of those students, and a student with two payments is no longer counted twice.
- Class names no longer repeat themselves ("Salsa Salsa 1 1" is now "Salsa 1").
- Event payments are dated in the studio's timezone; evening payments in El Salvador were saved with the next day's date.
- **Punch passes have their own place in the sidebar**, beside Payments, with two tabs: Sold (was a Payments tab; admins and staff) and Pass types (was a Settings tab; admins only). The old addresses redirect. When a studio has no pass types, the sale form links admins to create one and tells staff to ask an admin. In the setup checklist, a pass type now completes the pricing step too, so studios that only charge by pass don't need default class prices.
- **Landing page, "Cuando ya no quedan clases": buying a pass in the app.** The phone plays the purchase (choose a pass, pay by card, the new pass fills up) once when it comes into view; visitors can also tap through it. Tagged "próximamente": paying in the app is planned (backlog 007, phase 5), not built. It replaces the front-desk button, which said 12 classes while the phone showed 10.
- **Studio hero: six sets instead of one gym.** The person scans the QR at reception, then jumps into a salsa room, a yoga room, a pilates room, a weights room and up a bouldering wall (they stand on top, cheer and jump down), and back to the start; each set has its own props and light and spreads in a circle from where they land. The pass card shows the pass of the studio on show, each with its own size and count, and takes one class off per check-in; reception goes from 7 to 6, like the next section. The loop is about 35 s instead of 58; `TEMPO` in `scene.mjs` sets the pace of each activity. Only the first set is in the server's HTML. `e2e/studio-motion.spec.mjs` checks the movement for sliding feet, joint snaps, missed targets and jumps that don't land where the next set begins.
- **Studio hero: rebuilt movement.** The mannequin's hips and ribcage now turn and tilt separately, feet stay planted until they step, hands travel on arcs, body parts overlap instead of moving as one, and the feet and body cast contact shadows. Salsa is re-choreographed (a basic, a side step and a right turn, landing on the count), warrior II has a proper front-knee bend, the pilates figure turns on the carriage before lying back, and the squat is walked out of the rack and goes to depth. It draws at up to 60 fps on 60 Hz screens (was 30) and only redraws the set in use; the first frame shows the person without JavaScript; under reduced motion Play works and each step button shows that step's best pose; the buttons are 44 px tall.
- **New palette: bottle green, bone and vermilion.** Bottle green `#0F372B` (brand surface), bone `#EFE7DA` (warm ground) and vermilion `#E8392B` (action; `#C42A1E` for text and filled controls, 5.7:1 on white) replace the teal, sand and coral of the Pacífico palette across the dashboard, landing page, studio illustration, mobile app, favicon and auth emails. The ink is now `#0B1F18`. Tokens are renamed to match: `brand-teal*` → `brand-green*`, `brand-coral*` → `brand-vermilion*`, `brand-sand` → `brand-bone` (mobile: `colors.green`, `colors.vermilion*`, `colors.bone`). The billing interval toggle's active state now uses vermilion-deep so its white label passes contrast.
- **Landing opening: an animated studio in miniature.** The phone mockup is replaced by a full-bleed isometric illustration of a model studio on a plinth (salsa floor with mirror and barre, yoga mats with wall bars, a pilates reformer with springs, a squat stand with barbell and dumbbell rack, and a check-in kiosk). One jointed mannequin scans their pass at the kiosk (the screen shows a check mark), then takes each class in turn, fading out of one station and into the next: a salsa basic with a turn, a yoga flow, reformer footwork (sitting down, lying back, pressing the carriage against its springs) and a back squat (unracking and racking the bar), posed with two-bone IK each frame (`app/components/landing/studio/`, kit from the MIT-licensed anatomy skill). Buttons jump to a step, a pause button stops it and reduced motion shows one still frame. Covered by `e2e/landing.spec.mjs`.
- **New visual identity ("Pacífico")**: teal `#0E5B63`, coral `#E8673F` (text and filled controls use `#C24A26`) and sand `#F5EEE4`, with ink `#0B2A2F`, replacing the pink palette across the dashboard, mobile app and auth emails (`brand-pink*` → `brand-coral*`, `brand-cream` → `brand-sand`). Danger is now raspberry, so errors don't read as brand coral. Public Sans replaces Source Sans 3 and Fraunces. A typographic wordmark (`app/components/brand/Wordmark.jsx`) and an SVG monogram favicon replace the old logo image. The public landing page is rebuilt for gyms, pilates, yoga, dance and salsa studios in El Salvador, with nine sections built on real product screens (labeled samples). `html, body` now use `overflow-x: clip` so the window, not `<body>`, scrolls.
- **Rebrand: aka Move → RitmoPass** in every screen, message, email template, the mobile app (name, deep-link scheme `ritmopass://`) and the check-in QR prefix (`ritmopass-checkin:`). Internal identifiers that existing data matches on keep the old name: Stripe metadata (`akamove_plan`, `akamove_billing`), the local Supabase project id and the test email domain.

## 2026-09-29

### Added

- **Multi-tenant SaaS foundation**: the dashboard now supports multiple studios ("tenants") sharing one deployment, each with its own isolated data, instead of one studio per deployment.
  - **Schema**: new `tenant` (`name`, `plan` — `starter`/`studio`/`pro studio`, data-only for now, no plan-based gating yet), `user_tenant` (per-tenant membership + role, `staff`/`admin` — replaces the old global `profiles.role` as the source of truth for admin/staff), and `tenant_invite` (pending email invites) tables. A `tenant_id` column was added to every business table (`student`, `class`, `class_type`, `period`, `payment`, `instructors`, `location`, `events`, `event_payment`, `notes`, `private_lessons`, `private_lesson_logs`, `period_location_class`, `settings`), backfilled into one "Default Studio" tenant so existing data and users kept working throughout the migration. SQL lives in `api/db/migrations/001`–`010`, with a paired verification file after each risky step.
  - **Row Level Security cutover**: every tenant-scoped table's old tenant-blind policies (`USING (true)` / global-admin) were replaced with tenant-membership-aware policies via two helper functions, `is_tenant_member(tenant_id)` and `has_tenant_role(tenant_id, roles)`. `payment` and `user_credit_balances` are intentionally still on the old policies pending review of two undocumented database functions (`handle_create_credit`, `handle_update_credit`) that write to them outside the app layer.
  - **Tenant context & switcher**: new `app/context/TenantContext.jsx` (`TenantProvider`/`useActiveTenant()`) resolves the signed-in user's tenant memberships, persists the active one, and exposes it app-wide. `DashboardNavbar` gained a studio switcher dropdown (shown only when a user belongs to more than one studio). Role-gated routes and admin-only in-page checks across the dashboard now read the user's role for the *active* tenant instead of a single global role.
  - **Self-serve onboarding**: new `/onboarding/create-tenant` page — a brand-new user with no studio yet lands here (from `/dashboard`'s access check) and can create one, becoming its admin via a `create_tenant_and_admin` database function. The plan step shows the actual Starter/Studio/Pro Studio pricing cards (name, price, student cap, features), sourced from the same `pricingTiers` data the public pricing page uses, so the two never drift out of sync. Includes an "I'm a staff member" dialog for users who should be invited rather than create a new studio, and a sign-out "back to home" header action.
  - **Invites**: admins can invite a teammate by email + role from **Settings → Manage Team** (`/dashboard/settings/team`), which creates a pending `tenant_invite` row (no email is sent — the admin tells the person directly). When that email next logs in, `accept_pending_invites` auto-attaches them to the studio with the invited role.
  - **App-wide tenant scoping**: every read/write across the 16 `api/*.js` data-access modules (`class`, `class_type`, `credit`, `events`, `event_payment`, `instructor`, `location`, `notes`, `payment`, `period`, `period_location_class`, `private_lesson`, `settings`, `student`, `charts`) now scopes to the active tenant via a new `lib/tenant/activeTenant.js` accessor; the app's own database views were already `security_invoker`, so they inherit the same isolation automatically once RLS is cut over.

### Fixed

- **Post-login redirect**: signing in with Google previously redirected back to the public marketing homepage with no further routing, leaving signed-in users stranded there. `/` now checks for a session on load and sends non-student users into `/dashboard` (which in turn routes brand-new users into onboarding), with a guard to avoid looping the `student` role (which `/dashboard` intentionally bounces back to `/`).
- **Dark background on standalone pages**: a leftover `prefers-color-scheme: dark` rule in `app/globals.css` swapped the page to a near-black background with light text on any OS/browser set to dark mode. The dashboard never showed this (its shell hardcodes a light background), but standalone pages outside it — onboarding and `/delete-account` — did, making their text unreadable. Removed; this app is light-only by design, on every surface.

## Undated — rebrand and UI rebuild (predates this changelog entry; added retroactively since it was never recorded)

### Changed

- **Rebrand: Latin Expressions → aka Move**, and a full UI rebuild from Material-UI to a custom Tailwind CSS + headless Radix UI component kit (`app/components/ui/` — `Button`, `TextInput`, `Select`, `Combobox`, `DatePicker`, `Dialog`, `Tabs`, `Checkbox`, `Switch`, `Chip`, `ClassChips`, `PriceListEditor`, `Table`, `Pagination`, `Alert`, `Toast`, `PageHeader`, `BackButton`). MUI, its theme (`app/theme.js`), and the old `app/components/inputs/` / standalone `AlertComponent`, `BackButton`, `DashboardAppBar`, `MainDrawer`, `CreditModal`, `ClassesTable`, `CurrentPeriod`, `TotalIncomePerPeriod` components were removed in favor of the new kit. Every dashboard form, list, and chart was rebuilt against it.
- **New public marketing site** at `/` (`NavBar`, `HeroLobe`, `FeatureLobe`, `PricingLobe`, `ClosingLobe` in `app/components/landing/`), replacing the previous landing page, with its own pricing section and "Start free" Google sign-in entry points.
- **Brand system**: three-token palette (`brand-pink` `#E8195E`, `brand-dark` `#1B0E1E`, `brand-cream` `#F7E7E2`), Fraunces for display/headline type, Source Sans 3 for everything functional — documented in the `tailwind-ui-kit` skill.

## 2026-07-27

### Added

- **Configurable studio timezone**: new "Timezone" setting on the admin Settings page, stored in the `settings` table (key `timezone`) via new `getTimezone()` / `saveTimezone()` helpers (default `America/Indiana/Indianapolis`). No database change was required — the `settings` table is a generic key/value store.

### Fixed

- **Wrong event price near midnight in US timezones**: event payments now decide whether to charge the regular **Event Price** or the day-of **Date of Event Price** using the studio's configured timezone instead of UTC. Previously `handleEventSelect` in `PaymentForm` derived "today" from `new Date().toISOString()` (UTC), which flipped the calendar day in the evening for US timezones and selected the wrong price. A new dependency-free `getTodayInTimezone(tz)` helper (`app/components/utils/utils.js`, via `Intl.DateTimeFormat`) computes the local date, and `PaymentForm` reads the configured timezone before deciding the amount.

## 2026-07-20

### Added

- **Create a private lesson from a student's profile**: the read-only student view (`StudentForm`) now has a "Create Private Lesson" button next to "Go To Update Student". It links to `/dashboard/private-lessons/new?studentId=<id>`; the new-lesson page reads the `studentId` param, fetches the student, and pre-selects them in the form via a new `presetStudent` prop on `PrivateLessonForm`.

- **Active/inactive status for private lessons**: new `is_active` column on `private_lessons` (SQL in `api/db.sql`, plus a recreated `private_lessons_view` exposing it). The private lessons table shows an Active/Inactive status chip and an Activate/Deactivate toggle button (new `setPrivateLessonActive()` API). A package is automatically marked inactive once all purchased lessons are consumed (`recordPrivateLessonUsed`), and existing fully-consumed packages are backfilled to inactive.

- **Private lesson studio fee**: new "Private Lesson Studio Fee" setting on the admin Settings page, stored in the `settings` table (key `private_lesson_studio_fee`) via new `getStudioFee()` / `saveStudioFee()` helpers. The private lesson reports now deduct this fee per class: the Class Log gains **Studio Fee** and **Net Pay** columns, and the Summary gains **Gross Pay** and **Studio Fees** columns so the deduction is explicit (Gross Pay − Studio Fees = Amount to Pay), with matching grand totals.

- **Pay an event with student credit**: when creating a payment for a student (`/dashboard/payments/[studentId]`), event payments now display the student's credit and can be paid with it. The credit UI in `PaymentForm` was extracted into a reusable `renderCreditFields()` helper and is now shown in event mode when a student is attached; selecting an event triggers the same "Use existing credit?" dialog used for class payments. On submit, the applied credit is deducted from the student's balance via `updateStudentCredit()`. The event-from-event-page flow (no student) is unchanged.

### Changed

- **Removed the delete action from private lessons**: the Delete button, its confirmation dialog, and the supporting handler/state were removed from the private lessons table (`app/dashboard/private-lessons/page.jsx`). The `deletePrivateLesson` API function remains available.

- **Copy previous schedule into new periods, advancing each class**: when creating a new period, the class schedule is pre-filled from the most recent period's schedule, preserving each class's day, time, and location. Each class is also **advanced to the next class in its `class_type` track** — the class with the smallest `order` strictly greater than the current one (e.g. class_type 1 / order 3 → order 4) — so a new period picks up where students left off. Classes with no successor stay as-is. The new-period page (`app/dashboard/periods/new/page.jsx`) fetches the latest period via `getLatestPeriod()`, its schedule via `getScheduleByPeriod()`, and all classes via `getAllClasses()`, then remaps class ids with the new `buildNextClassMap()` helper (`api/class/class.js`) before passing the schedule to `PeriodForm` through its `existingSchedule` prop. `getAllClasses()` now also returns `class_type` and `order`. The copied slots are fully editable before saving; only `day_of_week`, `class_time`, `class_id`, and `location_id` are carried over (no stale row IDs).

## 2026-07-06

### Added

- **Account deletion (Google Play compliance)**: students can now delete their account in the aka Move mobile app (Profile → Delete Account) and request deletion on the web at `/delete-account`. New server routes: `app/api/account/delete` (deletes the auth user + profile, requires the caller's Supabase access token) and `app/api/account/delete-request` (records requests from the public page into a new `deletion_requests` table, service-role only). New server-only Supabase admin client in `lib/supabase/admin.js`; requires `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` and the hosting environment. The mobile app reads the dashboard base URL from `EXPO_PUBLIC_API_URL`.

## 2026-07-03

### Added

- **Default pricing in Settings**: the admin Settings page now manages a default price list, stored in a new `settings` key/value table in Supabase (key `default_prices`). When creating a new period, the pricing section is pre-filled with these defaults (still editable per period). The period pricing UI was extracted into a reusable `PriceListEditor` component (`app/components/inputs/PriceListEditor.jsx`) shared by `PeriodForm` and the Settings page. New API module: `api/settings/settings.js`.

- **Settings in the admin navigation**: new "Settings" entry in the admin section of the dashboard sidebar (`DashboardNavbar`), visible to admins only, linking to a new admin-only page at `/dashboard/settings` (placeholder for future settings).
