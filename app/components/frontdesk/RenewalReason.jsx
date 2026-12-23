"use client";
import { useTranslations } from "next-intl";
import { Chip } from "@/app/components/ui/Chip";
import { useFormat } from "@/app/components/utils/useFormat";

const TONE = {
  not_renewed: "danger",
  membership_grace: "danger",
  membership_ending: "warning",
  pass_ended: "danger",
  pass_expiring: "warning",
  pass_low: "warning",
};

// Why a student is on the "To renew" list (rows from getRenewals).
function RenewalReason({ row }) {
  const t = useTranslations("renewals.reasons");
  const { formatDate } = useFormat();
  return (
    <Chip
      label={t(row.reason, {
        date: row.date ? formatDate(row.date) : "",
        count: row.remaining ?? 0,
      })}
      tone={TONE[row.reason]}
      className="px-2 py-0.5"
    />
  );
}

// What renews this row: a pass, a membership, or (undefined) a period
// payment. For paymentHref's `sell`.
export const renewsWith = (row) =>
  row.reason.startsWith("pass_")
    ? "punch-pass"
    : row.reason.startsWith("membership_")
      ? "membership"
      : undefined;

export default RenewalReason;
