---
status: in-progress
priority: high
depends_on: []
---
# El Salvador market: Spanish + Wompi SV

## Goal
Run RitmoPass for Salvadoran studios from the **same codebase and deployment**, in Spanish,
on its own `.sv` domain, with Wompi SV instead of Stripe. The English version keeps its own
domain, English and Stripe.

Two money flows run through Wompi in El Salvador:
- **Clients**: studios paying RitmoPass for their plan (Studio / Pro Studio), through **our**
  Wompi account (credentials in env).
- **Members**: students paying their studio (classes, memberships), through **the studio's
  own** Wompi account (credentials stored per studio in our database).

Wompi only offers payment links: no saved cards and no automatic recurring charges. Cards
stay in Wompi, never in our system. So a "monthly membership" is a **prepaid period**. We
store a paid-through date, remind them before it ends, and each payment moves it forward.

## Decisions (2026-12-18)
- **A studio's market sets everything.** `tenant.market` is `'us' | 'sv'` and is fixed at
  creation. An `sv` studio is **entirely in Spanish for every role** (no per-user language
  toggle). An `us` studio is in English.
- **The domain sets the language.** The `.sv` domain serves Spanish; the English domain
  serves English. There are no `/es` URL prefixes: the locale comes from the host. A user
  whose studio is on the other market is redirected to that market's domain.
- **Prices:** for now, SV prices are the same USD amounts as today. US prices will go up
  later, so prices are defined per market in `lib/billing/catalog.mjs`.
- **Upgrades on Wompi** take effect immediately. The prorated difference is added to the
  next renewal, which we call a **"test period"** in the UI.
- **Downgrades on Wompi** take effect at the next renewal.
- **After an unpaid paid-through date:** **10-day grace** (full access, reminders), then
  **read-only for 1 month**, then see open questions.
- **Reminders** go out 5 days before the end date. Yearly plans are offered.
- **DTE** (electronic invoice to Hacienda) is issued to **clients** (studios paying us),
  not to members, for now.
- **Spanish wording:** punch pass = "Pase de clases", entry = "entrada"; "Check-in" stays in
  English; tú; plan names stay in English.
- **Payment methods are per market** (`MARKETS[*].paymentMethods` in `lib/market.js`): US
  keeps Card, Cash, Venmo, Groupon, Gift Certificate; SV offers Card, Cash, Bank Transfer
  (Transferencia), Wompi, Gift Certificate. Stored in English like the rest; an older row's
  method stays selectable when it's edited.
- **Email provider:** Resend (later phase; not needed for translation).
- **Order:** translation first, then the billing provider refactor, then Wompi for clients,
  then Wompi for members, then mobile, emails and legal.

## Phase 1: Translation (web dashboard) ← start here
- [x] Add `next-intl` (no i18n routing: the locale comes from the request host). Messages
      live in `messages/en.json` and `messages/es.json`, namespaced by section
      (`common`, `students`, `classes`, `payments`, `settings`, …)
- [x] Locale resolution: `middleware.js` maps host → market/locale
      (the `.sv` domain → `es`, English domain → `en`). For local dev and tests, a
      `MARKET_OVERRIDE` env value overrides it; `sv.localhost` is Spanish in dev. Done without
      middleware: `i18n/request.js` reads the host, so every page renders per request
- [x] `<html lang>` and metadata follow the locale
- [x] Shared formatting helpers: `useFormat()` binds `formatDate` / `formatTime` /
      `formatMoney` / `formatDatestamp` to the locale (DD/MM/YYYY, es-SV). Call sites move
      over section by section; weekday names and relative times go with their sections
- [x] Translate the UI kit (`app/components/ui/`): DatePicker, Pagination, Combobox empty
      states, Dialog close labels, Toast/Alert defaults
