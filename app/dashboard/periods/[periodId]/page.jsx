"use client";
import { useTranslations } from "next-intl";
import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getPeriodById } from "@/api/period/period";
import { getScheduleByPeriod, savePeriodSchedule } from "@/api/period/period_location_class";
import { getAllClasses } from "@/api/class/class";
import { ConfirmDialog } from "@/app/components/ui/ConfirmDialog";
import { useFlashAlert } from "@/app/components/utils/useFlashAlert";
import { useFormat } from "@/app/components/utils/useFormat";
import PeriodForm from "@/app/components/form/PeriodForm";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import Loading from "@/app/components/Loading";
import StudentCountByPeriod from "@/app/components/charts/StudentCountByPeriod";
import ClassByPeriodPerStudentCount from "@/app/components/charts/ClassByPeriodPerStudentCount";

function UpdatePeriod() {
  const router = useRouter();
  const t = useTranslations("periods");
  const { periodId } = useParams();

  const { formatDate, formatTime } = useFormat();
  const [alert, setAlert] = useFlashAlert();
  // A save that would take away dates people booked, until it's confirmed.
  const [conflict, setConflict] = useState(null);
  const [period, setPeriod] = useState({});
  const [existingSchedule, setExistingSchedule] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [p, schedule] = await Promise.all([
        getPeriodById(periodId),
        getScheduleByPeriod(periodId),
      ]);
      setPeriod(p);
      setExistingSchedule(schedule);
      setLoading(false);
    };
    load();
  }, []);

  const save = async (data, release = false) => {
    const { schedule, name, start_date, end_date, prices } = data;
    const { error, lost } = await savePeriodSchedule(periodId, schedule, {
      details: { name, start_date, end_date, prices },
      release,
    });
    if (error === "has_bookings") {
      const labels = new Map(((await getAllClasses()) ?? []).map((c) => [c.id, c.label]));
      setConflict({ data, lost: lost.map((date) => ({ ...date, label: labels.get(date.class_id) ?? "" })) });
    } else if (error) {
      setAlert({ text: t("flash.updateFailed"), severity: "error" });
    } else {
      router.push(
        `/dashboard/periods?text=${encodeURIComponent(t("flash.updated"))}&severity=success`
      );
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
      <ConfirmDialog
        open={!!conflict}
        onOpenChange={(open) => !open && setConflict(null)}
        title={t("conflict.title")}
        description={
          conflict && (
            <>
              {t("conflict.body")}
              {conflict.lost.map((date) => (
                <span key={date.session_id} className="mt-1 block font-medium text-brand-dark">
                  {t("conflict.date", {
                    class: date.label,
                    date: formatDate(date.day),
                    time: formatTime(date.class_time),
                    count: date.booked,
                  })}
                </span>
              ))}
            </>
          )
        }
        confirmLabel={t("conflict.confirm")}
        danger
        onConfirm={() => save(conflict.data, true)}
      />
      <PageHeader
        title={t("edit")}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/periods" }]}
      />

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 pb-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PeriodForm
            onSubmit={(data) => save(data)}
            period={period}
            existingSchedule={existingSchedule}
          />
        </div>
        <div className="flex flex-col gap-4 pt-6 lg:col-span-5">
          <div className="rounded-lg border border-brand-dark/10 bg-white p-4">
            <StudentCountByPeriod periodId={periodId} />
          </div>
          <ClassByPeriodPerStudentCount periodId={periodId} />
        </div>
      </div>
    </>
  );
}

export default UpdatePeriod;
