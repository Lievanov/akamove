# Backlog

One file per epic. Each epic has frontmatter (`status`, `priority`, `depends_on`), a goal,
a checklist of stories, and open questions. Update the checklist in the same commit as the work.
When every story is done (migrations run, hand checks passed), set `status: done` and move the
file to `completed/`.

**Statuses:** `idea` → `next` → `in-progress` → `done`

## In progress
- [008 — Choose your country and language](008-language-and-country-choice.md) — per-person language, country at onboarding, Settings (admins) and sidebar (staff), signed-out EN/ES switch done; Spanish / El Salvador is the default, US disabled in onboarding; waiting on migration 028

- [007 — El Salvador market: Spanish + Wompi SV](007-spanish-and-wompi.md) — phase 1: next-intl, host → language, formatters, UI kit, dashboard shell, Students/Notes, Classes/Periods/Locations/Instructors, Payments/private lessons/events, Check-in, Settings + Membership, public pages, Charts done (phase 1 complete); phase 6: mobile app and auth emails translated (cloud email templates to paste by hand). Phase 4 (Wompi for studios) built and tested with simulated webhooks; left: a run against a Wompi test business, email reminders, DTE

- [006 — Security, abuse limits, privacy & legal compliance](006-security-privacy-compliance.md) — Phase 1 code done 2026-10-13; waiting on migrations 018–022 in the cloud project. Blocks 005

- [003 — Native student apps (iOS / Android)](003-native-student-apps.md) — `mobile/` app: auth, studio directory and public schedules done (waiting on migrations 023–024); v1 punch pass balance + QR check-in done (waiting on migrations 025–026); next: my classes, payment history, events, join requests; release blockers and v2 (push, profile) planned

## Next
_None._

## Later
- [004 — Student check-in (app + appless)](004-check-in.md) — depends on 001, 003
- [005 — Production launch (Firebase App Hosting + Supabase Pro)](005-production-launch.md) — depends on 001, 002, 006

## Done
- [001 — Punch pass (stamp card)](completed/001-punch-pass.md) — done 2026-10-13
- [002 — Keep same classes across periods + auto-create periods](completed/002-same-period-and-auto-create.md) — done 2026-10-13
