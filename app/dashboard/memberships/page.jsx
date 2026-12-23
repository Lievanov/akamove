"use client";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { getMemberships } from "@/api/membership/membership";
import Loading from "@/app/components/Loading";
import MembershipStatusChip from "@/app/components/membership/MembershipStatusChip";
import MembershipTabs from "@/app/components/membership/MembershipTabs";
import { buttonVariants } from "@/app/components/ui/Button";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { ServerTableCard, rowLinkClass } from "@/app/components/ui/ServerTableCard";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";
import { useServerTable } from "@/app/components/utils/useServerTable";
import { useStudioToday } from "@/app/components/utils/useStudioToday";
import { paymentHref } from "@/lib/returnTo";

const PATH = "/dashboard/memberships";
const fetchMemberships = ({ from, to }) => getMemberships(from, to);

function MemberList() {
  const t = useTranslations("memberships");
  const tStudents = useTranslations("students");
  const { formatDate } = useFormat();
  const today = useStudioToday();
  const table = useServerTable({ fetchPage: fetchMemberships });

  if (table.isLoading) return <Loading variant="table" />;
  if (table.isEmpty) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Link href="/dashboard/students" className={buttonVariants()}>
            {t("empty.action")}
          </Link>
        }
      />
    );
  }

  return (
    <ServerTableCard table={table} noun={[t("noun.one"), t("noun.many")]}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.student")}</TableHead>
            <TableHead>{t("columns.membership")}</TableHead>
            <TableHead className="hidden sm:table-cell">{t("columns.paidThrough")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("columns.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <Link href={`/dashboard/students/${row.student_id}`} className={rowLinkClass}>
                  {[row.student?.first_name, row.student?.last_name].filter(Boolean).join(" ") ||
                    tStudents("unnamed")}
                </Link>
              </TableCell>
              <TableCell>
                <span className="mr-2">
                  {row.name} · {t(`interval.${row.billing_interval}`)}
                </span>
                <MembershipStatusChip membership={row} today={today} />
                {row.cancelled_at && (
                  <span className="block text-xs text-brand-dark/60">{t("notRenewing")}</span>
                )}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap sm:table-cell">
                {formatDate(row.paid_through)}
              </TableCell>
              <TableCell className="text-right">
                <Link
                  href={paymentHref(row.student_id, { returnTo: PATH, sell: "membership" })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("renew")}
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ServerTableCard>
  );
}

// Students on a membership (sv studios).
export default function MembershipsPage() {
  const t = useTranslations("memberships");
  return (
    <>
      <PageHeader title={t("title")} />
      <MembershipTabs />
      <div className="mx-auto mb-8 max-w-5xl px-4 pt-6">
        <Suspense fallback={<Loading variant="table" />}>
          <MemberList />
        </Suspense>
      </div>
    </>
  );
}
