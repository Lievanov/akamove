"use client";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Pencil, Users, Wallet } from "lucide-react";
import { getPaymentCountFiltered, getPayments } from "@/api/payment/payment";
import { getStudentCount } from "@/api/student/students";
import Loading from "@/app/components/Loading";
import { useFormat } from "@/app/components/utils/useFormat";
import { usePaymentMethods } from "@/app/components/utils/usePaymentMethods";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";
import { Toast } from "@/app/components/ui/Toast";
import { buttonVariants } from "@/app/components/ui/Button";
import { iconButtonClass } from "@/app/components/ui/IconButton";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { RowMenu } from "@/app/components/ui/RowMenu";
import {
  ServerTableCard,
  rowLinkClass,
} from "@/app/components/ui/ServerTableCard";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/app/components/ui/Tabs";
import RecordPaymentButton from "@/app/components/frontdesk/RecordPaymentButton";
import OnlinePaymentsTab from "@/app/components/payments/OnlinePaymentsTab";
import { useActiveTenant } from "@/app/context/TenantContext";
import { Chip } from "@/app/components/ui/Chip";
import ClassesByStudentList from "@/app/components/lists/ClassesAndStudentTable";

const TABS = ["payments", "online", "enrollments"];

// Class and event payments (the default tab).
function PaymentsTab() {
  const t = useTranslations("payments");
  const { formatDate, formatMoney } = useFormat();
  const { label: methodLabel, matching } = usePaymentMethods();
  const table = useServerTable({
    fetchPage: async ({ from, to, search }) => {
      const methods = matching(search);
      const [rows, count] = await Promise.all([
        getPayments(from, to, search, methods),
        getPaymentCountFiltered(search, methods),
      ]);
      return { rows, count };
    },
  });
  usePageTour(TOURS.payments, { ready: !table.isLoading });

  if (table.isLoading) return <Loading variant="table" />;
  if (table.isEmpty) {
    return (
      <EmptyState
        icon={Wallet}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Link href="/dashboard/students" className={buttonVariants()}>
            {t("goToStudents")}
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
        searchTour="payments-search"
      >
        <Table data-tour="payments-table">
          <TableHeader>
            <TableRow>
              <TableHead>{t("columns.student")}</TableHead>
              <TableHead className="hidden sm:table-cell">{t("columns.date")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("columns.method")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("columns.period")}</TableHead>
              <TableHead className="text-right">{t("columns.amount")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("columns.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row) => {
              const fullName = [row.first_name, row.last_name]
                .filter(Boolean)
                .join(" ");
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link
                      href={`/dashboard/students/${row.student_id}`}
                      className={rowLinkClass}
                    >
                      {fullName || t("unnamed")}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap sm:table-cell">
                    {formatDate(row.created_at)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {methodLabel(row.payment_method) ?? "—"}
                    {row.online_order_id && (
                      <Chip label={t("online")} tone="success" className="ml-2 px-2 py-0.5" />
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{row.period_name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">
                    {formatMoney(row.payment_amount)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/dashboard/payments/edit/${row.id}`}
                        aria-label={t("updateFrom", { name: fullName || t("student") })}
                        className={iconButtonClass}
                      >
                        <Pencil className="h-4 w-4" />
                      </Link>
                      <RowMenu
                        label={t("moreActions", { name: fullName || t("student") })}
                        items={[
                          {
                            label: t("recordNew"),
                            href: `/dashboard/payments/${row.student_id}`,
                          },
                          {
                            label: t("sellPass"),
                            href: `/dashboard/payments/${row.student_id}?sell=punch-pass`,
                          },
                          {
                            label: t("viewStudent"),
                            href: `/dashboard/students/${row.student_id}`,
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

function Payments() {
  const t = useTranslations("payments");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [alert, setAlert] = useFlashAlert();
  const [studentCount, setStudentCount] = useState(null);
  // Online payments are for El Salvador only.
  const isSv = useActiveTenant().activeTenant?.market === "sv";
  const requested = TABS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "payments";
  const tab = requested === "online" && !isSv ? "payments" : requested;

  useEffect(() => {
    getStudentCount().then((count) => setStudentCount(count ?? -1));
  }, []);

  // Each tab has its own search and page, so switching starts fresh.
  const onTabChange = (value) => {
    router.replace(value === "payments" ? pathname : `${pathname}?tab=${value}`, {
      scroll: false,
    });
  };

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={studentCount > 0 && <RecordPaymentButton returnTo="/dashboard/payments" />}
      />
      <div className="mx-auto mb-8 max-w-5xl px-4 pt-6">
        {alert.text && (
          <Toast
            text={alert.text}
            severity={alert.severity}
            onExited={() => setAlert({ text: "", severity: "" })}
          />
        )}
        {studentCount === null ? (
          <Loading variant="table" />
        ) : studentCount === 0 ? (
          <EmptyState
            icon={Users}
            title={t("noStudents.title")}
            description={t("noStudents.description")}
            action={
              <Link
                href="/dashboard/students/new"
                className={buttonVariants()}
              >
                {t("noStudents.action")}
              </Link>
            }
          />
        ) : (
          <Tabs value={tab} onValueChange={onTabChange}>
            <TabsList className="mb-4">
              <TabsTrigger value="payments">{t("tabs.payments")}</TabsTrigger>
              {isSv && <TabsTrigger value="online">{t("tabs.online")}</TabsTrigger>}
              <TabsTrigger value="enrollments">{t("tabs.enrollments")}</TabsTrigger>
            </TabsList>
            <TabsContent value="payments" className="p-0">
              <PaymentsTab />
            </TabsContent>
            {isSv && (
              <TabsContent value="online" className="p-0">
                <OnlinePaymentsTab onAlert={setAlert} />
              </TabsContent>
            )}
            <TabsContent value="enrollments" className="p-0">
              <p className="mb-3 text-sm text-brand-dark/70">
                {t("enrollmentsHint")}
              </p>
              <ClassesByStudentList />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Payments />
    </Suspense>
  );
}
