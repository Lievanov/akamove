import { planChangeKind, planPrice } from "@/lib/billing/catalog.mjs";

// Rules for sv studios paying RitmoPass through Wompi (backlog 007,
// phase 4). The database (migration 20261219000000) does the writes;
// this works out amounts and what a change means.

export const GRACE_DAYS = 10;
// Wompi refuses links over this ("El monto máximo por cada enlace o botón
// de pago es de $1000.00"), so Pro Studio yearly ($1,530) can't be paid
// in one link. Checked before asking Wompi.
export const WOMPI_MAX_LINK_AMOUNT = 1000;
export const overWompiLimit = (amount) => amount > WOMPI_MAX_LINK_AMOUNT;
export const REMINDER_DAYS = 5;
// A link is kept for this long; after that a new one is made.
export const LINK_TTL_MS = 2 * 24 * 60 * 60 * 1000;

const cents = (amount) => Math.round(amount * 100) / 100;

// What the next payment is for: the plan the studio will be on after it
// (a scheduled downgrade applies here), the interval they pick (or the
// one they're on), plus any "test period" difference owed.
export function renewalQuote(billing, { plan, interval } = {}) {
  const nextPlan = billing ? billing.scheduled_plan ?? billing.plan : plan;
  const nextInterval = interval ?? billing?.scheduled_interval ?? billing?.billing_interval ?? "month";
  const planAmount = planPrice(nextPlan, nextInterval, "sv");
  const testPeriodAmount = cents(Number(billing?.test_period_amount ?? 0));
  return {
    plan: nextPlan,
    interval: nextInterval,
    planAmount,
    testPeriodAmount,
    amount: cents(planAmount + testPeriodAmount),
  };
}

// Prorated difference for moving up a plan now: the price gap for the
// interval being paid, times the part of the paid period still ahead.
export function upgradeDifference(billing, toPlan, now = new Date()) {
  const start = new Date(billing.period_started_at).getTime();
  const end = new Date(billing.paid_through).getTime();
  const remaining = Math.max(0, end - now.getTime());
  const total = Math.max(1, end - start);
  const gap = planPrice(toPlan, billing.billing_interval, "sv") - planPrice(billing.plan, billing.billing_interval, "sv");
  return cents(Math.max(0, gap) * Math.min(1, remaining / total));
}

// How a switch applies for a Wompi studio:
//   "upgrade"   higher plan: now, difference added to the next renewal
//                (an interval change with it waits for the renewal)
//   "scheduled" lower plan and/or other interval: at the next renewal
//   "undo"      back to exactly what they're on: clears a scheduled change
export function wompiChangeKind(billing, plan, interval) {
  const kind = planChangeKind({ plan: billing.plan, interval: billing.billing_interval }, { plan, interval });
  if (kind === "none") return "undo";
  if (plan !== billing.plan && kind === "upgrade") return "upgrade";
  return "scheduled";
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Same as wompi_billing_state() in SQL: 'none' | 'active' | 'grace' |
// 'read_only' | 'lapsed'.
export function wompiState(billing, now = new Date()) {
  if (!billing) return "none";
  const through = new Date(billing.paid_through);
  if (now < through) return "active";
  if (billing.cancel_at_period_end) return "lapsed";
  const readOnlyFrom = new Date(through.getTime() + GRACE_DAYS * DAY_MS);
  if (now < readOnlyFrom) return "grace";
  const starterFrom = new Date(readOnlyFrom);
  starterFrom.setUTCMonth(starterFrom.getUTCMonth() + 1);
  return now < starterFrom ? "read_only" : "lapsed";
}
