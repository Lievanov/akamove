import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";
import { ilikeAny } from "@/lib/supabase/filters";
import { getAllClasses } from "@/api/class/class";
import { getTimezone } from "@/api/settings/settings";
import { getCurrentPeriod } from "@/api/dashboard/today";
import {
  entriesRemaining,
  getPassesByStudent,
  isUpcomingEntry,
  nextPassToUse,
  passStatus,
} from "@/api/punch_pass/punch_pass";
import { getStudentMembership, isMembershipUsable, membershipStatus } from "@/api/membership/membership";
import { getBookingsByStudent } from "@/api/booking/booking";
import { getTodayInTimezone } from "@/app/components/utils/utils";

// What the front desk needs: find a person, see whether they're paid up,
// who hasn't renewed, and what was taken in today. As elsewhere, helpers
// return undefined when a query fails.

const PAGE = 1000;

// Supabase returns at most 1000 rows per request; read them all.
const fetchAll = async (buildQuery) => {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
};

const addDays = (isoDate, days) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().split("T")[0];
};

const dayIn = (timestamp, timeZone) => {
  const format = (zone) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date(timestamp));
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
};

// --- Find a student ----------------------------------------------------

// Every word has to match, so "ana lopez" finds Ana Lopez.
export const searchStudents = async (term, limit = 8) => {
  const words = term.trim().split(/\s+/).filter(Boolean).slice(0, 5);
  if (words.length === 0) return [];
  try {
    let query = supabase
      .from("student")
      .select("id, first_name, last_name, phone")
      .eq("tenant_id", getActiveTenantId());
    for (const word of words) {
      query = query.or(ilikeAny(["first_name", "last_name", "phone"], word));
    }
    const { data, error } = await query.order("first_name").order("last_name").limit(limit);
    if (error) throw error;
    return data ?? [];
  } catch (error) {
    console.error("Error searching students", error);
    return undefined;
  }
};

// payment.is_dropout is the form's "Is Drop-In Student": one single class
// paid for, not the period (and not someone who quit).
const isDropIn = (payment) => !!payment.is_dropout;

