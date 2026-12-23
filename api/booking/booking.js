import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";
import { classLabel } from "@/lib/classLabel";

// Limited classes and booking (migration 033). A class with a maximum
// (class.capacity) is booked by date; every write is a database function.

// The functions' own errors; components show them with
// useTranslations("bookingErrors"). Anything else is "failed".
export const BOOKING_ERROR_CODES = [
  "class_full",
  "class_cancelled",
  "class_over",
  "not_scheduled",
  "class_not_limited",
  "already_booked",
  "no_active_pass",
  "pass_expires_before_class",
  "already_checked_in",
  "booked_today",
  "too_early",
  "not_cancellable",
  "class_has_attendance",
  "student_not_found",
  "invalid_class",
  "invalid_location",
];

// → { data, error }: error is a code, or null.
const call = async (fn, params) => {
  const { data, error } = await supabase.rpc(fn, params);
  if (!error) return { data, error: null };
  console.error(`Error calling ${fn}`, error);
  return { data: null, error: BOOKING_ERROR_CODES.includes(error.message) ? error.message : "failed" };
};

// These take a spot; a cancelled booking doesn't.
export const isLive = (booking) => ["booked", "attended", "no_show"].includes(booking.status);

// Full when a new booking would be refused.
export const isFull = ({ capacity, taken }) => capacity != null && taken >= capacity;

// A timestamp as { day: "YYYY-MM-DD", time: "HH:MM" } in the studio's timezone.
const dayAndTimeIn = (timestamp, timeZone) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    })
      .formatToParts(new Date(timestamp))
      .map((part) => [part.type, part.value])
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

// Dates of the studio's limited classes, soonest first. session_id is null
// until someone books one; on_schedule is false for a date that left the
// schedule and still has people in it. → rows | undefined
export const getClassDates = async ({ from, to, classId = null }) => {
  const { data } = await call("class_dates", {
    p_studio_id: getActiveTenantId(),
    p_from: from,
    p_to: to,
    p_class_id: classId,
  });
  return data ?? undefined;
};

// Everyone who booked a date, cancelled ones too. → rows | undefined
export const getSessionBookings = async (sessionId) => {
  const { data, error } = await supabase
    .from("class_booking")
    .select("id, status, covered_by, punch_pass_entry_id, student:student_id(id, first_name, last_name, phone)")
    .eq("tenant_id", getActiveTenantId())
    .eq("session_id", sessionId)
    .order("created_at");
  if (error) {
    console.error("Error retrieving a class's bookings", error);
    return undefined;
  }
  return data;
};

// A student's bookings, latest class first, each with its day and time in
// the studio's timezone. → rows | undefined
export const getBookingsByStudent = async (studentId, timeZone) => {
  const { data, error } = await supabase
    .from("class_booking")
    .select(
      `id, status, covered_by, punch_pass_entry_id,
      session:session_id(starts_at, class_id, location_id,
        class:class_id(name, level, type:class_type(name)), location:location_id(name))`
    )
    .eq("tenant_id", getActiveTenantId())
    .eq("student_id", studentId);
  if (error) {
    console.error("Error retrieving a student's bookings", error);
    return undefined;
  }
  return data
    .map(({ session, ...booking }) => ({
      ...booking,
      startsAt: session.starts_at,
      ...dayAndTimeIn(session.starts_at, timeZone),
      classId: session.class_id,
      locationId: session.location_id,
      locationName: session.location?.name,
      label: classLabel({
        type: session.class?.type?.name,
        name: session.class?.name,
        level: session.class?.level,
      }),
    }))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
};

// cover: null = their membership, else their pass; or "pay_at_studio".
export const bookClass = ({ studentId, classId, locationId, startsAt, cover = null }) =>
  call("book_class", {
    p_student_id: studentId,
    p_class_id: classId,
    p_location_id: locationId,
    p_starts_at: startsAt,
    p_cover: cover,
  });

// data: "cancelled" (the class went back on the pass) or "late_cancelled".
// refund gives it back even when it's late.
export const cancelBooking = (id, { refund = false } = {}) =>
  call("cancel_booking", { p_booking_id: id, p_refund: refund });

// status: "attended" | "no_show" | "booked" (undo)
export const markBooking = (id, status) => call("mark_booking", { p_booking_id: id, p_status: status });

// data: how many students were booked; all of them get their class back.
export const cancelClassDate = ({ classId, locationId, startsAt }) =>
  call("cancel_class_date", { p_class_id: classId, p_location_id: locationId, p_starts_at: startsAt });

export const restoreClassDate = (sessionId) => call("restore_class_date", { p_session_id: sessionId });

// Front desk. Marks today's booking as attended, or takes a spot, or (a
// class with no limit, or none) uses a pass entry. data: { student_name,
// pass_name, total_entries, remaining, was_booked, covered_by }.
export const checkInStudent = ({ studentId, classId, locationId, time, cover = null }) =>
  call("check_in_student", {
    p_student_id: studentId,
    p_class_id: classId || null,
    p_location_id: locationId || null,
    p_class_time: time || null,
    p_cover: cover,
  });
