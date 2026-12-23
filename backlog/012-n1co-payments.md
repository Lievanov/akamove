---
status: in-progress
priority: high
depends_on: [007-spanish-and-wompi]
---
# N1co as a payment method (El Salvador)

## Goal
Salvadoran studios can use N1co as well as Wompi. Each studio connects the account it already has.

## What's left (2026-12-22)
A and B are built and tested against a stand-in for N1co's API written from its docs; nothing has
been tried with N1co itself. Left: a test account to pay a real link, and N1co's answers to what isn't
documented.

## Three ways to use it
| | What it means | Size |
|---|---|---|
| A. Manual | Staff pick "N1co" when recording a payment they already received | Very small |
| B. Students → studio | A payment link from the studio's own N1co account; the payment records itself | Large, shared with 007 phase 5 |
| C. Studios → RitmoPass | Studios pay their plan with N1co instead of Wompi | Large |

**Proposed: A now, B together with 007 phase 5, C only if there's a reason to leave Wompi** (plans
are already built on it).

## What N1co offers (docs read 2026-12-22, nothing tried yet)
- **Payment links by API:** `POST /paymentlink/checkout` with amount, our reference, success / cancel
  URLs and expiry (24 hours by default). The studio creates the key itself in N1co's portal
- **Status:** `GET /paymentlink/order/{orderCode}` → PENDING, PAID, CANCELLED or FINALIZED
- **Webhooks:** set per store in the portal, signed with HMAC-SHA256 of the raw body (Base64,
  `X-H4B-Hmac-Sha256`), with an event id to ignore repeats. Only 3 quick retries, so a missed one
  must be recovered by asking for the status
- **Automatic recurring charges:** plans and subscriptions. Could suit monthly memberships. Needs
  credentials that N1co's team hands out
- **Saved cards:** the API takes the full card number and CVV from us. Don't use it: cards must stay
  with the provider. Use N1co's hosted links only
- **Test environment:** yes, opened from the portal

**Not documented:** fees (agreed with each business; 3D Secure is charged apart), amount limits,
single-use links, closing an unpaid link, refunding a link payment, and one account acting for many
studios.

## Stories — A. Manual method
- [x] Add "N1co" to El Salvador's `paymentMethods` (`lib/market.js`), with its label in `en.json` and
      `es.json`
- [x] Check it in payments, pass sales and today's takings; add it to `e2e/i18n.spec.mjs`

## Stories — B. Students pay the studio online (with 007 phase 5)
- [ ] N1co test account: create a link, pay it, receive the webhook, check the status
- [ ] Ask N1co for what isn't documented (list above)
- [x] One provider interface for Wompi and N1co (`lib/payments/providers/`): create link, verify webhook, read status
- [x] Settings: the studio picks Wompi or N1co and enters its keys. Stored encrypted, server-only,
      never sent back to the browser
- [x] Webhook per connected account, checked with that studio's secret. Applied once, only when the amount and
      reference match. N1co's notice has no amount, so its API is asked before recording anything
- [x] Catch missed webhooks: open links are checked when the student returns, by staff, and overnight
- [x] A link paid twice, short or after it was cancelled is flagged in Payments → Online to refund
- [x] Ready for the WhatsApp assistant (011): it calls `createOrder()`, not Wompi directly

## Later
- [ ] Automatic monthly memberships with N1co subscriptions
- [ ] C. RitmoPass plans paid with N1co

## Open questions
1. ~~Which of A, B and C?~~ Decided 2026-12-22: A and B are required before launch, B built with 007
   phase 5. C stays for later
2. Can a studio have Wompi and N1co connected at once? Built as one at a time; links
   already sent from the old account keep working
3. ~~Where are studios' keys stored after 009 removes Supabase Vault?~~ In a column encrypted with a
   Cloud KMS key (009, phase 3). Until then the app encrypts them with `PAYMENT_KEYS_SECRET`

## Sources
- https://n1-docs.pages.dev/en/docs/checkoutlink-api/endpoints
- https://n1-docs.pages.dev/en/docs/developer-tool/webhook
- https://n1-docs.pages.dev/en/docs/integration-api/epay/subscription/description
- https://n1-docs.pages.dev/en/docs/integration-api/epay/paymentmethods
- https://n1co.com/legal/terminos-y-condiciones/business
- The API docs look official (they point to docs.n1co.com), but n1co.com doesn't link to them:
  confirm with N1co
