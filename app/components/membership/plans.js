import { intlLocaleFor } from "@/lib/market";
import { pricingTiers } from "@/app/components/landing/sectionsData";
import { planPrice } from "@/lib/billing/catalog.mjs";

// The self-serve plans, lowest first, built from the same pricing data as
// the public site so names, prices and features never drift apart.
// `value` matches tenant.plan; `rank` matches plan_rank() (migration 014).
// `monthlyPrice` / `yearlyPrice` are null for Starter.
// `studentLimit` / `limitBasis` back the "you're over this plan's limit"
// warning when downgrading.
const LIMITS = {
  starter: { studentLimit: 25, limitBasis: "total" },
  studio: { studentLimit: 100, limitBasis: "active" },
  "pro studio": { studentLimit: 500, limitBasis: "active" },
};

export const PLANS = pricingTiers
  .filter((tier) => tier.name !== "Serious Business")
  .map((tier, index) => {
    const value = tier.name.toLowerCase();
    return {
      value,
      rank: index + 1,
      tierId: tier.id,
      name: tier.name,
      monthlyPrice: planPrice(value, "month"),
      yearlyPrice: planPrice(value, "year"),
      // Message keys; usePlans() turns them into text.
      price: tier.price,
      cadence: tier.cadence,
      features: tier.features,
      ...LIMITS[value],
    };
  });

export const getPlan = (value) => PLANS.find((plan) => plan.value === value) ?? PLANS[0];

// Feature keys a lower plan drops, compared with the current one.
// Tiers list "Everything in X" plus their additions, so walk the ranks in
// between and collect each tier's own additions. usePlans() has a
// version that returns the feature names.
export const featureKeysLost = (fromValue, toValue) => {
  const from = getPlan(fromValue);
  const to = getPlan(toValue);
  return PLANS.filter((plan) => plan.rank > to.rank && plan.rank <= from.rank)
    .flatMap((plan) => plan.features)
    .filter((feature) => !feature.startsWith("everythingIn"));
};

// Stripe amounts are in cents.
// The amount without its sign ("$12.50"); callers word credits as such.
export const formatCents = (cents, currency = "usd", locale = "en") =>
  new Intl.NumberFormat(intlLocaleFor(locale), {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(Math.abs(cents) / 100);

// Stripe timestamps are in seconds; billing rows hold ISO strings.
export const toDate = (value) =>
  value == null ? null : typeof value === "number" ? new Date(value * 1000) : new Date(value);
