"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import moment from "moment";
import { Ticket } from "lucide-react";
import { getPassSales, passStatus } from "@/api/punch_pass/punch_pass";
import { getTimezone } from "@/api/settings/settings";
import Loading from "@/app/components/Loading";
import { buttonVariants } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { RowMenu } from "@/app/components/ui/RowMenu";
import { ServerTableCard, rowLinkClass } from "@/app/components/ui/ServerTableCard";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useServerTable } from "@/app/components/utils/useServerTable";
import { getTodayInTimezone } from "@/app/components/utils/utils";
import { useFormat } from "@/app/components/utils/useFormat";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";

// Labels: punchPass.status.<status>.
const STATUS_TONE = { active: "success", used_up: "neutral", expired: "danger" };

const fetchPassSales = ({ from, to, search }) => getPassSales(from, to, search);

// Punch passes → Sold: every pass sold. A pass sale isn't a `payment` row,
// so it's listed here rather than with class and event payments.
function PunchPassSales() {
  const t = useTranslations("payments.passSales");
  const tPay = useTranslations("payments");
  const tPass = useTranslations("punchPass");
  const { formatDate, formatMoney } = useFormat();
  const { label: methodLabel } = usePaymentMethods();
  const table = useServerTable({ fetchPage: fetchPassSales });
  const [today, setToday] = useState(() => moment().format("YYYY-MM-DD"));

  useEffect(() => {
    getTimezone().then((timezone) => setToday(getTodayInTimezone(timezone)));
  }, []);

  if (table.isLoading) return <Loading variant="table" />;
  if (table.isEmpty) {
    return (
      <EmptyState
        icon={Ticket}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Link href="/dashboard/students" className={buttonVariants()}>
            {tPay("goToStudents")}
          </Link>
        }
      />
    );
  }

  return (
    <ServerTableCard
      table={table}
      noun={[t("noun.one"), t("noun.many")]}
      searchPlaceholder={t("search")}
      noMatchesHint={t("noMatchesHint")}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.student")}</TableHead>
            <TableHead>{t("columns.pass")}</TableHead>
            <TableHead className="hidden sm:table-cell">{t("columns.bought")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("columns.used")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("columns.method")}</TableHead>
            <TableHead className="text-right">{t("columns.price")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("columns.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((pass) => {
            const fullName = [pass.student?.first_name, pass.student?.last_name]
              .filter(Boolean)
              .join(" ");
            const statusKey = passStatus(pass, today);
            return (
              <TableRow key={pass.id}>
                <TableCell>
                  <Link href={`/dashboard/students/${pass.student_id}`} className={rowLinkClass}>
                    {fullName || tPay("unnamed")}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="mr-2">{pass.name}</span>
                  <Chip label={tPass(`status.${statusKey}`)} tone={STATUS_TONE[statusKey]} />
                  {pass.expires_on && (
                    <span className="block text-xs text-brand-dark/60">
                      {t("expires", { date: formatDate(pass.expires_on) })}
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap sm:table-cell">
                  {formatDate(pass.purchased_on)}
                </TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">
                  {pass.entries?.length ?? 0} / {pass.total_entries}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {methodLabel(pass.payment_method) ?? "—"}
                  {pass.online_order_id && (
                    <Chip label={tPay("online")} tone="success" className="ml-2 px-2 py-0.5" />
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-medium">
                  {formatMoney(pass.price)}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <RowMenu
                      label={tPay("moreActions", { name: fullName || tPay("student") })}
                      items={[
                        { label: tPay("viewStudent"), href: `/dashboard/students/${pass.student_id}` },
                        {
                          label: t("sellAnother"),
                          href: `/dashboard/payments/${pass.student_id}?sell=punch-pass`,
                        },
                      ]}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </ServerTableCard>
  );
}

export default PunchPassSales;