// Is this student paid up?
// { period, classes, hasPaid, dropIns, pass, membership, bookings, lastEntryToday }
// - period: the one running today, or null
// - classes: labels of what they paid for in it
// - dropIns: single classes paid for in it, newest first: { classes, paidAt }
// - membership: their membership with its `status`, or null once it ended
// - bookings: today's spots in limited classes, booked or already attended
// - pass: the punch pass the next entry will use, with `remaining`
export const getPaidStatus = async (studentId) => {
  try {
    const timeZone = await getTimezone();
    const today = getTodayInTimezone(timeZone);
    const [current, passes, classes, membership, bookings] = await Promise.all([
      getCurrentPeriod(today),
      getPassesByStudent(studentId),
      getAllClasses(),
      getStudentMembership(studentId),
      getBookingsByStudent(studentId, timeZone),
    ]);
    if (!current || !passes || !classes || !bookings || membership === undefined) return undefined;
    const period = current.isRunning ? current.period : null;

    let payments = [];
    if (period) {
      const { data, error } = await supabase
        .from("payment")
        .select("classes, is_dropout, created_at")
        .eq("tenant_id", getActiveTenantId())
        .eq("student_id", studentId)
        .eq("period_id", period.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      payments = data ?? [];
    }
    const labels = new Map(classes.map((c) => [c.id, c.label]));
    const labelsOf = (rows) =>
      [...new Set(rows.flatMap((row) => row.classes ?? []))]
        .map((id) => labels.get(id))
        .filter(Boolean);
    const periodPayments = payments.filter((row) => !isDropIn(row));

    const next = nextPassToUse(passes, today);
    const entriesToday = passes
      .flatMap((pass) => pass.entries ?? [])
      .filter((entry) => dayIn(entry.used_at, timeZone) === today && !isUpcomingEntry(entry))
      .sort((a, b) => b.used_at.localeCompare(a.used_at));

    return {
      period,
      hasPaid: periodPayments.length > 0,
      classes: labelsOf(periodPayments),
      dropIns: payments
        .filter(isDropIn)
        .map((row) => ({ classes: labelsOf([row]), paidAt: row.created_at })),
      pass: next && { ...next, remaining: entriesRemaining(next) },
      membership: isMembershipUsable(membership, today)
        ? { ...membership, status: membershipStatus(membership, today) }
        : null,
      bookings: bookings
        .filter((b) => b.day === today && ["booked", "attended"].includes(b.status))
        .reverse(),
      lastEntryToday: entriesToday[0]?.used_at ?? null,
    };
  } catch (error) {
    console.error("Error retrieving a student's payment status", error);
    return undefined;
  }
};

// --- To renew ----------------------------------------------------------

const PASS_LOW_ENTRIES = 2;
const PASS_EXPIRING_DAYS = 7;
// A pass that ended longer ago than this belongs to someone who left.
const PASS_ENDED_DAYS = 30;

const REASON_ORDER = [
  "not_renewed",
  "membership_grace",
  "pass_ended",
  "membership_ending",
  "pass_expiring",
  "pass_low",
];

// Which students to talk to, and why. No amount owed is stored anywhere,
// so this never says someone owes money:
// - not_renewed: paid last period, not this one, and has no usable pass
// - pass_ended: their last pass ran out or expired in the last 30 days
// - pass_expiring / pass_low: their usable passes are about to end
// - membership_grace / membership_ending: their membership ended in the
//   last 10 days, or ends within 5
// Inactive students are left out, and paying for a single class (drop-in)
// doesn't count as paying for a period, before or now.
const buildRenewals = ({ students, previousPayments, currentPayments, passes, memberships, today }) => {
  const paidFor = (payments) =>
    new Set(payments.filter((p) => !isDropIn(p)).map((p) => p.student_id));
  const paidNow = paidFor(currentPayments);
  const paidBefore = paidFor(previousPayments);
  const membershipOf = new Map(memberships.map((m) => [m.student_id, m]));
  const passesByStudent = new Map();
  for (const pass of passes) {
    if (!passesByStudent.has(pass.student_id)) passesByStudent.set(pass.student_id, []);
    passesByStudent.get(pass.student_id).push(pass);
  }

  const reasonFor = (student) => {
    // On a membership nothing else has to be paid. One they've stopped
    // isn't chased.
    const membership = membershipOf.get(student.id);
    if (isMembershipUsable(membership, today)) {
      const status = membershipStatus(membership, today);
      return status === "active" || membership.cancelled_at
        ? null
        : { reason: `membership_${status}`, date: membership.paid_through };
    }
    const own = passesByStudent.get(student.id) ?? [];
    const usable = own.filter((pass) => passStatus(pass, today) === "active");
    if (usable.length > 0) {
      const lastExpiry = usable.some((p) => !p.expires_on)
        ? null
        : usable.map((p) => p.expires_on).sort().at(-1);
      if (lastExpiry && lastExpiry <= addDays(today, PASS_EXPIRING_DAYS)) {
        return { reason: "pass_expiring", date: lastExpiry };
      }
      const remaining = usable.reduce((sum, p) => sum + entriesRemaining(p), 0);
      return remaining <= PASS_LOW_ENTRIES ? { reason: "pass_low", remaining } : null;
    }
    // Their last classes are booked but haven't happened yet.
    const now = new Date().toISOString();
    if (own.some((pass) => (pass.entries ?? []).some((e) => new Date(e.used_at).toISOString() > now))) {
      return { reason: "pass_low", remaining: 0 };
    }
    if (paidNow.has(student.id)) return null;
    if (paidBefore.has(student.id)) return { reason: "not_renewed" };
    const endedOn = own
      .map((pass) =>
        passStatus(pass, today) === "expired"
          ? pass.expires_on
          : (pass.entries ?? []).map((e) => e.used_at.slice(0, 10)).sort().at(-1)
      )
      .filter(Boolean)
      .sort()
      .at(-1);
    return endedOn && endedOn >= addDays(today, -PASS_ENDED_DAYS)
      ? { reason: "pass_ended", date: endedOn }
      : null;
  };

  return students
    .filter((student) => student.is_active !== false)
    .map((student) => {
      const why = reasonFor(student);
      return (
        why && {
          id: student.id,
          name: [student.first_name, student.last_name].filter(Boolean).join(" "),
          phone: student.phone,
          ...why,
        }
      );
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        REASON_ORDER.indexOf(a.reason) - REASON_ORDER.indexOf(b.reason) ||
        a.name.localeCompare(b.name)
    );
};

// { rows, period, previous }. Between periods nobody can have renewed yet,
// so only the pass reasons apply then.
export const getRenewals = async () => {
  try {
    const tenantId = getActiveTenantId();
    const today = getTodayInTimezone(await getTimezone());
    const current = await getCurrentPeriod(today);
    if (!current) return undefined;
    const period = current.isRunning ? current.period : null;

    let previous = null;
    if (period) {
      const { data, error } = await supabase
        .from("period")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .lt("start_date", period.start_date)
        .order("start_date", { ascending: false })
        .limit(1);
      if (error) throw error;
      previous = data?.[0] ?? null;
    }

    const paymentsOf = (periodId) =>
      periodId
        ? fetchAll(() =>
            supabase
              .from("payment")
              .select("student_id, is_dropout")
              .eq("tenant_id", tenantId)
              .eq("period_id", periodId)
              .order("id")
          )
        : [];
    const [students, previousPayments, currentPayments, passes, memberships] = await Promise.all([
      fetchAll(() =>
        supabase
          .from("student")
          .select("id, first_name, last_name, phone, is_active")
          .eq("tenant_id", tenantId)
          .order("id")
      ),
      paymentsOf(previous?.id),
      paymentsOf(period?.id),
      fetchAll(() =>
        supabase
          .from("punch_pass")
          .select("id, student_id, total_entries, expires_on, entries:punch_pass_entry(used_at)")
          .eq("tenant_id", tenantId)
          .order("id")
      ),
      fetchAll(() =>
        supabase
          .from("student_membership")
          .select("student_id, paid_through, cancelled_at")
          .eq("tenant_id", tenantId)
          .order("id")
      ),
    ]);
    return {
      period,
      previous,
      rows: buildRenewals({ students, previousPayments, currentPayments, passes, memberships, today }),
    };
  } catch (error) {
    console.error("Error retrieving students to renew", error);
    return undefined;
  }
};

// --- Taken in today ----------------------------------------------------

// The instant the day `isoDate` starts in `timeZone`.
const startOfDayIn = (isoDate, timeZone) => {
  const guess = Date.parse(`${isoDate}T00:00:00Z`);
  const offsetAt = (ms) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
        hour: "numeric", minute: "numeric", second: "numeric",
      })
        .formatToParts(new Date(ms))
        .map((p) => [p.type, Number(p.value)])
    );
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - ms;
  };
  try {
    const first = guess - offsetAt(guess);
    return new Date(guess - offsetAt(first)).toISOString();
  } catch {
    return new Date(guess).toISOString();
  }
};

