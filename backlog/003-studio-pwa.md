---
status: next
priority: medium
depends_on: [013-student-web-portal]
---
# Installable app per studio (PWA)

## Goal
A student installs **their studio's app** from the web, with no app store. The phone's home screen
shows the studio's name and logo, it opens straight into that studio, and it can send notifications.

013 builds the student pages and their data. This epic only turns them into an app per studio. It can
start once 013 phases 1–3 are done. It replaces the native app for now (→ 015, an idea).

## Decisions (2026-12-22)
- **PWA instead of the native app.** The code in `mobile/` stays, paused (→ 015)
- **On top of 013**, which keeps the pages, joining and payments
- **Per studio = the studio's name and logo.** Colors stay RitmoPass. A student in two studios
  installs two apps
- **Address: `/s/[slug]`**, a path on the one domain, not a subdomain

## What exists today (checked 2026-12-22)
| Need | Today |
|---|---|
| Address name per studio | **Half.** `tenant.slug` exists and is unique, but creating a studio leaves it empty |
| Studio logo | **No.** No column, and no file storage anywhere in the app |
| Manifest, service worker | **No** |
| Notifications | **No.** `profiles.push_token` holds one Expo token, for the native app |
| Student pages on the web | **No** (→ 013) |

## Proposed design
**One manifest per studio**, built by the server at `/s/[slug]/manifest.webmanifest`: the studio's name
and icons, with `id`, `start_url` and `scope` set to `/s/[slug]/`. Different ids and scopes are what let
one phone hold two studios' apps.

**Slug.** Made from the studio's name when it is created. Unique, lowercase, no accents, with a list of
reserved words. Installed apps and printed QR codes point to it, so an old slug keeps redirecting and is
never given to another studio.

**Logo.** Uploaded by an admin in Settings, and turned into the icon sizes phones need, including
Android's maskable one. Without a logo: the studio's initials on bottle green. Files go to Google Cloud
Storage, the same storage 014 needs for photos.

**Notifications.** Standard Web Push with our own keys, so no Firebase project. A new table holds one
row per device and studio; `profiles.push_token` isn't used. On iPhone they only work after the app is
on the home screen (iOS 16.4 or later), so permission is asked after installing, never on first visit.

**Offline.** The service worker keeps the app's shell and the last schedule seen. Balances show when they
were last updated. The check-in QR always needs a connection, because its code lasts 60 seconds. Saved
data is deleted on sign-out.

## Stories — 1. Address and identity
- [ ] Migration: fill `tenant.slug` for existing studios, set it in `create_tenant_and_admin`, make it
      required, check its format, and keep old slugs for redirects. Today an admin can update the
      column directly, so the checks belong in the database
- [ ] Settings (admins): see and change the address, with a warning about printed QR codes
- [ ] File storage, and logo upload in Settings: check type and size, and re-encode the image. No SVG,
      because it can carry scripts
- [ ] Icon sizes and the initials fallback

## Stories — 2. Install
- [ ] Manifest per studio, plus the tags iPhone reads (`apple-touch-icon`, app title)
- [ ] "Install the app" in the student area: a button where the browser allows it, and steps with
      pictures on iPhone, which has no install button
- [ ] Links opened inside WhatsApp or Instagram can't install: explain how to open them in the browser
- [ ] Sign-in works inside the installed app, Google included. On iPhone the installed app doesn't share
      the browser's session, so the student signs in again
- [ ] Printable QR for the front desk, using 013's join link, that leads to joining and then installing
- [ ] Checked by hand on a real iPhone and Android: two studios installed side by side, each with its
      own name and icon and opening its own studio

## Stories — 3. Offline and updates
- [ ] Service worker limited to `/s/[slug]/`; it never touches the dashboard
- [ ] Offline screen, last schedule seen, and "updated at" on balances
- [ ] A new version reaches installed apps without reinstalling
- [ ] Nothing of one student is left for the next person who signs in on that phone

## Stories — 4. Notifications
- [ ] `push_subscription`: profile, studio, device keys, language. Dead subscriptions are removed
- [ ] Send routes per 006 C1: check who is calling, load the period or event on the server, only that
      studio's students, at most once per period or event, rate-limited
- [ ] What to send: next period's schedule posted (decide whether auto-created ones notify, → 002), new
      event, pass running low or about to expire
- [ ] Class reminders, for booked classes (→ 010)
- [ ] The student picks which kinds they get, per studio

## Before opening to the public (→ 006)
- [ ] Privacy policy covers notifications and the browser push services that deliver them
- [ ] Studios confirm they have the right to use the logo they upload

## Done when
A student scans the QR at a studio, joins, installs an app with that studio's name and logo on an iPhone
and on an Android, opens it straight into that studio, and gets a notification when the next period is
posted.

## Existing code this touches
- 013's student pages live at `/s/[slug]/…`, so its routes and this epic's scope match
- New tables go into the unpaid-studio write block (027) and `e2e/isolation.spec.mjs`
- 009 (leaving Supabase): file storage starts on Google Cloud, never on Supabase Storage

## Open questions
1. Is the studio's own logo on every plan, or Studio and up? Without it, Starter would show initials
2. What does a student see if their studio closes or stops paying?
