"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/app/components/ui/Button";
import { isFull } from "@/api/booking/booking";
import { useFormat } from "@/app/components/utils/useFormat";

const sameClass = (a, b) =>
  a.classId === b.classId && a.locationId === b.locationId && a.time.slice(0, 5) === b.time.slice(0, 5);

// How someone gets into class, by name or by QR. Each of today's bookings
// has its own button. Otherwise it follows the class picked above (`slot`,
// or null): a spot when that class has a limit, a pass entry when it doesn't.
// onCheckIn({ classId, locationId, time, cover }).
function CheckInActions({ bookings, slot, hasPass, hasMembership, saving, entryLabel, canPayAtStudio, onCheckIn }) {
  const t = useTranslations("checkin");
  const { formatTime } = useFormat();
  const waiting = bookings.filter((b) => b.status === "booked");
  const forSlot = slot && bookings.find((b) => sameClass(b, slot));
  const picked = slot && { classId: slot.classId, locationId: slot.locationId, time: slot.time };

  let action = null;
  if (forSlot) {
    action = forSlot.status === "attended" && (
      <p className="text-sm text-brand-dark/70">{t("spot.alreadyIn", { class: slot.label })}</p>
    );
  } else if (slot?.capacity != null) {
    const spots = { class: slot.label, taken: slot.taken, capacity: slot.capacity };
    if (slot.cancelled) {
      action = <p className="text-sm text-brand-dark/70">{t("spot.cancelled", spots)}</p>;
    } else if (isFull(slot)) {
      action = <p className="text-sm text-brand-dark/70">{t("spot.full", spots)}</p>;
    } else {
      const covered = hasPass || hasMembership;
      action = (covered || canPayAtStudio) && (
        <div className="space-y-2">
          <p className="text-sm text-brand-dark/70">{t("spot.free", spots)}</p>
          <Button
            variant={waiting.length ? "outline" : "primary"}
            disabled={saving}
            onClick={() => onCheckIn({ ...picked, cover: covered ? null : "pay_at_studio" })}
          >
            {saving ? t("saving") : t(covered ? "spot.take" : "spot.takeAndPay")}
          </Button>
        </div>
      );
    }
  } else if (hasPass && (slot || waiting.length === 0)) {
    action = (
      <Button
        variant={waiting.length ? "outline" : "primary"}
        disabled={saving}
        onClick={() => onCheckIn(picked ?? {})}
      >
        {saving ? t("saving") : entryLabel}
      </Button>
    );
  }

  return (
    <>
      {waiting.map((booking) => (
        <div key={booking.id} className="space-y-2">
          <p className="text-sm text-brand-dark/70">
            {t(booking.covered_by === "pay_at_studio" ? "spot.bookedPays" : "spot.booked", {
              class: booking.label,
              time: formatTime(booking.time),
            })}
          </p>
          <Button disabled={saving} onClick={() => onCheckIn(booking)}>
            {saving ? t("saving") : t("spot.checkIn", { class: booking.label })}
          </Button>
        </div>
      ))}
      {action}
    </>
  );
}

export default CheckInActions;