const sumOf = (rows, field) => rows.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);

// { byMethod: [{ method, amount }], total }. method is null for events and
// private lessons recorded before they had one (migration 032).
export const getTakingsToday = async () => {
  try {
    const tenantId = getActiveTenantId();
    const timeZone = await getTimezone();
    const today = getTodayInTimezone(timeZone);
    const from = startOfDayIn(today, timeZone);
    const to = startOfDayIn(addDays(today, 1), timeZone);

    const [payments, passes, memberships, events, lessons] = await Promise.all([
      fetchAll(() =>
        supabase
          .from("payment")
          .select("payment_method, payment_amount")
          .eq("tenant_id", tenantId)
          .gte("created_at", from)
          .lt("created_at", to)
          .order("id")
      ),
      fetchAll(() =>
        supabase
          .from("punch_pass")
          .select("payment_method, price")
          .eq("tenant_id", tenantId)
          .eq("purchased_on", today)
          .order("id")
      ),
      fetchAll(() =>
        supabase
          .from("membership_payment")
          .select("payment_method, amount")
          .eq("tenant_id", tenantId)
          .eq("paid_on", today)
          .order("id")
      ),
      fetchAll(() =>
        supabase
          .from("event_payment")
          .select("payment_method, payment_amount")
          .eq("tenant_id", tenantId)
          .eq("payment_date", today)
          .order("id")
      ),
      fetchAll(() =>
        supabase
          .from("private_lessons")
          .select("payment_method, amount")
          .eq("tenant_id", tenantId)
          .eq("date_purchased", today)
          .order("id")
      ),
    ]);

    const methods = new Map();
    const add = (method, amount) =>
      methods.set(method || null, (methods.get(method || null) ?? 0) + (Number(amount) || 0));
    payments.forEach((row) => add(row.payment_method, row.payment_amount));
    passes.forEach((row) => add(row.payment_method, row.price));
    memberships.forEach((row) => add(row.payment_method, row.amount));
    events.forEach((row) => add(row.payment_method, row.payment_amount));
    lessons.forEach((row) => add(row.payment_method, row.amount));
    const byMethod = [...methods]
      .map(([method, amount]) => ({ method, amount }))
      .filter((row) => row.amount !== 0)
      .sort((a, b) => b.amount - a.amount);

    return { byMethod, total: sumOf(byMethod, "amount") };
  } catch (error) {
    console.error("Error retrieving today's takings", error);
    return undefined;
  }
};
