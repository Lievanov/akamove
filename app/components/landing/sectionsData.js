import { YEARLY_DISCOUNT, planPrice } from "@/lib/billing/catalog.mjs";

// Prices come from the billing catalog so the site, the dashboard and
// Stripe always agree.
export { YEARLY_DISCOUNT };

// Plan names stay in English in every language (they're the brand's
// plan names); prices, caps and features are message keys, read through
// usePricingTiers() / usePlans() (app/components/membership/usePlans.js).
// A feature key starting with "everythingIn" is the "Everything in X"
// line, not a feature of its own.
export const pricingTiers = [
  {
    id: "starter",
    name: "Starter",
    price: "free",
    cadence: "forever",
    tone: "outline",
    features: ["students", "payments", "classes"],
  },
  {
    id: "studio",
    name: "Studio",
    monthlyPrice: planPrice("studio"),
    tone: "solid",
    features: ["everythingInStarter", "periods", "autoPeriods", "reporting", "roles"],
  },
  {
    id: "proStudio",
    name: "Pro Studio",
    monthlyPrice: planPrice("pro studio"),
    tone: "outline",
    features: ["everythingInStudio", "notes", "privateLessons", "locations", "instructors", "events"],
  },
  {
    id: "seriousBusiness",
    name: "Serious Business",
    price: "letsTalk",
    cadence: "",
    tone: "outline",
    features: ["everythingInProStudio", "builtAround"],
  },
];