- [ ] Extract strings, one section per commit (each one can ship on its own):
  - [x] Shell: `DashboardNavbar`, login, reset password, onboarding, home, access pages,
        trial badge, setup checklist, help menu, glossary and every page tour. Shared
        pieces moved to message keys on the way: pricing tiers/plans (`usePlans()`,
        also used by the landing page and Membership), timezones (`useTimezoneOptions()`,
        El Salvador added), setup steps, tenant RPC errors (`tenantErrors.*`), Supabase
        Auth errors (`useAuthErrorMessage()`). Plan names (Starter, Studio, Pro Studio)
        stay in English as brand names
  - [x] Students (+ notes, punch pass card): roster, new/detail/edit, student form,
        classes by period, punch pass card + sell/entry dialogs, notes page and the
        add-note dialog. Also: phone numbers in SV format (7123-4567, +503) via
        `useFormat().formatPhone`, payment method labels via `usePaymentMethods()`
        (values stay English in the DB), punch pass RPC errors as codes (`punchErrors.*`)
  - [x] Classes, periods, locations, instructors: catalog + roster, class type/level
        editor, period list/new/edit/report header, period form (schedule, copy modes),
        locations, instructors. Weekdays shown from the English `day_of_week` via
        `weekdays.one/short`; class type create errors as codes. The period report's
        charts are left for the Charts story
  - [x] Payments (tabs, PaymentForm, enrollments, punch pass sales), private lessons + reports, events.
        Times of day and month names come from `useFormat()` (`formatTimeOfDay`, `monthNames`).
        Known gap: the payments search matches the stored (English) method, so in Spanish
        the placeholder doesn't offer method search
  - [x] Check-in (check-in RPC errors are codes, `checkin.errors.*`)
  - [x] Settings + Membership: general, punch pass types, team, the Stripe membership page,
        upgrade and cancel dialogs (survey reasons stay English values, labels translated).
        Stripe Checkout and the billing portal open in the page's language
  - [x] Charts (titles, columns, labels; dates and money in the page's language)
  - [x] Public pages: landing/pricing (`app/components/landing/`), delete-account (and its route's errors)
- [ ] Server-side messages (data layer started: `api/tenant` returns error codes): route-handler errors and form validation messages
      (react-hook-form rules) come from message keys, not hardcoded English. Billing routes done:
      `BillingError` takes a `billingErrors.*` key and the response is translated with next-intl's
      `getTranslations` (it reads the host like the pages). Left: account deletion routes
- [ ] Database values stay in English (`'pro studio'`, cancellation reasons, statuses);
      only their labels are translated
- [x] Lint guard: `npm run i18n:check` fails when `messages/es.json` is missing keys from
      `en.json` (wire into CI when there is one)
- [ ] E2E: run a smoke project of the Playwright suite with the `sv` market
      (Spanish UI), alongside the existing English run. Started: `e2e/i18n.spec.mjs` checks the
      host → language switch on `sv.localhost`; grow it as sections are translated
- [x] Update the `tailwind-ui-kit` skill and CLAUDE.md: every new UI string goes through
      `useTranslations`

## Phase 2: Market on the studio
- [x] Migration: `tenant.market text not null default 'us' check (market in ('us','sv'))`,
      set at studio creation from the domain it was created on; users can't change it
      (done in 027 with phase 4)
- [ ] Studio timezone default per market (`America/El_Salvador` for `sv`)
- [ ] `usePaymentMethods` picks the market from the page's locale today; switch it to
      the studio's `tenant.market`
- [ ] Auto-created period names in the studio's language: `auto_period_name()` uses English
      month names (`to_char` 'Month'), so an `sv` studio gets "November 2026". The Settings
      format examples ("November 2026", "Nov 2026") are left in English until then
- [ ] Per-market app URL: `appUrl()` (Stripe return URLs, `lib/billing/route.js`) uses the single
      `NEXT_PUBLIC_APP_URL`, so a `.sv` studio would come back from Checkout on the English domain
- [ ] ~~Middleware: redirect a signed-in user to their active studio's market domain~~
      (dropped: language is a personal choice now, see 008)
- [ ] Supabase Auth: Site URL + redirect URLs for both domains; Google OAuth redirect URIs
      for both
- [ ] Per-market pricing in `lib/billing/catalog.mjs` (same amounts for now)

## Phase 3: Billing provider refactor (Stripe behaviour unchanged)
- [ ] Migration: `tenant_billing.provider ('stripe' | 'wompi')`; provider-neutral columns
      (customer/subscription/price ids), with `stripe_*` kept or renamed with a view
- [ ] Generalise `stripe_event` → `payment_event(provider, event_id)` for webhook idempotency
- [ ] Replace `apply_stripe_subscription()` with a provider-neutral plan writer (still the
      only writer of `tenant.plan` for subscribed studios)
- [ ] `lib/billing/` behind a provider interface (checkout, change plan, cancel, resume,
      status); `app/api/billing/*` routes pick the provider from `tenant.market`
- [ ] `npm run billing:scenarios` still passes for Stripe

## Phase 4: Wompi for clients (studios → RitmoPass)
Built alongside Stripe rather than after the phase 3 refactor: its own tables and
`app/api/billing/wompi/*` routes, and `billingRoute` refuses the other market's
provider. Stripe code is unchanged. Migration `027_wompi_billing.sql`.
- [x] Our Wompi credentials in env (`WOMPI_CLIENT_ID`, `WOMPI_CLIENT_SECRET`), server-only
      (`lib/wompi/client.js`). `WOMPI_FAKE=1` for tests
- [x] Checkout: a Wompi payment link for plan + interval (month/year); the reference is
      our `wompi_payment.id`. One successful payment per link; an open link for the
      same thing is reused; links close when the plan changes
- [x] Wompi webhook route: verify `wompi_hash` (HMAC-SHA256 of the raw body), then
      `apply_wompi_payment` moves `paid_through` forward 1 or 12 months **from the
      current `paid_through`** while active or in grace (from today once read-only).
      Idempotent per transaction; short payments are refused and logged.
      The return page also confirms (signed redirect + transaction lookup) if the
      webhook is late
- [x] Upgrades: switch the plan now and store the prorated difference as the "test
      period" amount added to the next renewal link
- [x] Downgrades, monthly↔yearly and cancel: stored as scheduled, applied at the next renewal
      (cancel: Starter at `paid_through`, no grace)
- [ ] Daily job and reminders:
  - [x] States computed from `paid_through` (no job needed): T−5 banner with a renew
        link, grace T…T+10 (full access, banner), T+10 **read-only** (trigger on every
        studio-data table, also inside RPCs), banner for staff too
  - [x] T+10+1 month: Starter (`sweep_wompi_billing`, nightly in `/api/billing/reconcile`).
        Data is kept (default chosen; see open questions)
  - [ ] Email reminders at T−5, T and during grace (needs Resend)
- [x] Membership tab for Wompi: "paid through" date, renew buttons (month / year with
      amounts), yearly as the default choice, payment history
- [x] Yearly plans via Wompi (one 12-month link)
- [ ] DTE for clients: billing details (NIT/NRC, business name, address) collected at
      checkout; issue a DTE per payment through a provider (provider not chosen yet)
- [x] Simulated webhooks in `e2e/wompi-billing.spec.mjs` (pay, retry, bad signature,
      short payment, upgrade + test period, early renewal, downgrade, late webhook,
      grace → read-only → Starter)
- [x] Run against our Wompi business in "desarrollo" (`npm run test:wompi:live`): token,
      link creation (reference comes back as `nombreEnlace`, amount, single use,
      redirect/webhook URLs) and disabling links on a plan change all work. Wompi caps a
      link at **$1,000**: Pro Studio yearly ($1,530) is refused and the UI offers it
      monthly only (`WOMPI_MAX_LINK_AMOUNT`)
- [ ] Pro Studio yearly over the $1,000 cap: ask Wompi to raise it, split it, or price it
- [ ] A real test-mode payment end to end: needs a public URL for the webhook (deploy
      to staging or a tunnel), then check the webhook casing, that `wompi_hash` survives
      the proxy, and the `/TransaccionCompra/{id}` fields the return page reads

## Phase 5: Wompi for members (students → studio)
- [ ] Studio Wompi settings: credentials stored **encrypted** (Supabase Vault), in a
      service-role-only table, never returned to the client; admin-only setup screen
- [ ] Per-studio webhook (`/api/wompi/studio/[tenantId]/webhook`) verified with that studio's
      event secret
- [ ] Pay for classes / punch passes / events by payment link; webhook creates the `payment` (or
      `punch_pass`/`event_payment`) row
- [ ] Member memberships: a studio-defined monthly/yearly membership with the same prepaid
      model (paid-through, T−5 reminder, grace). Details TBD in its own stories
- [ ] Staff see online vs. manual payments in the payments roster

## Phase 6: Mobile app, emails, legal
- [x] Mobile (`mobile/`): its own small `t()` (`mobile/src/i18n/`, no new native package);
      language = the account's `profiles.locale`, else the phone's last choice, else the
      phone's language (Spanish unless English). EN/ES switch on sign-in and home; keys
      checked by `npm run i18n:check`
- [ ] Resend for transactional email (reminders, receipts), localised per market
- [x] Supabase Auth email templates (`supabase/templates/`): sign-up confirmation and password
      reset, Spanish unless the user's metadata `locale` is "en" (set at sign-up and on every
      language choice). Local stack uses them via config.toml; **paste them into the cloud
      project by hand** (Authentication → Emails)
- [ ] Terms and privacy pages in Spanish (none exist yet; deletion page done); DTE / IVA wording reviewed by an accountant

## Open questions
- After the read-only month: drop to Starter, lock completely, or schedule data deletion?
  (Built as: Starter, data kept. Easy to change in `sweep_wompi_billing`.)
- Wompi also has recurring links (`EnlacePagoRecurrente`: fixed amount, charged on a day
  of the month after the customer subscribes). Not used: they can't carry the test-period
  difference or switch plans. Worth a look for members (phase 5)
- ~~Mobile app language~~: decided 2026-12-21 — per person, like the web (see Phase 6).
- Member payments on the English side: will US studios get Stripe Connect for this, or is
  student online payment SV-only for now?
- Which DTE provider, and does the studio need to be registered with Hacienda before using it?
- Does the "test period" difference show on the current DTE, or only on the next renewal's?
- Exact domains (English and `.sv`), and do both point to the same deployment from day one?
