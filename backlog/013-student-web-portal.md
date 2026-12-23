---
status: next
priority: high
depends_on: []
---
# Student website: join as a studio or as a student

## Goal
The website works for students too. A new visitor picks **"I have a studio"** or **"I'm a student"**.
Students get their own area, `/student`, and never see the dashboard. There they join one or more
studios, switch between them, check the schedule, see how many classes they have left, and pay for
passes and classes.

These pages also become an app each studio's students can install (→ 003).

Phases 1–3 don't depend on another epic. Phase 4 (paying online) needs 007 phase 5 or 012 B, and
phase 5 (booking) needs 010.

## What exists today (checked 2026-12-22)
| Need | Today |
|---|---|
| Student accounts | Yes: `student.profile_id` and `link_student_account()` (023), used only by the mobile app |
| One person in several studios | Yes: one `student` record per studio |
| Schedule, prices, events | Yes: `public_studios()`, `public_studio_schedule()` (024, 029) |
| Classes left, pass history | Yes: `my_punch_passes()` (025) |
| Check-in QR | Yes: `issue_punch_checkin()`, `punch_checkin_status()` (026) |
| Join a studio | **No.** Only an email that matches a record the studio already created |
| Classes paid for, payment history | **No.** Students can't read `payment` |
| Passes a studio sells | **No.** Students can't read `punch_pass_type` |
| Pay online | **No.** Planned in 007 phase 5 and 012 B |
| Student area on the web | **No.** `app/page.js` and `app/dashboard/layout.jsx` send student accounts to the landing page |

## Proposed design

### Accounts and routing
The choice made at sign-up only decides which screen comes next. It never grants access: the
dashboard still needs a `user_tenant` row, and student data still needs a linked `student` record.

One helper decides where a signed-in person goes, replacing the checks spread over `app/page.js`,
`app/login/page.jsx` and `app/dashboard/layout.jsx`:

| Account | Goes to |
|---|---|
| Has a studio, or a pending staff invite | `/dashboard` |
| Student | `/student` |
| New, picked "studio" | `/onboarding/create-tenant` |
| New, picked "student" | `/student` (calls `link_student_account()`) |
| New, no choice known | `/welcome`, which asks |

- The choice has to survive Google sign-in and an email link opened on another device, so it travels in
  the redirect URL and, for email sign-up, in the user's metadata. If it's lost, `/welcome` asks again
- **Picked the wrong one:** onboarding has "I'm a student", and the student menu has "Create a studio".
  `create_tenant_and_admin` doesn't clear the `student` label today, so a student who created a studio
  would be locked out of it. It must clear it, as `accept_pending_invites` already does
- **Both staff and student:** the same login gets both areas, with a link to switch. A student-only
  account never sees that link or the dashboard

### Student area
- `app/student/` and `app/s/[slug]/` with their own layout and `StudentContext`. It doesn't reuse `TenantProvider`, which is
  about staff membership
- The studio switcher lists joined studios plus "Add a studio". The chosen studio is in the URL
  (`/s/[slug]/…`, decided 2026-12-22, → 003), so links and the back button work. `/student` opens the
  last one used, or the list when there is none. The slug migration is 003's first story: do it here first
- Built for the phone first. Spanish by default, `profiles.locale` as everywhere else

| Page | Shows |
|---|---|
| Home | Classes left, next class, check-in QR, upcoming events |
| Schedule | This period and the next, the student's own classes highlighted |
| Buy | Passes and class prices. Until phase 4: "pay at the studio" |
| My passes | Active and past passes, each class used |
| Payments | What they paid, when and for what; credit |
| Account | Name, language, studios, delete account |

### Joining
Decided 2026-12-22 (→ 011): automatic by default, and a studio can require approval. One
function, `join_studio()`, serves the web and WhatsApp (and the mobile app, if 015 resumes):
- Needs a confirmed email. Links the existing record when the email matches, otherwise creates one
- With approval on, it saves a request and creates no `student` until staff accept it
- Refuses with a clear message when the studio is read-only for non-payment (the 027 trigger already
  blocks the insert) or has reached its plan's student limit (→ 006, H1)
- Limited per person per day, so nobody fills studios with fake students

### Data
Students read through functions that return only their own data, never through wider table RLS:
`my_studios()`, `my_classes()`, `my_payments()`, and `public_pass_types()` for the catalog. If the
mobile app resumes (→ 015), it uses the same ones for its "My classes" and "Payment history".

### Paying online
The money goes to **the studio's own account** (Wompi or N1co). RitmoPass never holds it.
- `student_order`: student, what they're buying, amount, provider link, status, and the `punch_pass`,
  `payment` or `event_payment` it created
- The server works out the amount from the studio's prices. The browser only says what is being bought
- Only the provider's signed webhook marks an order as paid. It creates the pass or payment **once**,
  even if the webhook repeats
- A studio without a connected account shows "pay at the studio"
- Shop orders (→ 014) are paid the same way, so `student_order` must allow more kinds of
  purchase later, and a buyer who isn't a student of that studio

