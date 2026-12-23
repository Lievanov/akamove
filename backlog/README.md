# Backlog

One file per epic. Each epic has frontmatter (`status`, `priority`, `depends_on`), a goal,
a checklist of stories, and open questions. Update the checklist in the same commit as the work.
When every story is done (migrations run, hand checks passed), set `status: done` and move the
file to `completed/`.

**Statuses:** `idea` → `next` → `in-progress` → `done`

## Work order
Work from top to bottom. Ticket numbers are only names, not the order. Some tickets appear more than
once because their phases belong at different moments. Proposed 2026-12-22.

**A. Foundation**
1. [008](008-language-and-country-choice.md) + [006](006-security-privacy-compliance.md) phase 1 — apply the pending migrations in number order, then close 008's last stories
2. ~~[006](006-security-privacy-compliance.md) phase 5, only the Next.js upgrade~~ — done 2026-12-22
3. [009](009-leave-supabase.md) — all phases, starting with the proof of concept. Set up the staging part of [005](005-production-launch.md) (hosting) before its phase 3

**B. Students** (required before launch, decided 2026-12-22)

4. ~~[010](010-limited-classes-and-booking.md) steps 1, 2 and 4 — class limits, staff booking, check-in, rename~~ — built 2026-12-23, ahead of 009; migration 033 to run
5. [013](013-student-web-portal.md) phases 1–3 — student website, view only
6. [010](010-limited-classes-and-booking.md) step 3 = 013 phase 5 — students book
7. [013](013-student-web-portal.md) phase 4 — students pay online by themselves on the website. The payment side (007 phase 5 + [012](012-n1co-payments.md) B) is built; it still needs a real test payment with each provider

**C. Launch**

8. [006](006-security-privacy-compliance.md) — every other `[blocker]`, phases 2–5, on the new stack. Include 013's first story (students can read staff `notes`), so it isn't live at launch
9. [007](007-spanish-and-wompi.md) — the code is done. Left: Wompi test payment on staging, Resend, DTE provider, legal review
10. [005](005-production-launch.md) — production launch

**D. After launch**

11. [003](003-studio-pwa.md) — installable app per studio
12. [011](011-whatsapp-bot.md) — WhatsApp assistant. Its step 0 (does Meta allow it in El Salvador?) is only research and can be done any time
13. [004](004-check-in.md) — the rest of check-in
14. [014](014-studio-shop-inventory.md) — shop and inventory
15. [015](015-native-student-apps.md) — paused, only if the PWA falls short

## In progress
- [010 — Limited classes and booking ("Clase por pase")](010-limited-classes-and-booking.md) — steps 1, 2 and 4 built 2026-12-23 (limits, staff booking, check-in, rename); waiting on migration 033. Left: step 3, students book on the student website (013)

- [009 — Remove Supabase and move to Google Cloud](009-leave-supabase.md) — no Supabase software and no Firebase, before the first studio signs up; Better Auth + own API routes + Cloud SQL. Proof of concept passed locally (`poc/009`); schema review done, waiting on migration 032; left in phase 0: real Cloud SQL and Google sign-in. Blocks 005

- [008 — Choose your country and language](008-language-and-country-choice.md) — per-person language, country at onboarding, Settings (admins) and sidebar (staff), signed-out EN/ES switch done; Spanish / El Salvador is the default, US disabled in onboarding; code done and migration 028 applied; left: add the dev redirect URLs in Supabase Auth by hand

- [007 — El Salvador market: Spanish + Wompi SV](007-spanish-and-wompi.md) — all the code is done (2026-12-22), including students paying online and memberships; waiting on migrations 030 and 031, real Wompi test payments, Resend, a DTE provider and legal review

- [012 — N1co as a payment method (El Salvador)](012-n1co-payments.md) — manual method and students paying online done (2026-12-22, with 007); waiting on a real test payment and N1co's answers

- [006 — Security, abuse limits, privacy & legal compliance](006-security-privacy-compliance.md) — Phase 1 code done 2026-10-13; waiting on migrations 018–022 in the cloud project. Blocks 005

## Next
- [013 — Student website](013-student-web-portal.md) — join as a studio or as a student; students get `/student` (several studios, schedule, classes left, payments), never the dashboard. Phases 1–3 can start now; paying online waits for 007 phase 5 / 012
- [003 — Installable app per studio (PWA)](003-studio-pwa.md) — the student website (013) installed with the studio's name and logo, at `/s/[slug]`, with notifications; decided 2026-12-22 instead of the native app. Starts after 013 phases 1–3

## Later
- [004 — Student check-in (app + appless)](004-check-in.md) — depends on 001, 013
- [011 — WhatsApp assistant for each studio](011-whatsapp-bot.md) — an MCP server connected to Meta's own agent, one number per studio; first check that Meta allows it in El Salvador. Depends on 007, 009, 010
- [014 — Studio shop and inventory](014-studio-shop-inventory.md) — items with stock per location; students pay online or at the studio, anyone else signed in pays online; pickup at the studio only. Studio plan and up. Phase 1 (inventory + front-desk sales) can start alone; ordering depends on 013
- [005 — Production launch (Google Cloud)](005-production-launch.md) — depends on 001, 002, 006, 007, 009, 010, 012, 013

## Ideas
- [015 — Native student apps (iOS / Android)](015-native-student-apps.md) — paused 2026-12-22, was 003; the code stays in `mobile/` (sign-in, studio directory, schedules, punch passes and check-in QR work)

## Done
- [001 — Punch pass (stamp card)](completed/001-punch-pass.md) — done 2026-10-13
- [002 — Keep same classes across periods + auto-create periods](completed/002-same-period-and-auto-create.md) — done 2026-10-13
