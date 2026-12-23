---
status: in-progress
priority: high
depends_on: [007]
---

# 008 — Choose your country and language

**Goal:** language becomes a personal choice instead of something the domain decides.
A new user with no studio is asked **which country they work in** and **which language
they want**. The admin can change their language later in Settings. The country sets
the studio's market (payments, payment methods, default timezone); the language only
sets the text.

## Decisions (2026-12-21)
- **Country and language are independent.** Any combination works: a US studio run in
  Spanish, an El Salvador studio in English.
- **Language is per person** (`profiles.locale`), not per studio. This replaces 007's
  "an `sv` studio is Spanish for every role".
- **Signed out (landing, login, pricing):** the domain decides as today (`.sv` = Spanish),
  plus an EN/ES switch in the header that is remembered on the device (cookie).
- **Changing it later:** admins in Settings (General tab); staff in the sidebar, since they
  can't open Settings.
- **Country is fixed** once the studio is created (it picks Stripe or Wompi), as in 007.

## Update (2026-12-21, later)
- **Spanish and El Salvador are the main market.** The site defaults to Spanish on every
  host except an `en.` one; onboarding pre-selects El Salvador and shows the United
  States as a disabled "coming soon" option. US code (Stripe) stays as is.

## How it works
- **Where the language comes from, per request** (`i18n/request.js`): the `NEXT_LOCALE`
  cookie, then the domain (`MARKET_OVERRIDE` still forces one). After sign-in the app sets
  the cookie from `profiles.locale`, so server pages, route handlers (billing errors),
  Stripe Checkout and Wompi link names all follow the person's choice.
- **Split language from market in code.** Today `lib/market.js` derives one from the
  other. After this change:
  - The language picks the messages. Date and number formats use the language plus the
    studio's country region (`es` + SV → `es-SV`, `es` + US → `es-US`, `en` → `en-US`).
  - The studio's `tenant.market` drives payment methods (`usePaymentMethods`), the
    payment provider (already), the Wompi yearly default and the default timezone.
  - Anything that reads the market from the page language today gets switched to
    `tenant.market`.
- **Onboarding** (`/onboarding/create-tenant`): a first step with two choices:
  - **País:** Estados Unidos / El Salvador. It goes to `create_tenant_and_admin(p_market)`,
    which already exists, and sets the default timezone.
  - **Idioma:** English / Español, pre-selected from the page's current language.
  - Picking the language switches the page at once and is saved to the profile.

## Stories
- [x] Migration: `profiles.locale text check (locale in ('en','es'))` (null = not chosen
      yet), added to the profile UPDATE column grant
- [x] `i18n/request.js`: cookie first, then domain; a small `setLocale(locale)` client
      helper: sets the cookie, saves the profile when signed in, `router.refresh()`
- [x] Sign-in sync: on dashboard load, if `profiles.locale` differs from the cookie,
      set the cookie and refresh (once). Nothing is saved until the person chooses
      (onboarding, Settings, sidebar): until then the domain decides
- [x] `lib/market.js`: `LOCALES` separate from `MARKETS`, `localeFor()`, `LOCALE_COOKIE`.
      Formats stay per language (es → es-SV): for dates and US dollars es-SV and es-US
      print the same, so `useFormat()` doesn't need the market
- [x] Switch market-from-language code to `tenant.market`: `usePaymentMethods`, the
      onboarding market, Wompi/Stripe choice in onboarding checkout
- [x] Onboarding: country + language step (timezone default from the country; payment
      step shows Stripe or Wompi pricing for the chosen country)
- [x] Settings → General: "Language / Idioma" section (saves this person's language)
- [x] Staff: the same picker in the sidebar (they can't open Settings), decided 2026-12-21
- [x] Onboarding in El Salvador with Pro Studio yearly went over Wompi's $1,000 link cap:
      the plan picker now offers Pro Studio monthly only there and says why (2026-12-23)
- [x] Migration 028 is in the cloud project (checked 2026-12-23)
- [x] Header EN/ES switch on the landing page (its nav bar); landing, pricing section and
      delete-account page translated. The login page has no switch yet (it follows the
      cookie or the domain)
- [x] Drop 007 phase 2's "redirect a signed-in user to their studio's market domain":
      the language no longer follows the domain
- [x] Google sign-in sends its return address with a trailing slash: `/**` redirect URLs
      don't match a bare origin. `sv.` and `en.localhost:3000` are in `supabase/config.toml`
- [ ] Supabase Auth, by hand in the cloud project: add `http://sv.localhost:3000/**` and
      `http://en.localhost:3000/**` to Redirect URLs, so Google sign-in returns to the domain
      it started on. The real domains are added at launch (005)
- [x] E2E (`e2e/language.spec.mjs`, `e2e/i18n.spec.mjs`):
  - onboarding as US + Spanish and as SV + English: market, payment methods and
    language each follow the right choice
  - a saved language wins on a new device on the other domain
  - Settings (admins) and the sidebar (staff) save the language
  - billing route errors in the cookie's language
  - (with the header switch story) the signed-out EN/ES switch

## Open questions
- **Mobile app** (students): follow the device language, or reuse `profiles.locale`
  (the same profile signs into both)? Answered: `profiles.locale`, else the phone's.
- **Emails**: answered, sent in the recipient's language (`lib/email/`, 007).
