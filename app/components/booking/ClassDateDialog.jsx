"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  bookClass,
  cancelClassDate,
  getSessionBookings,
  isFull,
  isLive,
  markBooking,
  restoreClassDate,
} from "@/api/booking/booking";
import StudentSearch, { studentName } from "@/app/components/frontdesk/StudentSearch";
import { Alert } from "@/app/components/ui/Alert";
import { Button } from "@/app/components/ui/Button";
import { Chip } from "@/app/components/ui/Chip";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/Dialog";
import { Select } from "@/app/components/ui/Select";
import { useFormat } from "@/app/components/utils/useFormat";
import { paymentHref } from "@/lib/returnTo";
import CancelBookingPanel from "./CancelBookingPanel";
import { BOOKING_TONE } from "./bookingTone";

const AUTO = "auto";

// One date of a limited class: who has a spot, adding and removing people,
// marking who came, and cancelling the date for everyone.
function ClassDateDialog({ cls, date, locationName, cancelHours, onChange, onClose }) {
  const t = useTranslations("booking");
  const tErrors = useTranslations("bookingErrors");
  const { formatDate, formatTime, formatWeekday } = useFormat();
  const [bookings, setBookings] = useState(null);
  const [message, setMessage] = useState(null); // { severity, text }
  const [student, setStudent] = useState(null);
  const [cover, setCover] = useState(AUTO);
  const [removing, setRemoving] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [working, setWorking] = useState(false);

  const load = async () => {
    const rows = date.session_id ? await getSessionBookings(date.session_id) : [];
    if (rows) setBookings(rows);
    else setMessage({ severity: "error", text: t("date.loadError") });
  };
  useEffect(() => {
    load();
    // `date` is a new object each time the dates are loaded again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const fail = (code) => setMessage({ severity: "error", text: tErrors(code) });

  // Runs a change, then shows it here and in the list behind.
  const run = async (action, success) => {
    setWorking(true);
    setMessage(null);
    const { data, error } = await action();
    if (error) fail(error);
    else if (success) setMessage({ severity: "success", text: success(data) });
    await onChange();
    setWorking(false);
    return !error;
  };

  const add = async () => {
    const added = await run(
      () =>
        bookClass({
          studentId: student.id,
          classId: date.class_id,
          locationId: date.location_id,
          startsAt: date.starts_at,
          cover: cover === AUTO ? null : cover,
        }),
      (booking) => t(`date.added.${booking.covered_by}`, { name: studentName(student) })
    );
    if (added) {
      setStudent(null);
      setCover(AUTO);
    }
  };

  const hasStarted = new Date(date.starts_at) <= new Date();
  const live = (bookings ?? []).filter(isLive);
  const gone = (bookings ?? []).filter((b) => b.status === "late_cancelled");
  const booked = live.filter((b) => b.status !== "attended").length;
  const attended = live.length - booked;
  const canAdd = !date.cancelled && date.on_schedule && !isFull(date);
  const isToday = date.day === date.today;

  const renderRow = (booking) => {
    const name = studentName(booking.student) || t("date.unnamed");
    return (
      <li key={booking.id} className="space-y-2 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Link
            href={`/dashboard/students/${booking.student.id}`}
            className="min-w-0 flex-1 truncate rounded text-sm font-medium text-brand-dark hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-vermilion"
          >
            {name}
          </Link>
          <span className="text-xs text-brand-dark/60">{t(`cover.${booking.covered_by}`)}</span>
          {booking.status !== "booked" && (
            <Chip label={t(`status.${booking.status}`)} tone={BOOKING_TONE[booking.status]} className="px-2 py-0.5" />
          )}
        </div>
        {isLive(booking) && removing !== booking.id && (
          <div className="flex flex-wrap gap-2">
            {booking.status === "booked" ? (
              <>
                {(hasStarted || isToday) && (
                  <Button size="sm" variant="outline" disabled={working} onClick={() => run(() => markBooking(booking.id, "attended"))}>
                    {t("date.attended")}
                  </Button>
                )}
                {hasStarted && (
                  <Button size="sm" variant="outline" disabled={working} onClick={() => run(() => markBooking(booking.id, "no_show"))}>
                    {t("date.noShow")}
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={working} onClick={() => setRemoving(booking.id)}>
                  {t("date.remove")}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" disabled={working} onClick={() => run(() => markBooking(booking.id, "booked"))}>
                {t("date.undo")}
              </Button>
            )}
            {booking.covered_by === "pay_at_studio" && (
              <Link
                href={paymentHref(booking.student.id, { returnTo: `/dashboard/classes/${date.class_id}` })}
                className="self-center rounded text-sm font-medium text-brand-vermilion-deep underline-offset-2 hover:underline"
              >
                {t("date.recordPayment")}
              </Link>
            )}
          </div>
        )}
        {removing === booking.id && (
          <CancelBookingPanel
            booking={booking}
            name={name}
            startsAt={date.starts_at}
            cancelHours={cancelHours}
            onError={(code) => {
              setRemoving(null);
              fail(code);
            }}
            onDone={(text) => {
              setRemoving(null);
              setMessage({ severity: "success", text });
              onChange();
            }}
            onClose={() => setRemoving(null)}
          />
        )}
      </li>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !working && onClose()}>
      <DialogContent>
        <DialogTitle className="pr-8">
          {cls.label} · {formatWeekday(date.day)} {formatDate(date.day)}
        </DialogTitle>
        <DialogDescription>
          {[
            formatTime(date.class_time),
            locationName,
            date.capacity != null
              ? t("date.spots", { taken: date.taken, capacity: date.capacity })
              : t("date.taken", { count: date.taken }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </DialogDescription>
        <div className="space-y-4">
          {message && <Alert severity={message.severity}>{message.text}</Alert>}
          {date.cancelled && <Alert severity="warning">{t("date.isCancelled")}</Alert>}
          {!date.on_schedule && <Alert severity="warning">{t("date.offSchedule")}</Alert>}

          {bookings === null ? (
            <p className="text-sm text-brand-dark/70">{t("date.loading")}</p>
          ) : live.length === 0 ? (
            !date.cancelled && <p className="text-sm text-brand-dark/70">{t("date.empty")}</p>
          ) : (
            <ul className="divide-y divide-brand-dark/5">{live.map(renderRow)}</ul>
          )}

          {canAdd &&
            (student ? (
              <div className="space-y-3 rounded-md border border-brand-dark/10 p-3">
                <p className="text-sm font-medium text-brand-dark">{studentName(student)}</p>
                <Select
                  label={t("date.coverLabel")}
                  value={cover}
                  onChange={setCover}
                  options={[
                    { value: AUTO, label: t("date.coverAuto") },
                    { value: "pay_at_studio", label: t("cover.pay_at_studio") },
                  ]}
                />
                <div className="flex gap-2">
                  <Button onClick={add} disabled={working}>
                    {t("date.book")}
                  </Button>
                  <Button variant="ghost" onClick={() => setStudent(null)} disabled={working}>
                    {t("date.other")}
                  </Button>
                </div>
              </div>
            ) : (
              <StudentSearch
                label={t("date.add")}
                onSelect={(picked) => {
                  setMessage(null);
                  setStudent(picked);
                }}
              />
            ))}
          {!date.cancelled && date.on_schedule && isFull(date) && (
            <p className="text-sm text-brand-dark/70">{t("date.isFull")}</p>
          )}

          {gone.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-brand-dark">{t("date.lateTitle")}</h3>
              <ul className="divide-y divide-brand-dark/5">{gone.map(renderRow)}</ul>
            </div>
          )}

          <div className="border-t border-brand-dark/10 pt-4">
            {date.cancelled ? (
              <Button variant="outline" disabled={working} onClick={() => run(() => restoreClassDate(date.session_id), () => t("date.restored"))}>
                {t("date.restore")}
              </Button>
            ) : cancelling ? (
              <div className="space-y-3 rounded-md bg-brand-dark/5 p-3 text-sm">
                <p className="text-brand-dark">{t("date.cancelBody", { count: booked })}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={working}
                    className="bg-danger hover:bg-danger/90"
                    onClick={async () => {
                      await run(
                        () =>
                          cancelClassDate({
                            classId: date.class_id,
                            locationId: date.location_id,
                            startsAt: date.starts_at,
                          }),
                        (count) => t("date.cancelDone", { count })
                      );
                      setCancelling(false);
                    }}
                  >
                    {t("date.cancelConfirm")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={working} onClick={() => setCancelling(false)}>
                    {t("date.cancelKeep")}
                  </Button>
                </div>
              </div>
            ) : (
              attended === 0 && (
                <Button variant="ghost" className="text-danger" onClick={() => setCancelling(true)} disabled={working}>
                  {t("date.cancel")}
                </Button>
              )
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ClassDateDialog;
