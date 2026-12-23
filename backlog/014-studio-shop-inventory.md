---
status: idea
priority: medium
depends_on: [013-student-web-portal]
---
# Studio shop and inventory

## Goal
A studio sells items (water, grip socks, shirts, mats) and knows how many it has left. Its students
order on the website and pay **online or at the studio**. Anyone else with an account can buy too,
paying **online only**. Everybody **picks up at the studio**; there is no delivery.

Phase 1 (inventory and front-desk sales) works without students online, so it doesn't wait for 013.
Phase 2 needs 013 phases 1–3. Phase 3 needs online payment (007 phase 5 or 012 B, and 013 phase 4).

## Decisions (2026-12-22)
- Students can buy items, and pay online or at the studio
- Pickup at the studio only: no addresses, shipping or delivery fees
- **Unpaid orders are held for 3 days.** Each studio can change it in Settings
- **Buying doesn't require joining the studio, only signing in.** Someone who isn't a student there must
  pay online; paying at the studio is for its students
- **The shop is included from the Studio plan up**, not in Starter
- **A paid order nobody picks up** is refunded by hand by the studio

## What exists today (checked 2026-12-22)
Nothing for products: no tables, screens or stock. Related pieces:
- **Payments** belong to classes and periods (`payment`), so a shop sale needs its own record, as punch
  passes and events have
- **Today's takings** (`api/dashboard/frontDesk.js`) adds each kind of sale by hand; the shop must be added
- **Photos:** no file storage is used anywhere in the app yet

## Proposed design

### Items and stock
- `product`: name, description, photo, active or not
- `product_variant`: size or color, price, optional low-stock level. An item without sizes has one
  variant and staff never see the word
- `stock_movement`: every change with its reason (received, sold, returned, damaged, count correction),
  who and when. Stock is the sum of movements, so a wrong number can always be explained
- Stock is kept **per location**, because pickup happens at one. A studio with one location never sees
  the choice

### Orders
`shop_order` and `shop_order_item`, which keep the name and price at the time of the order, so later
price changes don't rewrite old sales. Payment and pickup are tracked separately, because either can
come first:

| | States |
|---|---|
| Payment | unpaid → paid → refunded |
| Pickup | to prepare → ready → picked up, or cancelled |

- **The buyer is the signed-in account** (`profile_id`), with `student_id` only when they're a student of
  that studio. Buying never creates a `student` record, so it doesn't add to the roster or the plan's
  student limit. The order keeps the buyer's name and email, so staff know who is picking up
- **The database checks who can pay at the studio**, not just the screen: without a linked student
  record, an order can only be paid online
- **Ordering holds the items.** Available = stock minus held. Stock goes down at pickup
- **Pay at the studio:** held for the studio's number of days (3 by default), then released
- **Pay online:** held while the payment link is open, then released and the link is closed
- **The last item can't be sold twice:** ordering goes through a database function that locks the stock
  before counting, like `record_punch`
- The server works out the total. The browser only sends items and quantities

### Who can do what
| | Admin | Staff | Student of the studio | Other signed-in person |
|---|---|---|---|---|
| Create items, change prices | Yes | No | No | No |
| Receive and correct stock | Yes | No | No | No |
| Sell, take payment, hand over | Yes | Yes | No | No |
| Refund | Yes | No | No | No |
| Order and pay at the studio | – | – | Yes | No |
| Order and pay online | – | – | Yes | Yes |
| See orders | All | All | Only their own | Only their own |

The shop itself is public, like the schedule: active items, prices and "available" or "sold out", never
the exact stock. It is read through a function, not wider table RLS. Signing in is asked at checkout.

## Stories — 1. Inventory and front-desk sales
- [ ] Migration: products, variants, movements, orders; RLS by role; functions to sell, receive, correct
- [ ] Dashboard "Shop" section (ES: "Tienda") with Items, Stock and Orders; page access in `access.js`
- [ ] Create and edit an item, with sizes, price and photo. Hide an item instead of deleting it once sold
- [ ] Receive stock and correct a count, with a reason; history per item
- [ ] Sell at the front desk: pick items, payment method, done. With a student or a walk-in
- [ ] Undo a sale or take a return: the item goes back to stock or is marked damaged
- [ ] Only on Studio and up, checked in the database too. If a studio drops to Starter, the shop closes to
      new orders but staff can still hand over or refund the open ones
- [ ] Low-stock notice on Today for admins
- [ ] Shop sales in today's takings, by payment method, and in reports, apart from class income
- [ ] Two sales at once of the last item: test that only one succeeds

## Stories — 2. Students order, pay at the studio (→ 013)
- [ ] Public shop page per studio: items, sizes, sold out. Linked from the student area and the studio's
      public page; hidden if the studio sells nothing
- [ ] Setting: days an unpaid order is held (default 3)
- [ ] Cart for one studio at a time, choice of pickup location, order summary
- [ ] "My orders": state, where to pick up, hold-until date, cancel while unpaid
- [ ] Dashboard: orders to prepare, mark ready, take payment, hand over
- [ ] Find an order by the buyer's name or order number, and show "has an order to pick up" on the
      student's card in Check-in
- [ ] Release expired holds. Work it out from the date, so it doesn't depend on a scheduled job
- [ ] Limit on open unpaid orders per student, so nobody holds all the stock

## Stories — 3. Pay online (→ 007 phase 5, 012 B, 013 phase 4)
- [ ] A shop order is one more thing the online payment from 013 can pay for; no second payment system
- [ ] Open checkout to people who aren't students of the studio: sign in or create an account, come back to
      the same cart, pay online. They aren't asked to join
- [ ] No online account connected: non-students see the items but can't order, and are told to buy at the
      studio
- [ ] "My orders" also works for an account with no studios
- [ ] Test: a non-student can't create a pay-at-studio order by calling the database directly
- [ ] The signed webhook marks the order paid, once, even if it repeats
- [ ] Paid after the hold ended: fulfil it if there is stock, otherwise flag it for a refund
- [ ] Refunds are made by hand in Wompi or N1co and recorded here
- [ ] Not picked up: reminder to staff after some days. A paid order is never cancelled on its own

## Later
- [ ] "Your order is ready" by email, push (003) or WhatsApp (011)
- [ ] Cost per item and profit, suppliers, barcode scanning, stock count sheet, CSV import
- [ ] Discounts, and paying with student credit

## Existing code this touches
- New tables go into the unpaid-studio write block (027) and `e2e/isolation.spec.mjs`. A paid order must
  still be recorded while the studio is read-only
- 013's merge of duplicate students must move orders too
- Deleting a student keeps the sale and clears the student, as `event_payment` does
- Photos need storage. Supabase goes away in 009, so use Google Cloud Storage or ship phase 1 without
  photos. Check file type and size on upload

## Done when
A studio adds a shirt with three sizes and its stock. A student orders one, pays online or at the desk,
and picks it up. The stock and the day's takings are right, and nobody could buy one that wasn't there.

## Open questions
1. Are prices shown with IVA included, and must the studio issue a DTE for each item sold? 007 only
   covers DTE for studios paying RitmoPass. Ask the accountant before phase 3
