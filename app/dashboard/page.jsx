"use client";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { useActiveTenant } from "@/app/context/TenantContext";
import { Toast } from "../components/ui/Toast";
import { useFlashAlert } from "../components/utils/useFlashAlert";
import SetupChecklist from "../components/onboarding/SetupChecklist";
import { usePageTour } from "../context/OnboardingContext";
import { TOURS } from "../components/onboarding/tours";
import { getStudioToday, getCurrentPeriod } from "@/api/dashboard/today";
import { getAllLocations } from "@/api/location/location";
import RecordPaymentButton from "../components/frontdesk/RecordPaymentButton";
import { Select } from "../components/ui/Select";
import { useSelectedLocation } from "../context/LocationContext";
import TodaysClasses from "../components/home/TodaysClasses";
import {
  TakingsToday,
  ToRenew,
  RecentPayments,
  PendingNotes,
  UpcomingEvents,
  PrivateLessonsRunningLow,
  StudentsThisPeriod,
} from "../components/home/SideCards";
import { CardRowsSkeleton, HomeCard } from "../components/home/HomeCard";

const ALL_LOCATIONS = "all";

// Dashboard home: what's happening at the studio today, for admins and
// staff alike. Admins also get setup progress and money/roster signals.
function Dashboard() {
  const t = useTranslations("home");
  const locale = useLocale();
  const { activeTenant } = useActiveTenant();
  const isAdmin = activeTenant?.role === "admin";
  const [alert, setAlert] = useFlashAlert();
  const [today, setToday] = useState(null);
  const [current, setCurrent] = useState(null);
  const [locations, setLocations] = useState([]);
  const { selectedLocation, setSelectedLocation } = useSelectedLocation();

  // Admins get the setup checklist instead; staff get a quick tour of
  // the parts of the dashboard they use.
  usePageTour(isAdmin ? null : TOURS.staffWelcome, { ready: !!activeTenant });

  useEffect(() => {
    let active = true;
    (async () => {
      const day = await getStudioToday(locale);
      const [periodInfo, locs] = await Promise.all([
        getCurrentPeriod(day.date),
        getAllLocations(),
      ]);
      if (!active) return;
      setToday(day);
      setCurrent(periodInfo ?? { period: null, isRunning: false });
      setLocations(locs ?? []);
      // A location remembered from another studio would hide every class.
      if (locs && selectedLocation && !locs.some((loc) => loc.id === selectedLocation.id)) {
        setSelectedLocation(null);
      }
    })();
    return () => {
      active = false;
    };
    // The location is only checked when the studio loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTenant?.id, locale]);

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
        title={today ? t("titleWithDate", { date: today.label }) : t("title")}
        actions={<RecordPaymentButton returnTo="/dashboard" />}
      />
      <div className="mx-auto max-w-6xl px-4 py-6">
        {isAdmin && <SetupChecklist />}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {locations.length > 1 && (
              <div className="max-w-xs">
                <Select
                  aria-label={t("location")}
                  value={selectedLocation?.id ?? ALL_LOCATIONS}
                  onChange={(id) => setSelectedLocation(locations.find((loc) => loc.id === id) ?? null)}
                  options={[
                    { value: ALL_LOCATIONS, label: t("allLocations") },
                    ...locations.map((loc) => ({ value: loc.id, label: loc.name })),
                  ]}
                />
              </div>
            )}
            {today && current ? (
              <TodaysClasses
                today={today}
                current={current}
                locations={locations}
                isAdmin={isAdmin}
              />
            ) : (
              <HomeCard title={t("todaysClasses.title")}>
                <CardRowsSkeleton rows={4} />
              </HomeCard>
            )}
            <RecentPayments />
          </div>
          <div className="space-y-4">
            <TakingsToday />
            <ToRenew />
            <PendingNotes />
            <UpcomingEvents isAdmin={isAdmin} />
            {isAdmin && <PrivateLessonsRunningLow />}
            {isAdmin && <StudentsThisPeriod />}
          </div>
        </div>
      </div>
    </>
  );
}

export default Dashboard;
