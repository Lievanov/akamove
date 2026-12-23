---
status: idea
priority: high
depends_on: [007-spanish-and-wompi, 009-leave-supabase, 010-limited-classes-and-booking]
---
# WhatsApp assistant for each studio

## Goal
Students write to **their studio's own WhatsApp number** and an AI assistant answers with that
studio's data: schedule, prices, joining, reserving, paying. The assistant gets everything from our
MCP server. The first choice is Meta's own agent (Meta Business Agent) connected to that server.

## Decisions (2026-12-22)
- **One WhatsApp number per studio**, not a shared RitmoPass number. The assistant only knows that
  studio
- **Joining is automatic by default.** Each studio can turn on "approve new students" in Settings
- **A student can reserve and pay at the studio.** Paying first by Wompi or with a pass are the
  other options

## Meta's agent or our own (docs read 2026-12-22)
| | A. Meta Business Agent + our MCP | B. Our own agent (Claude) on the WhatsApp Cloud API |
|---|---|---|
| Our MCP server | Supported: a "connector" can be a remote MCP server | Same server |
| We build and run | MCP server and each studio's setup | Also webhook, conversations, AI loop, handoff |
| Per studio | Connectors belong to one phone number | We map number → studio |
| Who is writing | Meta can fill in phone / user ID itself. Documented for HTTP tools, **not clear for MCP** | We read it from the signed webhook |
| Buttons | Links, replies, lists | Same |
| Price | $2 per 1M tokens; Meta says 20–25k per message, so 4–5 cents each | Claude tokens, plus Meta's charge after 1,000 replies per number per month |
| Main risk | **El Salvador isn't confirmed.** Meta says only "an eligible country", with no list | More to build and maintain |

**Proposed: try A first, keep B as the fallback.** The MCP server is the same for both, so that work
isn't lost.

## Rules
- The connector's key identifies the studio. The studio is never a tool parameter
- The student comes from Meta's user ID or phone, filled in by the platform. The AI never supplies
  it. If MCP tools can't receive it that way, expose the same functions as HTTP tools
- Meta has no documented "confirm before acting" step. Reserve, cancel and pay take two calls:
  prepare (returns a summary and a short-lived code) and confirm
- Limits, spots and balances are enforced by database functions, not by the prompt
- Only the Wompi webhook marks something as paid
- Tools return only this student's data, or what is already public

## Stories — 0. Find out if A is possible (before building more)
- [ ] Meta Business account verified, a developer app and a test number
- [ ] Ask Meta's eligibility endpoint about a Salvadoran number, and send a real message: the test
      endpoint ignores the countries where the agent doesn't reply
- [ ] Minimal MCP server with `get_schedule`, connected to that number
- [ ] Check what identifies the sender in an MCP call, and that the model can't change it
- [ ] 20 real questions in Spanish: right answers, tone ("tú"), cost per conversation
- [ ] Decide A or B

## Stories — 1. Read-only assistant
- [ ] MCP server: per-studio keys (stored hashed, can be revoked), rate limits, log of calls
- [ ] `get_studio_info`, `get_schedule`, `get_events`, on top of `public_studio_schedule`
- [ ] Hand the conversation to a person at the studio
- [ ] Pilot with one studio, set up by hand

## Stories — 2. Join
- [ ] Table linking a WhatsApp user to a `student`, per studio (Meta's user ID; phone when present)
- [ ] `join_studio`: creates the student, or links the existing record when exactly one matches
- [ ] Setting "New students: automatic / need approval" (default automatic), shared with the website (013)
- [ ] Staff can see who joined by WhatsApp, and approve when the setting asks for it
- [ ] `my_passes`

## Stories — 3. Reserve (→ 010)
- [ ] `check_availability`, `book_class`, `cancel_booking`, `my_classes`
- [ ] Ways to cover a booking: pass or **pay at the studio** (not a period payment, → 010)
- [ ] Front desk shows unpaid bookings and records the payment at check-in
- [ ] Limit on unpaid bookings per student, so nobody fills a class without paying

## Stories — 4. Pay with Wompi (→ 007 phase 5)
- [ ] `create_payment_link` with the studio's own Wompi or N1co account, sent as a link button: call
      `createOrder()` (`lib/payments/orders.js`, built in 007 / 012), never a provider directly
- [ ] The Wompi webhook records the payment and confirms the booking
- [ ] Paid after the spot was lost: rule and refund steps

## Stories — 5. Every studio connects its own number
- [ ] RitmoPass approved as a Meta Tech Provider: business verification and App Review (two videos).
      Start early, the wait depends on Meta
- [ ] "Connect WhatsApp" in Settings, with Meta's Embedded Signup v4
- [ ] The studio adds its payment method in Meta and accepts the agent terms
- [ ] Create the agent and its connector for the studio. Meta doesn't say plainly that a provider can
      do this for clients: confirm in story 0
- [ ] Turn the assistant on / off; disconnect

## Later
- [ ] Reminders, expiring passes, new schedule (paid templates, with permission from the student)

## Open questions
1. Can a studio keep using its number in the WhatsApp Business app? Meta allows sharing a number with
   the Cloud API, but doesn't say if its agent works there. If not, the studio needs a second number
2. Is one matching phone enough to link an existing student? Proposed: yes if exactly one record
   matches; otherwise staff decide
3. How many unpaid bookings per student? Proposed: 1, and each studio can change it
4. Which plans include it, and does the studio pay Meta directly?
5. ~~Where do studios' payment keys go without Vault?~~ Encrypted by the app today
   (`lib/payments/crypto.js`), with a Cloud KMS key after 009

## Sources
- https://developers.facebook.com/documentation/meta-business-agent/overview
- https://developers.facebook.com/documentation/meta-business-agent/reference/configure/connectors
- https://developers.facebook.com/documentation/meta-business-agent/reference/configure/connector-tools
- https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md
- https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers.md
