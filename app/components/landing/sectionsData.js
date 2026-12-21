import {
  Users,
  CreditCard,
  CalendarRange,
  LineChart,
  ShieldCheck,
  Clock3,
  PartyPopper,
  MapPin,
  UserRound,
  NotebookPen,
} from "lucide-react";
import { YEARLY_DISCOUNT, planPrice } from "@/lib/billing/catalog.mjs";

// The landing page's four areas. Text lives in messages under
// landing.<key>: label, heading, description, and features.<key>.title /
// .description.
export const frontDesk = {
  id: "front-desk",
  key: "frontDesk",
  bg: "bg-brand-pink",
  text: "text-white",
  features: [
    { icon: Users, key: "students" },
    { icon: CreditCard, key: "payments" },
  ],
};

export const floor = {
  id: "floor",
  key: "floor",
  bg: "bg-brand-cream",
  text: "text-brand-dark",
  features: [
    { icon: CalendarRange, key: "classes" },
    { icon: Clock3, key: "periods" },
  ],
};

export const office = {
  id: "office",
  key: "office",
  bg: "bg-white",
  text: "text-brand-dark",
  features: [
    { icon: LineChart, key: "reporting" },
    { icon: ShieldCheck, key: "roles" },
  ],
};

export const greenRoom = {
  id: "green-room",
  key: "greenRoom",
  bg: "bg-brand-pink",
  text: "text-white",
  features: [
    { icon: PartyPopper, key: "events" },
    { icon: NotebookPen, key: "privateLessons" },
    { icon: MapPin, key: "locations" },
    { icon: UserRound, key: "instructorsNotes" },
  ],
};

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
