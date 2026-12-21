"use client";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { cn } from "@/app/components/ui/utils/cn";
import { useFormat } from "@/app/components/utils/useFormat";
import { usePlans } from "./usePlans";

// One plan in the Membership tab's grid (Stripe and Wompi).
function PlanCard({ plan, interval, current, badge, action }) {
  const t = useTranslations("membership");
  const tPricing = useTranslations("pricing");
  const { formatMoney } = useFormat();
  const { intervalPrice } = usePlans();
  const paid = plan.monthlyPrice != null;
  return (
    <li
      className={cn(
        "flex flex-col rounded-lg border bg-white p-5",
        current ? "border-brand-vermilion-deep ring-1 ring-brand-vermilion-deep" : "border-brand-dark/10"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-brand-dark">{plan.name}</h3>
        {badge && <Chip label={badge} tone="accent" className="px-2 py-0.5" />}
      </div>
      <p className="mt-2 text-brand-dark">
        <span className="text-2xl font-semibold tabular-nums">
          {paid ? intervalPrice(plan, interval) : plan.priceLabel}
        </span>
        <span className="ml-1 text-sm text-brand-dark/70">
          {paid ? tPricing(`intervalSuffix.${interval}`) : plan.cadence}
        </span>
      </p>
      <p className="mt-1 text-sm text-brand-dark/70">
        {paid && interval === "year"
          ? `${t("billedYearly", { monthly: formatMoney(plan.yearlyPrice / 12) })} · `
          : ""}
        {plan.cap}
      </p>
      <ul className="mt-4 flex-1 space-y-1.5">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-brand-dark">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-vermilion-deep" aria-hidden="true" />
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-5 space-y-2">
        {action?.label && (
          <Button
            variant={action.variant ?? "outline"}
            className="w-full"
            onClick={action.onClick}
            disabled={action.disabled}
          >
            {action.label}
          </Button>
        )}
        {action?.note && <p className="text-sm text-brand-dark/70">{action.note}</p>}
      </div>
    </li>
  );
}

export default PlanCard;
