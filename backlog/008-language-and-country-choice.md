---
status: next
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
- **Changing it later:** in Settings, on the General tab.
- **Country is fixed** once the studio is created (it picks Stripe or Wompi), as in 007.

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
- [ ] Migration: `profiles.locale text check (locale in ('en','es'))` (null = not chosen
      yet), added to the profile UPDATE column grant
- [ ] `i18n/request.js`: cookie first, then domain; a small `setLocale(locale)` client
      helper: sets the cookie, saves the profile when signed in, `router.refresh()`
- [ ] Sign-in sync: on dashboard load, if `profiles.locale` differs from the cookie,
      set the cookie and refresh (once). New sign-ups with no saved language keep the
      page's language and it's saved
- [ ] `lib/market.js`: separate `LOCALES` from `MARKETS`; `intlLocaleFor(locale, market)`;
      `useFormat()` takes the active studio's market
- [ ] Switch market-from-language code to `tenant.market`: `usePaymentMethods`, the
      onboarding market, Wompi/Stripe choice in onboarding checkout
- [ ] Onboarding: country + language step (timezone default from the country; payment
      step shows Stripe or Wompi pricing for the chosen country)
- [ ] Settings → General: "Language / Idioma" section (saves this person's language)
- [ ] Header EN/ES switch on the landing page, login, pricing and delete-account pages
      (needs those pages translated first: 007 phase 1 "public pages")
- [ ] Drop 007 phase 2's "redirect a signed-in user to their studio's market domain":
      the language no longer follows the domain
- [ ] Supabase Auth: add each domain's URL (and `http://sv.localhost:3000/**` for dev) to
      Redirect URLs, so Google sign-in returns to the domain it started on
- [ ] E2E:
  - onboarding as US + Spanish and as SV + English: market, payment methods and
    language each follow the right choice
  - switching language in Settings persists across sign-out and sign-in
  - the signed-out EN/ES switch
  - billing route errors in the cookie's language

## Open questions
- **Staff can't open Settings**, so with "change it in Settings" only admins can change
  their language. What should staff get? Either a staff-reachable "Idioma" option (e.g.
  in the sidebar menu), or the language of the admin who invited them.
- **Mobile app** (students): follow the device language, or reuse `profiles.locale`
  (the same profile signs into both)? Today it's still 007's open question.
- **Emails** (Resend, later): send in the recipient's `profiles.locale`.
