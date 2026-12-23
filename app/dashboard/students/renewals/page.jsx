"use client";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { getRenewals } from "@/api/dashboard/frontDesk";
import Loading from "@/app/components/Loading";
import StudentTabs from "@/app/components/StudentTabs";
import RenewalReason, { renewsWith } from "@/app/components/frontdesk/RenewalReason";
import { CardError, useCardData } from "@/app/components/home/HomeCard";
import { buttonVariants } from "@/app/components/ui/Button";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { rowLinkClass } from "@/app/components/ui/ServerTableCard";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { Toast } from "@/app/components/ui/Toast";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { useFormat } from "@/app/components/utils/useFormat";
import { paymentHref } from "@/lib/returnTo";

const PATH = "/dashboard/students/renewals";

// Students to talk to: they paid last period and not this one, or their
// punch pass ended or is about to (rules in api/dashboard/frontDesk.js).
export default function RenewalsPage() {
  const t = useTranslations("renewals");
  const tStudents = useTranslations("students");
  const { formatPhone } = useFormat();
  const [alert, setAlert] = useFlashAlert();
  const { status, data, retry } = useCardData(getRenewals);

  return (
    <>
      <PageHeader title={tStudents("title")} />
      <StudentTabs />
      <div className="mx-auto mb-8 max-w-5xl px-4 pt-6">
        {alert.text && (
          <Toast
            text={alert.text}
            severity={alert.severity}
            duration={5000}
            onExited={() => setAlert({ text: "", severity: "" })}
          />
        )}
        {status === "loading" ? (
          <Loading variant="table" />
        ) : status === "error" ? (
          <CardError onRetry={retry} />
        ) : (
          <>
            <p className="mb-4 text-sm text-brand-dark/70">
              {!data.period
                ? t("hintNoPeriod")
                : data.previous
                  ? t("hint", { period: data.period.name, previous: data.previous.name })
                  : t("hintFirstPeriod")}
            </p>
            {data.rows.length === 0 ? (
              <EmptyState icon={CheckCircle2} title={t("empty.title")} description={t("empty.description")} />
            ) : (
              <div className="rounded-lg border border-brand-dark/10 bg-white p-2">
                <p className="p-2 text-sm text-brand-dark/70">{t("count", { count: data.rows.length })}</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tStudents("columns.name")}</TableHead>
                      <TableHead className="hidden sm:table-cell">{tStudents("columns.phone")}</TableHead>
                      <TableHead>{t("why")}</TableHead>
                      <TableHead>
                        <span className="sr-only">{tStudents("columns.actions")}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <Link href={`/dashboard/students/${row.id}`} className={rowLinkClass}>
                            {row.name || tStudents("unnamed")}
                          </Link>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap sm:table-cell">
                          {row.phone ? (
                            <a href={`tel:${row.phone}`} className={rowLinkClass}>
                              {formatPhone(row.phone)}
                            </a>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <RenewalReason row={row} />
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <Link
                              href={paymentHref(row.id, { returnTo: PATH, sell: renewsWith(row) })}
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              {renewsWith(row) === "punch-pass"
                                ? t("sellPass")
                                : renewsWith(row) === "membership"
                                  ? t("renewMembership")
                                  : tStudents("recordPayment")}
                            </Link>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
