import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";
import { getTimezone } from "@/api/settings/settings";
import { getLatestPeriod, classByPeriodPerStudentCount } from "@/api/period/period";
import { getScheduleByPeriod } from "@/api/period/period_location_class";
import { getAllClasses } from "@/api/class/class";
import { getClassDates } from "@/api/booking/booking";
import { intlLocaleFor } from "@/lib/market";

// Data for the dashboard home ("today at the studio"). "Today" is always
// the studio's day (Settings → timezone), not the browser's.

// `weekday` is the English day name ("Monday"), the same value the
// schedule's day_of_week holds; `label` ("Monday, March 3" / "lunes, 3 de
// marzo") is for display, in `locale`.
export const getStudioToday = async (locale = "en") => {
  const timeZone = await getTimezone();
  const displayLocale = intlLocaleFor(locale);
  const now = new Date();
  try {
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "long",
    }).format(now);
    const label = new Intl.DateTimeFormat(displayLocale, {
      timeZone,
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(now);
    return { date, weekday, label };
  } catch {
    const date = now.toISOString().split("T")[0];
    return {
      date,
      weekday: now.toLocaleDateString("en-US", { weekday: "long" }),
      label: now.toLocaleDateString(displayLocale, {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
    };
  }
};

// The period running today; falls back to the most recently created one
// (e.g. between sessions) so the home page still has something to show.
export const getCurrentPeriod = async (today) => {
  try {
    const { data, error } = await supabase
      .from("period")
      .select("*")
      .eq("tenant_id", getActiveTenantId())
      .lte("start_date", today)
      .gte("end_date", today)
      .order("start_date", { ascending: false })
      .limit(1);
    if (error) throw error;
    if (data?.[0]) return { period: data[0], isRunning: true };
    const latest = await getLatestPeriod();
    return { period: latest ?? null, isRunning: false };
  } catch (error) {
    console.error("Error retrieving current period", error);
    return undefined;
  }
};

// Today's scheduled classes for a period, with how many students are
// enrolled in each. Returns [] when nothing is scheduled. Classes with a
// limit also get `capacity`, `taken` and `cancelled` for `date` (today).
export const getTodaysClasses = async (periodId, { weekday, date }) => {
  const [schedule, classes, counts] = await Promise.all([
    getScheduleByPeriod(periodId),
    getAllClasses(),
    classByPeriodPerStudentCount(periodId),
  ]);
  const classById = new Map((classes ?? []).map((c) => [c.id, c]));
  const countByClass = new Map(
    (counts ?? []).map((row) => [row.class_id, row.student_count])
  );
  const slots = (schedule ?? []).filter((slot) => slot.day_of_week === weekday && slot.class_id);
  const isLimited = (slot) => classById.get(slot.class_id)?.capacity != null;
  const dates = slots.some(isLimited) ? await getClassDates({ from: date, to: date }) : [];
  // Without the counts, "0 of 8" would invite someone into a full class.
  if (!dates) throw new Error("Couldn't load today's bookings");
  return slots
    .map((slot) => {
      const cls = classById.get(slot.class_id);
      const booked = dates.find(
        (d) =>
          d.class_id === slot.class_id &&
          d.location_id === slot.location_id &&
          d.class_time === slot.class_time.slice(0, 5)
      );
      return {
        id: slot.id ?? `${slot.location_id}-${slot.class_id}-${slot.class_time}`,
        locationId: slot.location_id,
        time: slot.class_time,
        classId: slot.class_id,
        classType: cls?.class_type,
        label: cls?.label ?? "Class",
        enrolled: countByClass.get(slot.class_id) ?? 0,
        capacity: isLimited(slot) ? (booked?.capacity ?? cls.capacity) : null,
        taken: booked?.taken ?? 0,
        cancelled: !!booked?.cancelled,
      };
    })
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
};

// Active private-lesson blocks with one lesson (or none) left — the
// students to remind about buying another block.
export const getPrivateLessonsRunningLow = async () => {
  try {
    const { data, error } = await supabase
      .from("private_lessons_view")
      .select("*")
      .eq("tenant_id", getActiveTenantId())
      .eq("is_active", true)
      .order("date_purchased", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? [])
      .map((row) => ({
        ...row,
        remaining: Math.max(
          (row.lessons_purchased ?? 0) - (row.lessons_used ?? 0),
          0
        ),
      }))
      .filter((row) => row.remaining <= 1)
      .sort((a, b) => a.remaining - b.remaining);
  } catch (error) {
    console.error("Error retrieving private lessons running low", error);
    return undefined;
  }
};
