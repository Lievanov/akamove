---
name: RitmoPass
description: Studio-management dashboard, student app and public site for gyms, pilates, yoga, dance and salsa studios in El Salvador
colors:
  brand-green: "#0F372B"
  brand-green-deep: "#0A2820"
  brand-vermilion: "#E8392B"
  brand-vermilion-deep: "#C42A1E"
  brand-vermilion-deeper: "#A82217"
  brand-bone: "#EFE7DA"
  brand-dark: "#0B1F18"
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
    backgroundColor: "{colors.brand-vermilion-deep}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.brand-dark}"
    textColor: "{colors.brand-bone}"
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

RitmoPass (renamed from aka Move, rebranded 2026-12-21) serves gyms, pilates, yoga, dance and salsa studios in El Salvador. Brand words: **access, wellness, social, strong**, for men and women alike, so the palette left the old pink for something neutral, calm and energetic at once: a bottle green, bone and vermilion palette.

Two registers share one token set. The dashboard (Operate) is a fast, neutral working surface: white fields, ink text, vermilion only on actions, focus and active states. The public site (Persuade) alternates white and bone sections, with green as the brand's own full-bleed surface (the opening picture, the schedule band, the featured pricing tier) and ink for the closing band.

## Colors

Three colors, plus the ink they share (`tailwind.config.js`, mirrored in `mobile/src/lib/theme.js` and the email templates in `supabase/templates/`):

- **Bottle green** `brand-green` `#0F372B`: the brand surface. Bone or white text on it (10.7:1 and 13.1:1). Never vermilion text on green (3.2:1).
- **Vermilion** `brand-vermilion` `#E8392B`: the action color, for large shapes and fills without text. With white text, or as small text, use **`brand-vermilion-deep`** `#C42A1E` (5.7:1 on white, 4.6:1 on bone); hover `brand-vermilion-deeper`.
- **Bone** `brand-bone` `#EFE7DA`: the warm paper ground of the public site and the mobile app.
- **Ink** `brand-dark` `#0B1F18`: green darkened to near-black, for all text (17:1 on white, 14:1 on bone).

### Status (feedback only)
Success green, warning ochre and danger **raspberry** `#A51D4A`. Danger stays off brick red so an error never reads as brand vermilion.

### Categorical (data only)
`category.*` soft/ink pairs tell class types apart in `ClassChips`. They are never decoration.

## Typography

**Public Sans** (SIL Open Font License, via `next/font`) for everything. Headlines use `font-display` at 700 to 800 with tight tracking; body copy stays at 400. No serif: the old Fraunces display face belonged to the previous identity.

## Wordmark

There's no drawn logo yet. `app/components/brand/Wordmark.jsx` sets "Ritmo" in ink and "Pass" in vermilion-deep, in Public Sans 800. On green or ink, use `tone="onDark"` (both halves bone). `Monogram` (a bone "R" on a green rounded square) is the favicon (`app/icon.svg`) and the loading screen mark. Replace both when a designed logo exists.

## Layout

- **Operate (dashboard):** dense, form- and table-first, compact padding, built for scanning and fast entry.
- **Persuade (public site, `app/components/landing/Sections.jsx`):** nine sections, each answering one question with a real product screen:
  1. The opening: one person (a wooden mannequin, in vermilion) goes through six little isometric sets (`StudioHero`, `app/components/landing/studio/`, drawn with the anatomy skill's kit): reception, where they scan the QR on the kiosk (the RitmoPass name sits under the code, not on the wall), then salsa, yoga, a pilates reformer, a barbell squat and a bouldering wall they climb, top out on and cheer from, and back to the start, on a loop of about 35 s (`TEMPO` in `scene.mjs` sets the pace of each activity). Each set is its own place, never corners of one gym, with its own light made from the brand's green and bone (reception green, salsa night, yoga bone, pilates sage, weights mid green, climbing plywood; the `[data-set]` blocks in `studio.css`). The one transition is a jump: they crouch, tuck, and the next set spreads in a circle from where they land. The pass card belongs to the studio on show ("Estudio de baile", its own pass size and count) and takes one class off per check-in; never one pass counting down across activities, since a pass is only good at the studio that sold it. Reception ("Tu estudio") goes from 7 to 6, the example the next section goes on with. Hips and ribcage move separately, feet stay planted until they step, every foot casts a contact shadow and nobody holds perfectly still; keep those when changing or adding an activity. Buttons (Check-in, Baile, Yoga, Pilates, Pesas, Escalada) jump to a step and a pause button stops it (a step picked while paused shows its best pose). Without JavaScript, and under reduced motion until Play is pressed, it shows the QR at the kiosk with the pass held up to it.
  2. How a check-in works.
  3. The notebook next to the roster.
  4. A sample pass sale the reader can change.
  5. One recorded class.
  6. Studio types, with a sample week.
  7. A pass with no classes left: the student buys one on their phone (`BuyPass`). It plays once when it comes into view, the visitor can tap through it or pause it, and under reduced motion it waits for "Ver la compra". Paying in the app isn't built, so the section says "próximamente".
  8. The public schedule.
  9. Pricing, then the closing band.

  Sections run `py-24` in `max-w-6xl` columns. Names, prices and schedules in the screens are samples and are labeled as such.
- The page scrolls the window: `html, body` use `overflow-x: clip`, never `hidden`, which would make `<body>` the scroll container.

## Shapes and depth

Buttons and inputs use `rounded-md`. Dialogs use `rounded-lg`. Chips and pills use `rounded-full`. Persuade cards and phone mockups use `rounded-3xl`. Surfaces are flat. The only shadows are `shadow-sm` on dashboard fields, `shadow-lg`/`shadow-xl` on floating menus and dialogs, and the soft ink shadow under the landing page's phone mockups.

## Do's and Don'ts

### Do:
- **Do** keep to green, vermilion and bone (plus ink and their opacity steps) everywhere: dashboard, mobile app, emails.
- **Do** use vermilion-deep for any vermilion that carries or is text.
- **Do** show real RitmoPass screens on the public site and label the sample data in them. A screen for something not built yet says "próximamente".

### Don't:
- **Don't** put vermilion text on green, or green fills inside the dashboard's working surfaces beyond the wordmark and small accents.
- **Don't** add a fourth brand color for one chart or banner.
- **Don't** use stock photos. Use real studio photos when the user supplies them; until then, use type, color, product screens and the studio illustration. Its person is a jointed wooden mannequin (vermilion), never a drawn face, so they stand for anyone, men and women.
