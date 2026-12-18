"use client";
import { useTranslations } from "next-intl";
import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  getPrivateLessonById,
  getPrivateLessonLogs,
  updatePrivateLesson,
} from "@/api/private_lesson/private_lesson";
import PrivateLessonForm from "@/app/components/form/PrivateLessonForm";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import Loading from "@/app/components/Loading";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/app/components/ui/Table";
import { useFormat } from "@/app/components/utils/useFormat";

function UpdatePrivateLesson() {
  const router = useRouter();
  const t = useTranslations("privateLessons");
  const { formatDate, formatTimeOfDay } = useFormat();
  const { lessonId } = useParams();
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [lesson, setLesson] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const [lessonData, logsData] = await Promise.all([
        getPrivateLessonById(lessonId),
        getPrivateLessonLogs(lessonId),
      ]);
      setLesson(lessonData);
      setLogs(logsData || []);
      setLoading(false);
    };
    fetchData();
  }, []);

  const onSubmit = async (data) => {
    const success = await updatePrivateLesson({ id: lessonId, ...data });
    if (success) {
      router.push(
        `/dashboard/private-lessons?text=${encodeURIComponent(t("flash.updated"))}&severity=success`
      );
    } else {
      setAlert({
        text: t("flash.updateFailed"),
        severity: "error",
      });
    }
  };

  if (loading) return <Loading variant="form-page" />;

  return (
    <>
      {alert.text && (
        <Toast
          text={alert.text}
          severity={alert.severity}
          duration={5000}
          onExited={() => setAlert({ text: "", severity: "" })}
        />
      )}
      <PageHeader
        title={t("edit")}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/private-lessons" }]}
      />
      <PrivateLessonForm onSubmit={onSubmit} lesson={lesson} />

      <div className="mx-auto max-w-2xl px-4 pb-8">
        <h2 className="mb-2 text-lg font-semibold text-brand-dark">
          {t("history")}
        </h2>
        <div className="rounded-lg border border-brand-dark/10 bg-white p-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("columns.date")}</TableHead>
                <TableHead>{t("columns.time")}</TableHead>
                <TableHead>{t("columns.instructor")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3}>
                    <p className="py-2 text-center text-sm text-brand-dark/60">
                      {t("noHistory")}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => {
                  const dt = new Date(log.used_at);
                  return (
                    <TableRow key={log.id}>
                      <TableCell>{formatDate(dt)}</TableCell>
                      <TableCell>{formatTimeOfDay(dt)}</TableCell>
                      <TableCell>{log.instructor?.name ?? "—"}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}

export default UpdatePrivateLesson;
