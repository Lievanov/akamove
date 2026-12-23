"use client";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Pencil, Users, X } from "lucide-react";
import {
  getStudentsBylastPayment,
  getStudentCountFiltered,
} from "@/api/student/students";
import StudentTabs from "@/app/components/StudentTabs";
import { paymentHref } from "@/lib/returnTo";
import Loading from "@/app/components/Loading";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { usePageTour } from "@/app/context/OnboardingContext";
import { TOURS } from "@/app/components/onboarding/tours";
import { buttonVariants } from "@/app/components/ui/Button";
import { iconButtonClass } from "@/app/components/ui/IconButton";
import { ClassChips } from "@/app/components/ui/ClassChips";
import { EmptyState } from "@/app/components/ui/EmptyState";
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
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { ServerTableCard, rowLinkClass } from "@/app/components/ui/ServerTableCard";

const fetchStudents = async ({ from, to, search, notEnrolled }) => {
  const [rows, count] = await Promise.all([
    getStudentsBylastPayment(from, to, search, { notEnrolled }),
    getStudentCountFiltered(search, { notEnrolled }),
  ]);
  return { rows, count };
};

// The view repeats a class once per payment; show each class once.
const getUniqueClassesForRow = (row) => {
  const classNames = row?.class_info;
  const classTypes = row?.class_type;

  if (
    !Array.isArray(classNames) ||
    !Array.isArray(classTypes) ||
    classNames.length !== classTypes.length
  ) {
    return { class_info: classNames, class_type: classTypes };
  }

  const seen = new Set();
  const uniqueNames = [];
  const uniqueTypes = [];

  for (let i = 0; i < classNames.length; i += 1) {
    const name = classNames[i];
    if (!name) continue;
    const key = String(name).trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueNames.push(name);
    uniqueTypes.push(classTypes[i]);
  }

  return { class_info: uniqueNames, class_type: uniqueTypes };
};

function Students() {
  const t = useTranslations("students");
  const { formatPhone } = useFormat();
  const [alert, setAlert] = useFlashAlert();
  // ?enrolled=no: only students without classes in the latest period, i.e.
  // the "Non-active" count on Today.
  const notEnrolled = useSearchParams().get("enrolled") === "no";
  const router = useRouter();
  const pathname = usePathname();
  const table = useServerTable({
    fetchPage: (page) => fetchStudents({ ...page, notEnrolled }),
    deps: [notEnrolled],
  });
  usePageTour(TOURS.students, { ready: !table.isLoading });

  const addStudentButton = (
    <Link
      href="/dashboard/students/new"
      data-tour="students-add"
      className={buttonVariants()}
    >
      {t("add")}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("title")} actions={addStudentButton} />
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

        {table.isLoading ? (
          <Loading variant="table" />
        ) : table.isEmpty && !notEnrolled ? (
          <EmptyState
            icon={Users}
            title={t("empty.title")}
            description={t("empty.description")}
            action={addStudentButton}
          />
        ) : (
          <ServerTableCard
            table={table}
            noun={[t("noun.one"), t("noun.many")]}
            searchPlaceholder={t("search")}
            noMatchesHint={t("noMatchesHint")}
            searchTour="students-search"
            toolbar={
              notEnrolled && (
                <button
                  type="button"
                  onClick={() => router.replace(pathname, { scroll: false })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-dark/5 px-3 py-1.5 text-sm text-brand-dark hover:bg-brand-dark/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
                >
                  {t("notEnrolled")}
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">{t("clearFilter")}</span>
                </button>
              )
            }
          >
          <Table data-tour="students-table">
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.name")}</TableHead>
                <TableHead>{t("columns.phone")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("columns.classes")}</TableHead>
                <TableHead>
                  <span className="sr-only">{t("columns.actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((row) => {
                const unique = getUniqueClassesForRow(row);
                const fullName = [row.first_name, row.last_name]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        href={`/dashboard/students/${row.id}`}
                        className={rowLinkClass}
                      >
                        {fullName || t("unnamed")}
                      </Link>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatPhone(row.phone) || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <ClassChips
                        colorIds={unique.class_type}
                        classes={unique.class_info}
                          />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/payments/${row.id}`}
                          className={buttonVariants({
                            variant: "outline",
                            size: "sm",
                          })}
                        >
                          {t("recordPayment")}
                        </Link>
                        <Link
                          href={`/dashboard/students/${row.id}/edit`}
                          aria-label={t("updateNamed", { name: fullName || t("noun.one") })}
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

export { Students };
export default function StudentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Students />
    </Suspense>
  );
}
