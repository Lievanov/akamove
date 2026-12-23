"use client";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Alert } from "@/app/components/ui/Alert";
import { Button, buttonVariants } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { useFormat } from "@/app/components/utils/useFormat";
import { paymentHref } from "@/lib/returnTo";
import CheckInActions from "./CheckInActions";
import { studentName } from "./StudentSearch";

// Check-in by name: who this is, whether they're paid up, and what to do
// next. `status` comes from getPaidStatus (null while loading); `slot` is the
// class picked on the page. Attendance is recorded for punch passes and for
// classes with a limit, not for period students.
function PersonCard({ student, status, slot, error, saving, onCheckIn, onClose, onRetry }) {
  const t = useTranslations("checkin");
  const { formatDate, formatTimeOfDay } = useFormat();
  const name = studentName(student);
  const returnTo = `/dashboard/check-in?student=${student.id}`;
  const pass = status?.pass;
  const membership = status?.membership;
  const paidUp = status?.hasPaid || !!pass || !!membership;
  const dropIn = status?.dropIns[0];
  const bookings = status?.bookings ?? [];
  // A spot already covered, e.g. with the last class of their pass.
  const hasSpot = bookings.some((b) => b.covered_by !== "pay_at_studio");

  return (
    <section aria-label={name} className="space-y-4 rounded-xl border border-brand-dark/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/dashboard/students/${student.id}`}
          className="rounded text-lg font-semibold text-brand-dark hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
        >
          {name}
        </Link>
        {status && (
          <Chip
            label={
              membership
                ? t("person.activeMembership")
                : status.hasPaid
                ? t("person.paidUp")
                : pass
                  ? t("person.activePass")
                  : hasSpot
                    ? t("person.bookedToday")
                    : dropIn ? t("person.singleClass") : t("person.notPaid")
            }
            tone={paidUp || hasSpot ? "success" : dropIn ? "neutral" : "warning"}
          />
        )}
      </div>

      {error && (
        <Alert severity="error">
          {error}{" "}
          {!status && (
            <button type="button" className="font-semibold underline" onClick={onRetry}>
              {t("person.retry")}
            </button>
          )}
        </Alert>
      )}
      {!status && !error && <p className="text-sm text-brand-dark/70">{t("person.loading")}</p>}

      {status && (
        <>
          <dl className="space-y-2 text-sm">
            {membership && (
              <div>
                <dt className="text-brand-dark/60">{t("person.membership")}</dt>
                <dd className="text-brand-dark">
                  {membership.name} ·{" "}
                  {t(membership.status === "grace" ? "person.membershipEnded" : "person.membershipThrough", {
                    date: formatDate(membership.paid_through),
                  })}
                </dd>
              </div>
            )}
            {/* Someone on a pass or a membership isn't expected to pay the period too. */}
            {(status.hasPaid || (!pass && !membership && !hasSpot)) && (
              <div>
                <dt className="text-brand-dark/60">{t("person.period")}</dt>
                <dd className="text-brand-dark">
                  {!status.period
                    ? t("person.noPeriod")
                    : !status.hasPaid
                      ? t("person.noPayment", { period: status.period.name })
                      : [status.period.name, status.classes.join(", ")].filter(Boolean).join(" · ")}
                </dd>
              </div>
            )}
            {dropIn && (
              <div>
                <dt className="text-brand-dark/60">{t("person.lastSingleClass")}</dt>
                <dd className="text-brand-dark">
                  {[dropIn.classes.join(", "), t("person.paidOn", { date: formatDate(dropIn.paidAt) })]
                    .filter(Boolean)
                    .join(" · ")}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-brand-dark/60">{t("person.pass")}</dt>
              <dd className="text-brand-dark">
                {pass
                  ? [
                      pass.name,
                      t("left", { remaining: pass.remaining, total: pass.total_entries }),
                      pass.expires_on && t("expires", { date: formatDate(pass.expires_on) }),
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : t("person.noPass")}
              </dd>
            </div>
          </dl>

          {pass && status.lastEntryToday && (
            <Alert severity="warning">
              {t("person.alreadyToday", { time: formatTimeOfDay(status.lastEntryToday) })}
            </Alert>
          )}
          {(status.hasPaid || membership) && !pass && bookings.length === 0 && slot?.capacity == null && (
            <p className="text-sm text-brand-dark/70">{t("person.nothingToRecord")}</p>
          )}

          <CheckInActions
            bookings={bookings}
            slot={slot}
            hasPass={!!pass}
            hasMembership={!!membership}
            saving={saving}
            entryLabel={t("person.useEntry")}
            canPayAtStudio
            onCheckIn={onCheckIn}
          />

          <div className="flex flex-wrap gap-2">
            <Link
              href={paymentHref(student.id, { returnTo })}
              className={buttonVariants({ variant: paidUp || hasSpot || slot?.capacity != null ? "outline" : "primary" })}
            >
              {t("person.recordPayment")}
            </Link>
            {membership && membership.status !== "active" && (
              <Link
                href={paymentHref(student.id, { returnTo, sell: "membership" })}
                className={buttonVariants({ variant: "outline" })}
              >
                {t("person.renewMembership")}
              </Link>
            )}
            {!pass && !membership && (
              <Link
                href={paymentHref(student.id, { returnTo, sell: "punch-pass" })}
                className={buttonVariants({ variant: "outline" })}
              >
                {t("person.sellPass")}
              </Link>
            )}
          </div>
        </>
      )}
      <Button variant="ghost" onClick={onClose} disabled={saving}>
        {t("person.next")}
      </Button>
    </section>
  );
}

export default PersonCard;
