---
status: idea
priority: low
depends_on: [013-student-web-portal]
---
# Native student apps (iOS / Android)

> **Paused 2026-12-22.** Students get an installable web app per studio instead (→ 003). This was
> ticket 003 until then, so older commits and notes that say "003" for the app mean this file. The code
> stays in `mobile/`, with no new features. When 009 removes Supabase the app stops working until its
> sign-in and queries are moved over (story below).

## Goal
A student-facing mobile app (iOS + Android) for RitmoPass studios: find studios and their
schedules, and keep track of their own classes, punch passes and payments. Lives in `mobile/`.
`profiles.push_token` and the account deletion flow already anticipate this app. The old
`app/api/notifications/*` routes were removed (006, C1) and need rebuilding.

v1 is view-only plus check-in; in-app payments come in a later version.

The website gets the same student features first, in 013. Joining, "My classes" and payment history
share one set of database functions: 013 builds them and the app reuses them.

## Done
- [x] Tech stack: Expo (SDK 57, Expo Router, JS) in `mobile/`, built with EAS
- [x] Auth: email/password + Google (browser OAuth), student role and `student.profile_id` → `profiles` linking by confirmed email (migration 023)
- [x] View schedule: current + next period's classes, locations, times and prices — public for every studio, no opt-in (migration 024)
- [x] Browse and search studios (any studio with a current schedule), signed in or out

## Stories — to pick it up again
- [ ] Decide what the app adds over the PWA (003), and whether that is worth the store work
- [ ] Move sign-in and data from Supabase to our own API (the mobile stories taken out of 009)
- [ ] Update Expo, and check on real phones that what's under Done still works

## Stories — store release requirements (blockers for v1)
- [ ] In-app account deletion: "Delete account" in the app, calling `app/api/account/delete` (Apple rejects apps that create accounts without in-app deletion)
- [ ] Sign in with Apple — required on iOS because Google sign-in is offered (needs the Apple Developer account)
- [ ] Privacy policy linked from the app and both store listings (page itself: 006, Phase 4 — must state schedules are public)
- [ ] App Store / Play Store accounts, store listings, screenshots, data-safety / privacy-label forms
- [ ] EAS setup: `eas.json` build profiles, bundle id / package name, app icon and splash in brand colors
- [ ] Tell existing studios their schedules are now public (privacy policy + terms clause is in 006 Phase 4)

## Stories — v1
- [x] **Punch pass balance and history** (→ 001): active passes per studio ("4 of 10 left, expires Nov 30"), past passes, list of punches with date and class. RLS / RPC so a student reads only their own passes and entries — `my_punch_passes()` (migration 025); home shows the pass in use, Punch passes screen has all passes and punches
- [x] **Punch pass check-in with a QR code** (→ 001, 004): the punch pass card has a "Check in" button that shows a QR code; staff scan it at the door and a punch is recorded through `record_punch` (oldest usable pass first)
  - [x] QR holds a short-lived, single-use token (e.g. valid 60 s, refreshed on screen), never the raw student id — a screenshot can't be reused
  - [x] RPC for the student to issue the token (only for their own linked student record, only with a usable pass)
  - [x] Dashboard scanner page (phone / tablet camera in the browser) for staff: scan → shows student name, pass and remaining entries → confirm → punch; staff pick the class and location (default: the class happening now)
  - [x] Clear errors: expired code, already used, no usable pass (`no_active_pass`), student from another studio
  - [x] After the punch, the student's app shows the new balance
- [ ] **My classes**: the classes the student paid for this period (from `payment`), highlighted in the studio schedule; a "Next class" card on home (day, time, class, location)
- [ ] **Payment history (read-only)**: what they paid, when, for which period / classes / events; credit balance
- [x] **Events**: upcoming events per studio with advance vs. day-of pricing (public, like schedules) — on the studio page, through `public_studio_schedule()` (migration 029)
- [ ] **Join requests**: "Request to join" on a studio page; joining is automatic by default, and a studio setting can require approval (decided 2026-12-22, shared with 011). With approval on, staff see requests in the dashboard and approve. Joining creates the `student` record linked to the profile (or links an existing record); student sees pending / approved
- [ ] In-app password reset (today the email link opens the web app's /reset-password)
- [ ] RLS review: everything a student can read and write is their own data only (add e2e coverage per table)

## Stories — v2
- [ ] **Push notifications**: next period's schedule posted (incl. auto-created periods from 002 — decide whether those notify), new event, punch pass running low or about to expire, class reminder before class. Rebuild the send routes per 006 C1: bearer token + admin of the studio, load the period/event server-side by id, only that studio's users' tokens, at most one send per period/event, rate-limited
- [ ] Notification preferences (per type, per studio)
- [ ] **Check-in for classes** beyond punch passes — scan the studio's QR at the door or tap "Check in" for a class happening now (→ 004)
- [ ] **Profile**: edit name and photo, see account email and linked studios, leave a studio
- [ ] Invite link / studio code as another way to join a studio

## Later — with payments
- [ ] In-app payments (Stripe): buy punch passes, pay for a period's classes, event tickets — check App Store / Play rules (physical services are allowed outside in-app purchase)
- [ ] Book private lessons (needs instructor availability; instructors aren't linked to classes yet)
- [ ] Amounts owed and payment reminders

## Open questions
- One app for all studios, or branded per studio? The PWA is per studio (003)
- QR check-in: does the staff scanner also allow recording attendance for students without a pass (→ 004's attendance model), or punch passes only in v1?
- Should "My classes" use payments only, or also punch-pass attendance?
