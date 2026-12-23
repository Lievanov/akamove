"use client";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarClock, Users } from "lucide-react";

import { getAllClasses, getClassRoster } from "@/api/class/class";
import { getClassCatalog } from "@/api/class/class_schedule";
import { getPaymentAmountsForStudentsInPeriod } from "@/api/payment/payment";
import ClassDates from "@/app/components/booking/ClassDates";
import Loading from "@/app/components/Loading";
import { PeriodPicker, useSelectedPeriod } from "@/app/components/PeriodPicker";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Alert } from "@/app/components/ui/Alert";
import { Toast } from "@/app/components/ui/Toast";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { RowMenu } from "@/app/components/ui/RowMenu";
import { rowLinkClass } from "@/app/components/ui/ServerTableCard";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";

// One class in one period: when and where it meets, and who paid for it.
function ClassRoster() {
  const t = useTranslations("classes");
  const tDays = useTranslations("weekdays");
  const { formatMoney, formatPhone, formatTime } = useFormat();
  const { id } = useParams();
  // Back from recording a payment for someone booked here.
  const [alert, setAlert] = useFlashAlert();
  const { periods, period } = useSelectedPeriod();
  const [cls, setCls] = useState(undefined);
  const [roster, setRoster] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (period === undefined) return;
    const load = async () => {
      setRoster(null);
      const [catalog, students] = await Promise.all([
        getClassCatalog(period?.id),
        period ? getClassRoster(id, period.id) : [],
      ]);
      const found = catalog?.flatMap((type) => type.classes).find((c) => c.id === id);
      // A class whose type was removed isn't in the catalog; still show it.
      setCls(found ?? (await getAllClasses())?.find((c) => c.id === id) ?? null);
      setLoadError(!catalog || !students);
      setRoster(students ?? []);
      if (students?.length && period) {
        setAmounts(await getPaymentAmountsForStudentsInPeriod(students.map((s) => s.id), period.id));
      }
    };
    load();
  }, [id, period]);

  if (cls === undefined || roster === null) return <Loading />;

  const title = cls?.label ?? t("classFallback");
  const slots = cls?.slots ?? [];

  return (
    <>
      <PageHeader title={title} breadcrumbs={[{ label: t("title"), href: "/dashboard/classes" }]} />
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <div className="mx-auto mb-8 max-w-5xl space-y-4 px-4 pt-6">
        {!cls && <Alert severity="error">{t("roster.gone")}</Alert>}
        {loadError && (
          <Alert severity="error">
            {t("roster.loadError")}
          </Alert>
        )}
        <div className="flex justify-end">
          <PeriodPicker periods={periods} period={period} />
        </div>

        <section
          aria-labelledby="schedule-heading"
          className="rounded-lg border border-brand-dark/10 bg-white p-6"
        >
          <h2 id="schedule-heading" className="text-xl font-semibold text-brand-dark">
            {t("roster.schedule")}
          </h2>
          {slots.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={CalendarClock}
              title={t("roster.notScheduledTitle")}
              description={
                period
                  ? t("roster.notScheduled", { class: title, period: period.name })
                  : t("roster.noPeriod")
              }
            />
          ) : (
            <ul className="mt-3 divide-y divide-brand-dark/5">
              {slots.map((slot) => (
                <li key={slot.id} className="flex flex-wrap items-baseline gap-x-4 py-2 text-sm">
                  <span className="w-28 font-medium text-brand-dark">
                    {tDays(`one.${slot.day_of_week}`)}
                  </span>
                  <span className="w-20 tabular-nums">{formatTime(slot.class_time)}</span>
                  <span className="text-brand-dark/70">{slot.location_name}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* A class with a limit is booked by date; its period list only has
            people who paid for it some other way. */}
        {cls?.capacity != null && <ClassDates cls={cls} />}

        {(cls?.capacity == null || roster.length > 0) && (
        <section
          aria-labelledby="students-heading"
          className="rounded-lg border border-brand-dark/10 bg-white p-6"
        >
          <h2 id="students-heading" className="text-xl font-semibold text-brand-dark">
            {roster.length > 0
              ? t("roster.studentsCount", { count: roster.length })
              : t("roster.students")}
          </h2>
          {roster.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={Users}
              title={t("roster.noStudentsTitle")}
              description={
                period
                  ? t("roster.noStudents", { class: title, period: period.name })
                  : t("roster.noStudentsNoPeriod")
              }
            />
          ) : (
            <div className="mt-3 rounded-lg border border-brand-dark/10 p-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("roster.columns.student")}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t("roster.columns.phone")}</TableHead>
                    <TableHead className="text-right">{t("roster.columns.paid")}</TableHead>
                    <TableHead>
                      <span className="sr-only">{t("roster.columns.actions")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.map((student) => {
                    const fullName = [student.first_name, student.last_name]
                      .filter(Boolean)
                      .join(" ");
                    return (
                      <TableRow key={student.id}>
                        <TableCell>
                          <Link href={`/dashboard/students/${student.id}`} className={rowLinkClass}>
                            {fullName || t("roster.unnamed")}
                          </Link>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap sm:table-cell">
                          {student.phone ? formatPhone(student.phone) : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {formatMoney(amounts[`${student.id}_${id}`])}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <RowMenu
                              label={t("roster.moreActions", { name: fullName || t("roster.student") })}
                              items={[
                                { label: t("roster.viewStudent"), href: `/dashboard/students/${student.id}` },
                                { label: t("roster.recordPayment"), href: `/dashboard/payments/${student.id}` },
                              ]}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
        )}
      </div>
    </>
  );
}

export default function ClassRosterPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ClassRoster />
    </Suspense>
  );
}
