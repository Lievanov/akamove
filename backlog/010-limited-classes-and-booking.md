---
status: next
priority: high
depends_on: [001-punch-pass]
---
# Limited classes and booking ("Clase por pase")

## Goal
A studio with limited spots (e.g. pilates with 8 reformers) sells packs of classes. The student
picks a class on a date, takes one of its spots, and one class comes off their pass. Studios that
sell unlimited classes by period keep working as they do today.

## What exists today (checked 2026-12-22)
| Need | Today |
|---|---|
| Sell a pack of N classes | Yes: pass types and sold passes (001) |
| Due date | Yes, optional: a pass type's validity in days sets the pass's `expires_on`; staff can change it |
| Use one class | Yes: by hand or by QR. Oldest usable pass first; refused when used up or expired |
| Maximum students per class | **No.** `location.capacity` exists but is only shown, never enforced |
| A class on a date | **No.** `period_location_class` says "Mondays 18:00", not "Monday, January 5" |
| Book / cancel a spot | **No** |

A maximum alone isn't enough: 8 spots only means something for one date. The dated class is the
main thing to build.

## Proposed design
**Limit.** `class.capacity` (empty = unlimited, as today), with an optional override on the
schedule slot for a smaller room. A class with a limit is booked; one without isn't.

**Dated class.** `class_session`: class, location, `starts_at`, capacity, cancelled or not. Dates
are worked out from the weekly schedule, and a row is saved only on the first booking or
cancellation. Unique on (class, location, `starts_at`), not on the slot id, because saving a
period deletes and re-creates every slot.

**Booking.** `class_booking`: session, student, status (`booked`, `attended`, `no_show`,
`cancelled`, `late_cancelled`), what covers it (`pass` or `pay_at_studio`), and the pass entry it
used, if any. `pay_at_studio` (decided 2026-12-22, → 011) holds a spot before paying; the front
desk records the payment. One live booking per student and session.

**When the pass is charged: at booking.** Booking creates the `punch_pass_entry` right away and
cancelling in time deletes it. Remaining is still total minus entries everywhere, and a student
can't book 5 classes with 1 left. The pass must be valid on the date of the class, not just on
the day of booking.

**All writes go through database functions**, like `record_punch`. Booking locks the session row
before counting, so two people can't take the last spot.

## Stories — 1. Limits and staff booking (usable without the app)
- [ ] Maximum students on the class form; optional override per slot in the period schedule
- [ ] Migration: capacity columns, `class_session`, `class_booking`, RLS, booking and cancel functions
- [ ] Split pass selection out of `record_punch`: it only accepts staff, and students will book too
- [ ] Save a period's schedule in one transaction, keeping the slots that didn't change. Warn when a
      removed or moved slot has future bookings
- [ ] Class page: upcoming dates with "6 / 8"; open one to see, add and remove students
- [ ] Classes with a limit can't be picked in a period payment (`PaymentForm`)
- [ ] Settings: hours before class to cancel for free (default 12), and how far ahead students can book
- [ ] Cancel one date (holiday, sick instructor): every student gets their class back
- [ ] Two bookings at once for the last spot: test that only one succeeds

## Stories — 2. Check-in
- [ ] QR and front-desk check-in mark an existing booking as attended **without a second charge**
- [ ] No booking: take a free spot and charge the pass, or say the class is full
- [ ] Mark no-shows; the class stays used

## Stories — 3. Students book on the student website (→ 013)
- [ ] Studio schedule by date, with spots left (public function returns counts, never names)
- [ ] Book, cancel and "My classes", with clear errors: full, no usable pass, pass expires before the class
- [ ] Booked classes shown apart from used ones in the pass history

## Stories — 4. Rename "Pase de clases" to "Clase por pase"
- [ ] The section and way of paying become "Clase por pase"; the thing sold stays a "pase"
      ("Vender pase", "Pase de 10 clases"). Web and mobile `es.json`, tests that check the text
- [ ] Tables, routes and code keep `punch_pass`; English stays "Punch pass"

## Later
- [ ] Waitlist, reminders before class (needs push, 003), buying a pass online (→ 013)
- [ ] Passes limited to some class types (today a pass is valid for any class)

## Existing code this touches
- `auto_create_periods()` must copy the slot override, or it disappears every month
- New tables go into the unpaid-studio write block (027) and `e2e/isolation.spec.mjs`
- Undoing a pass entry that belongs to a booking must also free the spot
- Entries can now be in the future: check pass history, "To renew" and last entry in `frontDesk.js`
- 009 (leaving Supabase): only tables and SQL functions here, so it moves with the other migrations

## Decisions (2026-12-22)
- **Late cancellation or no-show:** the student loses the class. Cancelling is free up to 12 hours
  before; each studio can change the hours in Settings.
- **Period payments don't cover limited classes.** Periods are for studios that don't charge per
  class. A per-class studio still uses a period to hold its weekly schedule, without prices.
- **Nobody goes over the maximum.** An admin raises the limit instead.
- **Students book for themselves at launch:** step 3, on the student website, is required before
  production. This replaces the earlier decision that staff booking was enough.

## Open questions
1. `pay_at_studio` bookings have no pass to charge: what happens on a late cancellation or no-show?
