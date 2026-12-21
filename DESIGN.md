---
name: RitmoPass
description: Studio-management dashboard, student app and public site for gyms, pilates, yoga, dance and salsa studios in El Salvador
colors:
  brand-teal: "#0E5B63"
  brand-teal-deep: "#0A464D"
  brand-coral: "#E8673F"
  brand-coral-deep: "#C24A26"
  brand-coral-deeper: "#A83E1F"
  brand-sand: "#F5EEE4"
  brand-dark: "#0B2A2F"
  success: "#1F7A4D"
  success-soft: "#E6F3EB"
  warning: "#8F5300"
  warning-soft: "#FCF0DC"
  danger: "#A51D4A"
  danger-soft: "#FBE8EE"
typography:
  display:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "clamp(2.3rem, 8.5vw, 3.6rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Public Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  sm: "6px"
  md: "8px"
  full: "9999px"
  card: "24px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "40px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.brand-coral-deep}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.brand-dark}"
    textColor: "{colors.brand-sand}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.brand-dark}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
---

# Design System: RitmoPass

## Overview

RitmoPass (renamed from aka Move, rebranded 2026-12-21) serves gyms, pilates, yoga, dance and salsa studios in El Salvador. Brand words: **access, wellness, social, strong**, for men and women alike, so the palette left the old pink for something neutral, calm and energetic at once: the "Pacífico" palette.

Two registers share one token set. The dashboard (Operate) is a fast, neutral working surface: white fields, ink text, coral only on actions, focus and active states. The public site (Persuade) alternates white and sand sections, with teal as the brand's own full-bleed surface (the opening picture, the schedule band, the featured pricing tier) and ink for the closing band.

## Colors

Three colors, plus the ink they share (`tailwind.config.js`, mirrored in `mobile/src/lib/theme.js` and the email templates in `supabase/templates/`):

- **Teal** `brand-teal` `#0E5B63`: the brand surface. Sand or white text on it (6.8:1 and 7.8:1). Never coral text on teal (2.4:1).
- **Coral** `brand-coral` `#E8673F`: the action color, for large shapes and fills without text. With white text, or as small text, use **`brand-coral-deep`** `#C24A26` (4.9:1 on white); hover `brand-coral-deeper`.
- **Sand** `brand-sand` `#F5EEE4`: the warm paper ground of the public site and the mobile app.
- **Ink** `brand-dark` `#0B2A2F`: teal darkened to near-black, for all text (15:1 on white, 13:1 on sand).

### Status (feedback only)
Success green, warning ochre and danger **raspberry** `#A51D4A`. Danger moved off brick red so an error never reads as brand coral.

### Categorical (data only)
`category.*` soft/ink pairs tell class types apart in `ClassChips`. They are never decoration.

## Typography

**Public Sans** (SIL Open Font License, via `next/font`) for everything. Headlines use `font-display` at 700 to 800 with tight tracking; body copy stays at 400. No serif: the old Fraunces display face belonged to the previous identity.

## Wordmark

There's no drawn logo yet. `app/components/brand/Wordmark.jsx` sets "Ritmo" in ink and "Pass" in coral-deep, in Public Sans 800. On teal or ink, use `tone="onDark"` (both halves sand). `Monogram` (a sand "R" on a teal rounded square) is the favicon (`app/icon.svg`) and the loading screen mark. Replace both when a designed logo exists.

## Layout

- **Operate (dashboard):** dense, form- and table-first, compact padding, built for scanning and fast entry.
- **Persuade (public site, `app/components/landing/Sections.jsx`):** nine sections, each answering one question with a real product screen:
  1. The opening: a full-bleed teal picture of a studio in miniature (`StudioHero`, `app/components/landing/studio/`): an isometric model studio, drawn with the anatomy skill's kit, where one person (a wooden mannequin, in coral) scans their pass on their phone at the check-in kiosk, then takes each class in turn (salsa, yoga, a pilates reformer, a barbell squat), fading out of one station and into the next with no walking, on a loop of about 58 s. Buttons (Check-in, Salsa, Yoga, Pilates, Pesas) jump to a step, a pause button stops it and reduced motion shows one still frame. The name, promise and action sit over its open top-left corner.
  2. How a check-in works.
  3. The notebook next to the roster.
  4. A sample pass sale the reader can change.
  5. One recorded class.
  6. Studio types, with a sample week.
  7. A pass with no classes left.
  8. The public schedule.
  9. Pricing, then the closing band.

  Sections run `py-24` in `max-w-6xl` columns. Names, prices and schedules in the screens are samples and are labeled as such.
- The page scrolls the window: `html, body` use `overflow-x: clip`, never `hidden`, which would make `<body>` the scroll container.

## Shapes and depth

Buttons and inputs use `rounded-md`. Dialogs use `rounded-lg`. Chips and pills use `rounded-full`. Persuade cards and phone mockups use `rounded-3xl`. Surfaces are flat. The only shadows are `shadow-sm` on dashboard fields, `shadow-lg`/`shadow-xl` on floating menus and dialogs, and the soft ink shadow under the landing page's phone mockups.

## Do's and Don'ts

### Do:
- **Do** keep to teal, coral and sand (plus ink and their opacity steps) everywhere: dashboard, mobile app, emails.
- **Do** use coral-deep for any coral that carries or is text.
- **Do** show real RitmoPass screens on the public site and label the sample data in them.

### Don't:
- **Don't** put coral text on teal, or teal fills inside the dashboard's working surfaces beyond the wordmark and small accents.
- **Don't** add a fourth brand color for one chart or banner.
- **Don't** use stock photos. Use real studio photos when the user supplies them; until then, use type, color, product screens and the studio illustration. Its person is a jointed wooden mannequin (coral), never a drawn face, so they stand for anyone, men and women.
