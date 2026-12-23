"use client";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarRange, Pencil } from "lucide-react";
import { useFormat } from "@/app/components/utils/useFormat";
import {
  getPeriodCount,
  getPeriods,
  getUnreviewedAutoPeriods,
  markAutoPeriodReviewed,
} from "@/api/period/period";
import Loading from "@/app/components/Loading";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { buttonVariants } from "@/app/components/ui/Button";
import { iconButtonClass } from "@/app/components/ui/IconButton";
import { Chip } from "@/app/components/ui/Chip";
import { Alert } from "@/app/components/ui/Alert";
import { EmptyState } from "@/app/components/ui/EmptyState";
import {
  ServerTableCard,
  rowLinkClass,
} from "@/app/components/ui/ServerTableCard";
import { usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useServerTable } from "@/app/components/utils/useServerTable";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";

const fetchPeriods = async ({ from, to }) => {
  const [rows, count] = await Promise.all([
    getPeriods(from, to),
    getPeriodCount(),
  ]);
  return { rows, count };
};

// Dates come back as "YYYY-MM-DD" (or full timestamps); compare the date
// part as strings so timezones can't shift a period's status.
const dateOnly = (value) => (value ? String(value).split("T")[0] : "");

const periodStatus = (row, today) => {
  const start = dateOnly(row.start_date);
  const end = dateOnly(row.end_date);
  if (start && today < start) return { key: "upcoming", tone: "warning" };
  if (end && today > end) return { key: "ended", tone: "neutral" };
  return { key: "current", tone: "success" };
};

function Periods() {
  const t = useTranslations("periods");
  const { formatDate } = useFormat();
  const [alert, setAlert] = useFlashAlert();
  const table = useServerTable({ fetchPage: fetchPeriods });
  const [autoPeriods, setAutoPeriods] = useState([]);
  usePageTour(TOURS.periods, { ready: !table.isLoading });
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  useEffect(() => {
    getUnreviewedAutoPeriods().then(setAutoPeriods);
  }, []);

  const dismissAutoPeriod = async (month) => {
    setAutoPeriods((prev) => prev.filter((row) => row.month !== month));
    await markAutoPeriodReviewed(month);
  };

  const addPeriodButton = (
    <Link
      href="/dashboard/periods/new"
      data-tour="periods-add"
      className={buttonVariants()}
    >
      {t("add")}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("title")} actions={addPeriodButton} />
      <div className="mx-auto mb-8 max-w-5xl px-4 pt-6">
        {alert.text && (
          <Toast
            text={alert.text}
            severity={alert.severity}
            onExited={() => setAlert({ text: "", severity: "" })}
          />
        )}
        <p className="mb-4 max-w-3xl text-sm text-brand-dark/70">{t("hint")}</p>
        {autoPeriods.map((row) => (
          <Alert
            key={row.month}
            severity="info"
            className="mb-4"
            onClose={() => dismissAutoPeriod(row.month)}
          >
            {t.rich("autoCreated", {
              name: row.period.name,
              date: formatDate(row.created_at),
              strong: (chunks) => <strong>{chunks}</strong>,
            })}{" "}
            <Link
              href={`/dashboard/periods/${row.period.id}`}
              onClick={() => dismissAutoPeriod(row.month)}
              className="font-semibold underline"
            >
              {t("reviewIt")}
            </Link>
          </Alert>
        ))}
        {table.isLoading ? (
          <Loading variant="table" />
        ) : table.isEmpty ? (
          <EmptyState
            icon={CalendarRange}
            title={t("empty.title")}
            description={t("empty.description")}
            action={addPeriodButton}
          />
        ) : (
          <ServerTableCard table={table} noun={[t("noun.one"), t("noun.many")]}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.name")}</TableHead>
                  <TableHead>{t("columns.dates")}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t("columns.status")}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t("columns.actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((row, i) => {
                  const status = periodStatus(row, today);
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <Link
                          href={`/dashboard/periods/${row.id}/report`}
                          className={rowLinkClass}
                        >
                          {row.name}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(row.start_date)} – {formatDate(row.end_date)}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Chip label={t(`status.${status.key}`)} tone={status.tone} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/dashboard/periods/${row.id}/report`}
                            data-tour={i === 0 ? "periods-report" : undefined}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            {t("report")}
                          </Link>
                          <Link
                            href={`/dashboard/periods/${row.id}`}
                            aria-label={t("updateNamed", { name: row.name })}
                            className={iconButtonClass}
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ServerTableCard>
        )}
      </div>
    </>
  );
}

export default function PeriodsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Periods />
    </Suspense>
  );
}
