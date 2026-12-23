import { useState, useEffect } from "react";
import { getPeriodRevenueSummary } from "@/api/period/period";
import { cn } from "@/app/components/ui/utils/cn";
import { useTranslations } from "next-intl";
import { useFormat } from "@/app/components/utils/useFormat";

const SummaryRow = ({ label, amount, selected, onClick, formatMoney }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={!!selected}
    className={cn(
      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left hover:bg-brand-dark/5 touch:py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion",
      selected && "bg-brand-vermilion/10"
    )}
  >
    <span className="text-sm text-brand-dark">{label}</span>
    <span className="text-sm text-brand-dark">{formatMoney(amount)}</span>
  </button>
);

const PeriodRevenueSummary = ({ periodId, selectedCategory, onSelectCategory }) => {
  const t = useTranslations("charts");
  const { formatMoney } = useFormat();
  const [summary, setSummary] = useState({
    classesRevenue: 0,
    privateLessonsRevenue: 0,
    eventsRevenue: 0,
    punchPassesRevenue: 0,
    membershipsRevenue: 0,
    totalRevenue: 0,
  });

  useEffect(() => {
    const fetchSummary = async () => {
      const result = await getPeriodRevenueSummary(periodId);
      setSummary(result);
    };
    fetchSummary();
  }, [periodId]);

  return (
    <div>
      <h3 className="text-sm font-semibold text-brand-dark">
        {t("revenue.total")}
      </h3>
      <p className="mt-1 text-4xl font-bold text-brand-dark">
        {formatMoney(summary.totalRevenue)}
      </p>
      <hr className="my-3 border-brand-dark/10" />
      <div className="space-y-1">
        <SummaryRow
          label={t("revenue.classes")} formatMoney={formatMoney}
          amount={summary.classesRevenue}
          selected={selectedCategory === "classes"}
          onClick={() => onSelectCategory?.("classes")}
        />
        <SummaryRow
          label={t("revenue.privateLessons")} formatMoney={formatMoney}
          amount={summary.privateLessonsRevenue}
          selected={selectedCategory === "private_lessons"}
          onClick={() => onSelectCategory?.("private_lessons")}
        />
        <SummaryRow
          label={t("revenue.events")} formatMoney={formatMoney}
          amount={summary.eventsRevenue}
          selected={selectedCategory === "events"}
          onClick={() => onSelectCategory?.("events")}
        />
        <SummaryRow
          label={t("revenue.punchPasses")} formatMoney={formatMoney}
          amount={summary.punchPassesRevenue}
          selected={selectedCategory === "punch_passes"}
          onClick={() => onSelectCategory?.("punch_passes")}
        />
        {/* Only sv studios sell memberships. */}
        {summary.membershipsRevenue > 0 && (
          <div className="flex items-center justify-between px-2 py-1.5 text-sm text-brand-dark">
            <span>{t("revenue.memberships")}</span>
            <span>{formatMoney(summary.membershipsRevenue)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default PeriodRevenueSummary;
