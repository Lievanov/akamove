"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, ChevronRight } from "lucide-react";
import { getClassDates, isFull } from "@/api/booking/booking";
import { getAllLocations } from "@/api/location/location";
import { getBookingRules, getTimezone } from "@/api/settings/settings";
import Loading from "@/app/components/Loading";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { getTodayInTimezone } from "@/app/components/utils/utils";
import { useFormat } from "@/app/components/utils/useFormat";
import ClassDateDialog from "./ClassDateDialog";

const DAYS_SHOWN = 60;
const ROWS = 10;

const addDays = (isoDate, days) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const keyOf = (date) => `${date.location_id}|${date.starts_at}`;

// A limited class's upcoming dates with "6 / 8", from every period on the
// schedule. A date opens its list of students.
function ClassDates({ cls }) {
  const t = useTranslations("booking");
  const { formatDate, formatTime, formatWeekday } = useFormat();
  const [dates, setDates] = useState(null);
  const [failed, setFailed] = useState(false);
  const [locations, setLocations] = useState([]);
  const [rules, setRules] = useState(null);
  const [limit, setLimit] = useState(ROWS);
  const [openKey, setOpenKey] = useState(null);

  const load = useCallback(async () => {
    const today = getTodayInTimezone(await getTimezone());
    const rows = await getClassDates({ classId: cls.id, from: today, to: addDays(today, DAYS_SHOWN) });
    setFailed(!rows);
    setDates((prev) => rows?.map((row) => ({ ...row, today })) ?? prev ?? []);
  }, [cls.id]);

  useEffect(() => {
    load();
    getAllLocations().then((rows) => setLocations(rows ?? []));
    getBookingRules().then(setRules);
  }, [load]);

  const locationName = (id) => locations.find((l) => l.id === id)?.name ?? "";
  const open = dates?.find((date) => keyOf(date) === openKey);

  return (
    <section
      aria-labelledby="dates-heading"
      className="rounded-lg border border-brand-dark/10 bg-white p-6"
    >
      <h2 id="dates-heading" className="text-xl font-semibold text-brand-dark">
        {t("dates.title")}
      </h2>
      {cls.capacity != null && (
        <p className="mt-1 text-sm text-brand-dark/70">{t("dates.hint", { count: cls.capacity })}</p>
      )}
      {failed && (
        <Alert severity="error" className="mt-4">
          {t("dates.loadError")}
        </Alert>
      )}
      {dates === null ? (
        <Loading variant="table" />
      ) : dates.length === 0 ? (
        !failed && (
          <EmptyState
            className="mt-4"
            icon={CalendarDays}
            title={t("dates.emptyTitle")}
            description={t("dates.empty")}
          />
        )
      ) : (
        <ul className="mt-3 divide-y divide-brand-dark/5">
          {dates.slice(0, limit).map((date) => (
            <li key={keyOf(date)}>
              <button
                type="button"
                onClick={() => setOpenKey(keyOf(date))}
                className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded px-1 py-2.5 text-left text-sm hover:bg-brand-dark/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-vermilion touch:py-3"
              >
                <span className="min-w-32 font-medium text-brand-dark sm:w-36">
                  {formatWeekday(date.day)} {formatDate(date.day)}
                </span>
                <span className="tabular-nums sm:w-24">{formatTime(date.class_time)}</span>
                {/* On a phone, the location and the chip go on a second line. */}
                <span className="order-last flex min-w-0 basis-full items-center justify-between gap-3 sm:order-none sm:flex-1 sm:basis-0">
                <span className="truncate text-brand-dark/70">{locationName(date.location_id)}</span>
                {date.cancelled ? (
                  <Chip label={t("dates.cancelled")} tone="danger" className="px-2 py-0.5" />
                ) : !date.on_schedule ? (
                  <Chip label={t("dates.offSchedule")} tone="warning" className="px-2 py-0.5" />
                ) : isFull(date) ? (
                  <Chip label={t("dates.full")} tone="neutral" className="px-2 py-0.5" />
                ) : null}
                </span>
                <span className="ml-auto font-semibold tabular-nums text-brand-dark">
                  {date.capacity != null ? `${date.taken} / ${date.capacity}` : date.taken}
                </span>
                <ChevronRight className="h-4 w-4 text-brand-dark/40" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {dates?.length > limit && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setLimit((n) => n + ROWS)}>
          {t("dates.more")}
        </Button>
      )}
      {open && (
        <ClassDateDialog
          key={openKey}
          cls={cls}
          date={open}
          locationName={locationName(open.location_id)}
          cancelHours={rules?.cancel_hours}
          onChange={load}
          onClose={() => setOpenKey(null)}
        />
      )}
    </section>
  );
}

export default ClassDates;