## Stories — 1. Choose studio or student
- [ ] **First, a privacy fix:** the "students read own record" policy (023) lets a student read every
      column of their `student` row, including the staff's `notes`. Replace it with `my_studios()`
      and check the mobile app still works
- [ ] Landing page and nav bar: "I have a studio" / "I'm a student", also on the phone menu
- [ ] `/login?mode=signup` asks which one, with copy for each. Signing in doesn't ask
- [ ] `/welcome` for accounts with no choice yet
- [ ] One routing helper, used by the home page, login, dashboard, onboarding and `/student`
- [ ] The choice survives Google sign-in and email confirmation. Add the redirect URLs in Supabase Auth
- [ ] `create_tenant_and_admin` clears the `student` label; links to change path from both sides
- [ ] E2E: a student opening any `/dashboard` address lands on `/student`; a new admin still reaches
      onboarding; a staff invite wins over "I'm a student"

## Stories — 2. Join and switch studios
- [ ] Migration: `join_studio()`, `my_studios()`, `studio_join_request`, and the "approve new students"
      setting (off by default)
- [ ] Find a studio by name or location, and select one or several to join at once
- [ ] Join link per studio (`/join/[studioId]`), with a QR to print. It also covers studios with no
      current schedule, which the directory doesn't list
- [ ] Pending, approved and refused states for the student
- [ ] Dashboard: requests to approve, and a "joined online" mark on new students
- [ ] Dashboard: merge a student who joined with another email into the record the studio already had.
      It moves passes, payments and the login. Staff can't set `profile_id`, so it's a function
- [ ] Studio switcher, remembering the last studio

## Stories — 3. Student area (view only)
- [ ] `app/s/[slug]/` layout, navigation, empty states (no studio yet, studio without a schedule)
- [ ] Schedule, prices and events
- [ ] Classes left and pass history (`my_punch_passes()`)
- [ ] Check-in QR on the web, same code as the app
- [ ] `my_classes()` and `my_payments()`, without staff notes; "My classes" and Payments pages
- [ ] `public_pass_types()`: active passes with price, classes and validity, shown in Buy
- [ ] Account page: name, language, delete account (`app/api/account/delete` exists)
- [ ] Isolation tests: student A never reads student B, nor another studio's data

## Stories — 4. Pay online (→ 007 phase 5, 012 B)
- [x] Studio connects its Wompi or N1co account (built in 007 / 012, not here)
- [ ] `student_order` and the server route that creates the payment link
- [ ] Buy a punch pass: the new pass shows up as soon as the webhook arrives
- [ ] Pay for a period's classes, at the price in the period's price list
- [ ] Pay for an event, at the advance or day-of price
- [ ] Return page with "confirming your payment", and recovery when the webhook is late or lost
- [ ] Webhook tests: repeated, bad signature, wrong amount, order of another studio, price changed
      after the link was created
- [ ] Online payments marked in the studio's Payments, Today and reports
- [ ] No new links while the studio is read-only. A payment already made is still recorded
- [ ] Monthly membership, once 007 phase 5 defines it (it doesn't exist today)
- [ ] Take "próximamente" off the landing page (`BuyPass.jsx`, `edge.today`)

## Stories — 5. Book a class (→ 010, step 3)
- [ ] Book and cancel by date, with spots left, on the web as in the app

## Before opening to the public (→ 006)
- [ ] Privacy policy and terms cover student accounts, and sign-up records acceptance
- [ ] Decide the minimum age, and how a parent manages a child's account
- [ ] Rate limits on sign-up, search and joining

## Done when
A student signs up on the website, joins two studios, switches between them, sees each one's schedule
and classes left, and can't open any dashboard page. With phase 4, they buy a pass and see it without
the studio doing anything.

## Existing code this touches
- `app/page.js`, `app/login/page.jsx`, `app/dashboard/layout.jsx`, `app/onboarding/create-tenant/page.jsx`,
  `api/profiles/profiles.js` (`isStudentOnly`), `useGoogleSignIn.js`, `NavBar.js`
- New tables go into the unpaid-studio write block (027) and `e2e/isolation.spec.mjs`
- `CLAUDE.md` says students are mobile-only; update it with phase 1
- 009 (leaving Supabase): the rest is tables and SQL functions, which move with the migrations. Google
  redirect URLs have to be set up again

## Open questions
1. What does "membership" mean for the first version? Proposed: punch passes and paying for a period's
   classes, which exist today. A monthly membership comes with 007 phase 5
2. ~~Does launch wait for online payment?~~ Decided 2026-12-22: yes. Phase 4 is required before launch,
   and each studio connects its own account
3. ~~Website or mobile app first?~~ Decided 2026-12-22: the website, installable per studio (003). The
   mobile app is paused (015)
4. Which plans let students pay online? Proposed: viewing is on every plan, online payment on Studio
   and up
5. Does a student who joined but never paid count toward the plan's student limit? Proposed: no.
   Starter allows 25, and curious visitors would fill it
