"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getBookingsByStudent } from "@/api/booking/booking";
import { getBookingRules, getTimezone } from "@/api/settings/settings";
import CancelBookingPanel from "@/app/components/booking/CancelBookingPanel";
import { BOOKING_TONE } from "@/app/components/booking/bookingTone";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { useFormat } from "@/app/components/utils/useFormat";

const ROWS = 10;

// A student's spots in limited classes: what's coming, and what happened
// with the rest. Hidden until they book one.
function BookingsByStudent({ studentId, onChange }) {
  const t = useTranslations("booking");
  const tErrors = useTranslations("bookingErrors");
  const { formatDate, formatTime, formatWeekday } = useFormat();
  const [bookings, setBookings] = useState(null);
  const [failed, setFailed] = useState(false);
  const [cancelHours, setCancelHours] = useState(undefined);
  const [removing, setRemoving] = useState(null);
  const [limit, setLimit] = useState(ROWS);

  const load = async () => {
    const rows = await getBookingsByStudent(studentId, await getTimezone());
    setFailed(!rows);
    if (rows) setBookings(rows);
  };
  useEffect(() => {
    load();
    getBookingRules().then((rules) => setCancelHours(rules.cancel_hours));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  if (!failed && !bookings?.length) return null;

  const isUpcoming = (b) => b.status === "booked" && new Date(b.startsAt) > new Date();
  const upcoming = (bookings ?? []).filter(isUpcoming).reverse();
  const past = (bookings ?? []).filter((b) => !isUpcoming(b));

  const renderRow = (booking) => (
    <li key={booking.id} className="space-y-2 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-brand-dark">{booking.label}</p>
          <p className="text-brand-dark/70">
            {formatWeekday(booking.day)} {formatDate(booking.day)} · {formatTime(booking.time)}
            {booking.locationName && ` · ${booking.locationName}`}
          </p>
        </div>
        {booking.covered_by !== "pass" && (
          <span className="text-xs text-brand-dark/60">{t(`cover.${booking.covered_by}`)}</span>
        )}
        {isUpcoming(booking) ? (
          removing !== booking.id && (
            <Button size="sm" variant="ghost" onClick={() => setRemoving(booking.id)}>
              {t("cancel.confirm")}
            </Button>
          )
        ) : (
          <Chip label={t(`status.${booking.status}`)} tone={BOOKING_TONE[booking.status]} className="px-2 py-0.5" />
        )}
      </div>
      {removing === booking.id && (
        <CancelBookingPanel
          booking={booking}
          name={booking.label}
          startsAt={booking.startsAt}
          cancelHours={cancelHours}
          onError={(code) => {
            setRemoving(null);
            onChange?.({ text: tErrors(code), severity: "error" });
          }}
          onDone={(text) => {
            setRemoving(null);
            load();
            onChange?.({ text, severity: "success" });
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </li>
  );

  return (
    <section aria-labelledby="bookings-heading" className="rounded-lg border border-brand-dark/10 bg-white p-6">
      <h2 id="bookings-heading" className="text-xl font-semibold text-brand-dark">
        {t("student.title")}
      </h2>
      {failed && (
        <Alert severity="error" className="mt-4">
          {t("student.loadError")}
        </Alert>
      )}
      {upcoming.length > 0 && <ul className="mt-2 divide-y divide-brand-dark/5">{upcoming.map(renderRow)}</ul>}
      {past.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold text-brand-dark">{t("student.past")}</h3>
          <ul className="divide-y divide-brand-dark/5">{past.slice(0, limit).map(renderRow)}</ul>
          {past.length > limit && (
            <Button variant="outline" size="sm" className="mt-2" onClick={() => setLimit((n) => n + ROWS)}>
              {t("dates.more")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export default BookingsByStudent;
