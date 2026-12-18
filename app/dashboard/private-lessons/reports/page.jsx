"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import Loading from "@/app/components/Loading";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { Select } from "@/app/components/ui/Select";
import { Chip } from "@/app/components/ui/Chip";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { getPrivateLessonLogsReport } from "@/api/private_lesson/private_lesson";
import { getStudioFee } from "@/api/settings/settings";
import { getAllInstructors } from "@/api/instructor/instructor";
import { useFormat } from "@/app/components/utils/useFormat";

function buildYears() {
  const current = new Date().getFullYear();
  return [current - 1, current, current + 1];
}

export default function PrivateLessonReports() {
  const t = useTranslations("privateLessons.reports");
  const tLessons = useTranslations("privateLessons");
  const { formatDate, formatMoney, formatTimeOfDay, monthNames: MONTHS } = useFormat();
  const now = new Date();

  const [loading, setLoading] = useState(true);
  const [instructors, setInstructors] = useState([]);
  const [logs, setLogs] = useState([]);
  const [studioFee, setStudioFee] = useState(0);

  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [instructorId, setInstructorId] = useState("all");

  useEffect(() => {
    getAllInstructors().then((data) => setInstructors(data || []));
    getStudioFee().then((fee) => setStudioFee(fee || 0));
  }, []);

  useEffect(() => {
    fetchReport();
  }, [month, year, instructorId]);

  const fetchReport = async () => {
    setLoading(true);
    const data = await getPrivateLessonLogsReport(
      year,
      month,
      instructorId !== "all" ? instructorId : null
    );
    setLogs(data);
    setLoading(false);
  };

  // Group logs by instructor for the summary
  const summary = logs.reduce((acc, log) => {
    const name = log.instructor?.name ?? t("unknownInstructor");
    const id = log.instructor?.id ?? "unknown";
    const amount = log.private_lesson?.amount ?? 0;
    const purchased = log.private_lesson?.lessons_purchased ?? 0;
    const perLesson = purchased > 0 ? amount / purchased : 0;
    const netPerLesson = Math.max(perLesson - studioFee, 0);
    if (!acc[id])
      acc[id] = { name, count: 0, totalGross: 0, totalFees: 0, totalPay: 0 };
    acc[id].count += 1;
    acc[id].totalGross += perLesson;
    acc[id].totalFees += studioFee;
    acc[id].totalPay += netPerLesson;
    return acc;
  }, {});

  const summaryRows = Object.values(summary).sort((a, b) => b.count - a.count);
  const grandTotalGross = summaryRows.reduce((sum, r) => sum + r.totalGross, 0);
  const grandTotalFees = summaryRows.reduce((sum, r) => sum + r.totalFees, 0);
  const grandTotalPay = summaryRows.reduce((sum, r) => sum + r.totalPay, 0);

  if (loading) return <Loading />;

  return (
    <>
      <PageHeader
        title={t("title")}
        breadcrumbs={[{ label: tLessons("title"), href: "/dashboard/private-lessons" }]}
      />
      <div className="mx-auto mb-8 max-w-5xl px-4">
        <div className="my-6">
          {/* Filters */}
          <div className="mb-6 flex flex-wrap gap-4 rounded-lg border border-brand-dark/10 bg-white p-4">
            <div className="w-40">
              <Select
                label={t("month")}
                value={month}
                onChange={(v) => setMonth(Number(v))}
                options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))}
              />
            </div>
            <div className="w-28">
              <Select
                label={t("year")}
                value={year}
                onChange={(v) => setYear(Number(v))}
                options={buildYears().map((y) => ({ value: y, label: String(y) }))}
              />
            </div>
            <div className="w-52">
              <Select
                label={t("instructor")}
                value={instructorId}
                onChange={setInstructorId}
                options={[
                  { value: "all", label: t("allInstructors") },
                  ...instructors.map((ins) => ({ value: ins.id, label: ins.name })),
                ]}
              />
            </div>
          </div>

          {/* Summary */}
          <h2 className="mb-2 text-lg font-semibold text-brand-dark">
            {t("summary", { month: MONTHS[month - 1], year: String(year) })}
          </h2>
          <div className="mb-6 rounded-lg border border-brand-dark/10 bg-white">
            {summaryRows.length === 0 ? (
              <p className="p-4 text-sm text-brand-dark/60">
                {t("noSummary")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("instructor")}</TableHead>
                    <TableHead>{t("columns.classesDone")}</TableHead>
                    <TableHead>{t("columns.gross")}</TableHead>
                    <TableHead>{t("columns.fees")}</TableHead>
                    <TableHead>{t("columns.toPay")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summaryRows.map((row) => (
                    <TableRow key={row.name}>
                      <TableCell>{row.name}</TableCell>
                      <TableCell>
                        <Chip label={row.count} tone="accent" />
                      </TableCell>
                      <TableCell>{formatMoney(row.totalGross)}</TableCell>
                      <TableCell>{formatMoney(-row.totalFees)}</TableCell>
                      <TableCell>{formatMoney(row.totalPay)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="font-bold">
                    <TableCell>{t("total")}</TableCell>
                    <TableCell>{logs.length}</TableCell>
                    <TableCell>{formatMoney(grandTotalGross)}</TableCell>
                    <TableCell>{formatMoney(-grandTotalFees)}</TableCell>
                    <TableCell>{formatMoney(grandTotalPay)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            )}
          </div>

          <hr className="mb-6 border-brand-dark/10" />

          {/* Detail log */}
          <h2 className="mb-2 text-lg font-semibold text-brand-dark">{t("log")}</h2>
          <div className="rounded-lg border border-brand-dark/10 bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("columns.student")}</TableHead>
                  <TableHead>{t("instructor")}</TableHead>
                  <TableHead>{t("columns.date")}</TableHead>
                  <TableHead>{t("columns.time")}</TableHead>
                  <TableHead>{t("columns.paid")}</TableHead>
                  <TableHead>{t("columns.costPerClass")}</TableHead>
                  <TableHead>{t("columns.fee")}</TableHead>
                  <TableHead>{t("columns.net")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <p className="py-2 text-center text-sm text-brand-dark/60">
                        {t("noLogs")}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => {
                    const dt = new Date(log.used_at);
                    const student = log.private_lesson?.student;
                    const amount = log.private_lesson?.amount ?? 0;
                    const purchased = log.private_lesson?.lessons_purchased ?? 0;
                    const costPerClass = purchased > 0 ? amount / purchased : 0;
                    const netPay = Math.max(costPerClass - studioFee, 0);
                    return (
                      <TableRow key={log.id}>
                        <TableCell>
                          {student
                            ? `${student.first_name} ${student.last_name}`
                            : "—"}
                        </TableCell>
                        <TableCell>{log.instructor?.name ?? "—"}</TableCell>
                        <TableCell>{formatDate(dt)}</TableCell>
                        <TableCell>
                          {formatTimeOfDay(dt)}
                        </TableCell>
                        <TableCell>{formatMoney(amount)}</TableCell>
                        <TableCell>{formatMoney(costPerClass)}</TableCell>
                        <TableCell>{formatMoney(-studioFee)}</TableCell>
                        <TableCell>{formatMoney(netPay)}</TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </>
  );
}
