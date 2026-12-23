"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPeriod, getLatestPeriod } from "@/api/period/period";
import { getScheduleByPeriod, savePeriodSchedule } from "@/api/period/period_location_class";
import { activeClasses, getAllClasses, buildNextClassMap } from "@/api/class/class";
import { getPeriodClassesMode, DEFAULT_PERIOD_CLASSES } from "@/api/settings/settings";
import PeriodForm from "@/app/components/form/PeriodForm";
import { Toast } from "@/app/components/ui/Toast";
import { PageHeader } from "@/app/components/ui/PageHeader";
import Loading from "@/app/components/Loading";

function NewPeriod() {
  const router = useRouter();
  const t = useTranslations("periods");
  const [alert, setAlert] = useState({ text: "", severity: "" });
  const [previousSchedule, setPreviousSchedule] = useState([]);
  const [previousPeriodName, setPreviousPeriodName] = useState(null);
  const [nextClassMap, setNextClassMap] = useState({});
  const [classesMode, setClassesMode] = useState(DEFAULT_PERIOD_CLASSES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadPreviousSchedule = async () => {
      const latestPeriod = await getLatestPeriod();
      if (latestPeriod?.id) {
        const [schedule, classes, mode] = await Promise.all([
          getScheduleByPeriod(latestPeriod.id),
          getAllClasses(),
          getPeriodClassesMode(),
        ]);
        // The form either keeps these classes or advances each one to the
        // next in its class_type track (e.g. order 3 -> order 4), per `mode`.
        // Archived classes don't carry over.
        const offered = activeClasses(classes);
        const offeredIds = new Set(offered.map((c) => c.id));
        setPreviousSchedule((schedule ?? []).filter((slot) => offeredIds.has(slot.class_id)));
        setNextClassMap(buildNextClassMap(offered));
        setClassesMode(mode);
        setPreviousPeriodName(latestPeriod.name);
      }
      setLoading(false);
    };
    loadPreviousSchedule();
  }, []);

  const onSubmit = async ({ schedule, ...periodData }) => {
    const periodId = await createPeriod(periodData);
    if (!periodId) {
      setAlert({
        text: t("flash.createFailed"),
        severity: "error",
      });
      return;
    }
    const { error } = await savePeriodSchedule(periodId, schedule);
    router.push(
      error
        ? `/dashboard/periods/${periodId}?text=${encodeURIComponent(t("flash.scheduleFailed"))}&severity=error`
        : `/dashboard/periods?text=${encodeURIComponent(t("flash.created"))}&severity=success`
    );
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
        title={t("new")}
        breadcrumbs={[{ label: t("title"), href: "/dashboard/periods" }]}
      />
      <PeriodForm
        onSubmit={onSubmit}
        existingSchedule={previousSchedule}
        copiedFrom={previousPeriodName}
        nextClassMap={nextClassMap}
        defaultClassesMode={classesMode}
      />
    </>
  );
}

export default NewPeriod;
