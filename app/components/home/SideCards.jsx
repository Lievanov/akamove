"use client";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import Link from "next/link";
import { getPayments } from "@/api/payment/payment";
import { getNotes, getPendingNotesCount } from "@/api/notes/notes";
import { getUpcomingEvents } from "@/api/events/events";
import { getStudentCount } from "@/api/student/students";
import { getPrivateLessonsRunningLow } from "@/api/dashboard/today";
import { getRenewals, getTakingsToday } from "@/api/dashboard/frontDesk";
import RenewalReason from "@/app/components/frontdesk/RenewalReason";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";
import { NOTES_CHANGED_EVENT } from "@/app/components/notes/notesEvents";
import ActiveInactiveStudents from "@/app/components/charts/ActiveInactiveStudents";
import { Chip } from "@/app/components/ui/Chip";
import { rowLinkClass } from "@/app/components/ui/ServerTableCard";
import { useFormat } from "@/app/components/utils/useFormat";
import {
  HomeCard,
  CardEmpty,
  CardError,
  CardRowsSkeleton,
  useCardData,
} from "./HomeCard";

const smallLinkClass =
  "rounded text-xs font-medium text-brand-vermilion-deep hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion";

function RecentPayments() {
  const t = useTranslations("home.recentPayments");
  const { formatDate, formatMoney } = useFormat();
  const { label: methodLabel } = usePaymentMethods();
  const { status, data, retry } = useCardData(() => getPayments(0, 4, ""));
  return (
    <HomeCard title={t("title")} href="/dashboard/payments">
      {status === "loading" ? (
        <CardRowsSkeleton rows={4} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : data.length === 0 ? (
        <CardEmpty>
          {t("empty")}
        </CardEmpty>
      ) : (
        <ul className="-my-2.5 divide-y divide-brand-dark/5">
          {data.map((row) => (
            <li key={row.id} className="flex items-center gap-4 py-2.5">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/dashboard/students/${row.student_id}`}
                  className={`${rowLinkClass} text-sm`}
                >
                  {[row.first_name, row.last_name].filter(Boolean).join(" ")}
                </Link>
                <p className="truncate text-xs text-brand-dark/60">
                  {formatDate(row.created_at)}
                  {row.payment_method && ` · ${methodLabel(row.payment_method)}`}
                  {row.period_name && ` · ${row.period_name}`}
                </p>
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums text-brand-dark">
                {formatMoney(row.payment_amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

// What came in today by payment method, to compare with the cash drawer.
function TakingsToday() {
  const t = useTranslations("home.takings");
  const { formatMoney } = useFormat();
  const { label: methodLabel } = usePaymentMethods();
  const { status, data, retry } = useCardData(getTakingsToday);
  const rows =
    status === "ready"
      ? data.byMethod.map((row) => ({
          key: row.method ?? "none",
          label: methodLabel(row.method) ?? t("noMethod"),
          amount: row.amount,
        }))
      : [];
  return (
    <HomeCard title={t("title")} subtitle={t("subtitle")}>
      {status === "loading" ? (
        <CardRowsSkeleton rows={2} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : rows.length === 0 ? (
        <CardEmpty>{t("empty")}</CardEmpty>
      ) : (
        <dl className="space-y-2 text-sm">
          {rows.map((row) => (
            <div key={row.key} className="flex justify-between gap-4">
              <dt className="text-brand-dark/70">{row.label}</dt>
              <dd className="tabular-nums text-brand-dark">{formatMoney(row.amount)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t border-brand-dark/10 pt-2 font-semibold text-brand-dark">
            <dt>{t("total")}</dt>
            <dd className="tabular-nums">{formatMoney(data.total)}</dd>
          </div>
        </dl>
      )}
    </HomeCard>
  );
}

function ToRenew() {
  const t = useTranslations("home.toRenew");
  const { status, data, retry } = useCardData(getRenewals);
  const rows = data?.rows ?? [];
  return (
    <HomeCard
      title={t("title")}
      subtitle={rows.length > 0 ? t("count", { count: rows.length }) : undefined}
      href="/dashboard/students/renewals"
    >
      {status === "loading" ? (
        <CardRowsSkeleton rows={3} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : rows.length === 0 ? (
        <CardEmpty>{t("empty")}</CardEmpty>
      ) : (
        <ul className="-my-2 divide-y divide-brand-dark/5">
          {rows.slice(0, 5).map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <Link href={`/dashboard/students/${row.id}`} className={`${rowLinkClass} text-sm`}>
                {row.name || t("unnamed")}
              </Link>
              <RenewalReason row={row} />
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

function PendingNotes() {
  const t = useTranslations("home.pendingNotes");
  const { formatDatestamp } = useFormat();
  const { status, data, retry } = useCardData(async () => {
    const [notes, count] = await Promise.all([
      getNotes(0, 2),
      getPendingNotesCount(),
    ]);
    return notes === undefined ? undefined : { notes, count };
  });

  // Stay in sync when a note is added from the sidebar.
  useEffect(() => {
    window.addEventListener(NOTES_CHANGED_EVENT, retry);
    return () => window.removeEventListener(NOTES_CHANGED_EVENT, retry);
  }, [retry]);

  const count = data?.count ?? 0;
  return (
    <HomeCard
      title={t("title")}
      subtitle={status === "ready" && count > 0 ? t("waiting", { count }) : undefined}
      href="/dashboard/notes"
      linkLabel={t("open")}
    >
      {status === "loading" ? (
        <CardRowsSkeleton rows={2} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : data.notes.length === 0 ? (
        <CardEmpty>{t("empty")}</CardEmpty>
      ) : (
        <ul className="-my-2 divide-y divide-brand-dark/5">
          {data.notes.map((note) => (
            <li key={note.id} className="py-2">
              <p className="line-clamp-2 text-sm text-brand-dark">{note.note}</p>
              <p className="mt-0.5 text-xs text-brand-dark/60">
                {note.created_by ? `${note.created_by} · ` : ""}
                {formatDatestamp(note.created_at)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

function UpcomingEvents({ isAdmin }) {
  const t = useTranslations("home.upcomingEvents");
  const { formatDate } = useFormat();
  const { status, data, retry } = useCardData(async () => {
    const events = await getUpcomingEvents();
    return events === undefined ? undefined : events.slice(0, 3);
  });
  return (
    <HomeCard title={t("title")} href="/dashboard/events">
      {status === "loading" ? (
        <CardRowsSkeleton rows={2} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : data.length === 0 ? (
        <CardEmpty
          action={
            isAdmin && (
              <Link href="/dashboard/events/new" className={smallLinkClass}>
                {t("add")}
              </Link>
            )
          }
        >
          {t("empty")}
        </CardEmpty>
      ) : (
        <ul className="-my-2 divide-y divide-brand-dark/5">
          {data.map((event) => (
            <li key={event.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/dashboard/events/${event.id}`}
                  className={`${rowLinkClass} text-sm`}
                >
                  {event.event_name}
                </Link>
                <p className="text-xs text-brand-dark/60">
                  {formatDate(event.event_date)}
                </p>
              </div>
              <Link
                href={`/dashboard/events/${event.id}/payment`}
                className={smallLinkClass}
              >
                {t("recordPayment")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

function PrivateLessonsRunningLow() {
  const t = useTranslations("home.lessonsLow");
  const { status, data, retry } = useCardData(getPrivateLessonsRunningLow);
  const shown = (data ?? []).slice(0, 4);
  return (
    <HomeCard
      title={t("title")}
      subtitle={t("subtitle")}
      href="/dashboard/private-lessons"
    >
      {status === "loading" ? (
        <CardRowsSkeleton rows={2} />
      ) : status === "error" ? (
        <CardError onRetry={retry} />
      ) : shown.length === 0 ? (
        <CardEmpty>{t("empty")}</CardEmpty>
      ) : (
        <ul className="-my-2 divide-y divide-brand-dark/5">
          {shown.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/dashboard/students/${row.student_id}`}
                  className={`${rowLinkClass} text-sm`}
                >
                  {[row.first_name, row.last_name].filter(Boolean).join(" ") ||
                    t("unnamed")}
                </Link>
                {row.instructor_name && (
                  <p className="text-xs text-brand-dark/60">
                    {t("with", { instructor: row.instructor_name })}
                  </p>
                )}
              </div>
              <Chip
                label={t("left", { count: row.remaining })}
                tone={row.remaining === 0 ? "danger" : "warning"}
                className="px-2 py-0.5"
              />
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

function StudentsThisPeriod() {
  const t = useTranslations("home.students");
  const { status, data, retry } = useCardData(getStudentCount);
  return (
    <HomeCard
      title={t("title")}
      subtitle={t("subtitle")}
      href="/dashboard/students"
    >
      {status === "error" ? (
        <CardError onRetry={retry} />
      ) : (
        <>
          <p className="mb-3 text-sm text-brand-dark/70">
            {t.rich("onRoster", {
              count: status === "ready" ? data ?? 0 : "—",
              n: (chunks) => (
                <span className="text-2xl font-semibold tabular-nums text-brand-dark">
                  {chunks}
                </span>
              ),
            })}
          </p>
          <ActiveInactiveStudents />
        </>
      )}
    </HomeCard>
  );
}

export {
  TakingsToday,
  ToRenew,
  RecentPayments,
  PendingNotes,
  UpcomingEvents,
  PrivateLessonsRunningLow,
  StudentsThisPeriod,
};
