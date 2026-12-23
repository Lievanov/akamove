import "server-only";
import supabaseAdmin from "@/lib/supabase/admin";
import { GRACE_DAYS, REMINDER_DAYS } from "@/lib/wompi/billing";
import { MARKETS } from "@/lib/market";
import { OrderError, createOrder } from "@/lib/payments/orders";
import { emailStudent, emailStudio, longDate } from "./messages";

const DAY_MS = 24 * 60 * 60 * 1000;
// Halfway through the grace days.
const GRACE_REMINDER_DAY = GRACE_DAYS / 2;

// Which reminder is due `days` after the end date (negative = before).
// Ranges, not exact days: a run that was missed is made up the next day,
// and email_log keeps each one to a single copy.
const reminderFor = (days) => {
  if (days < -REMINDER_DAYS || days >= GRACE_DAYS) return null;
  if (days < 0) return "DueSoon";
  return days < GRACE_REMINDER_DAY ? "Due" : "Grace";
};

const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const dayInSv = (date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: MARKETS.sv.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(date));

const count = (results, outcome) => {
  results[outcome] = (results[outcome] ?? 0) + 1;
};

// Studios' own plans (wompi_billing).
async function remindStudios(today, results) {
  const { data, error } = await supabaseAdmin
    .from("wompi_billing")
    .select("tenant_id, paid_through, tenant:tenant_id(billing_exempt)")
    .eq("cancel_at_period_end", false)
    .lte("paid_through", new Date(Date.now() + (REMINDER_DAYS + 1) * DAY_MS).toISOString())
    .gte("paid_through", new Date(Date.now() - (GRACE_DAYS + 1) * DAY_MS).toISOString());
  if (error) throw error;
  for (const billing of data) {
    if (billing.tenant?.billing_exempt) continue;
    const through = dayInSv(billing.paid_through);
    const reminder = reminderFor(daysBetween(through, today));
    if (!reminder) continue;
    const readOnlyFrom = new Date(new Date(billing.paid_through).getTime() + GRACE_DAYS * DAY_MS).toISOString();
    try {
      const sent = await emailStudio(
        billing.tenant_id,
        `studio${reminder}`,
        `studio-${reminder}:${billing.tenant_id}:${through}`,
        (locale) => ({ date: longDate(through, locale), readOnly: longDate(readOnlyFrom, locale) })
      );
      sent.forEach((outcome) => count(results, outcome));
    } catch (studioError) {
      console.error(`[email] reminder for studio ${billing.tenant_id} failed`, studioError);
      count(results, "failed");
    }
  }
}

// Students' memberships: before it ends and on the day, with a link to
// pay when the studio takes online payments.
async function remindStudents(today, results) {
  const day = (offset) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
  const { data, error } = await supabaseAdmin
    .from("student_membership")
    .select(
      `id, name, billing_interval, paid_through, membership_type_id,
       student:student_id(id, email, profile_id, is_active), tenant:tenant_id(id, name, market)`
    )
    .is("cancelled_at", null)
    .gte("paid_through", day(-GRACE_REMINDER_DAY + 1))
    .lte("paid_through", day(REMINDER_DAYS));
  if (error) throw error;
  for (const membership of data) {
    const { student, tenant } = membership;
    if (tenant.market !== "sv" || !student.email || student.is_active === false) continue;
    const reminder = reminderFor(daysBetween(membership.paid_through, today));
    if (!reminder) continue;
    const key = `membership-${reminder}:${membership.id}:${membership.paid_through}`;
    try {
      const { data: already } = await supabaseAdmin
        .from("email_log")
        .select("key")
        .eq("key", `${key}:${student.email}`)
        .maybeSingle();
      if (already) {
        count(results, "duplicate");
        continue;
      }
      const url = await renewalLink(tenant, student, membership);
      const outcome = await emailStudent({
        student,
        studio: tenant.name,
        name: `membership${reminder}${url ? "Pay" : ""}`,
        key,
        url,
        values: (locale) => ({ name: membership.name, date: longDate(membership.paid_through, locale) }),
      });
      count(results, outcome);
    } catch (studentError) {
      console.error(`[email] reminder for membership ${membership.id} failed`, studentError);
      count(results, "failed");
    }
  }
}

async function renewalLink(tenant, student, membership) {
  try {
    const order = await createOrder({
      tenant,
      studentId: student.id,
      item: {
        kind: "membership",
        membershipTypeId: membership.membership_type_id,
        interval: membership.billing_interval,
      },
      ttlMs: 10 * DAY_MS,
    });
    return order.link_url;
  } catch (error) {
    // No connected account, or that membership isn't sold any more: they
    // pay at the studio.
    if (error instanceof OrderError) return null;
    throw error;
  }
}

export async function sendReminders() {
  if (!process.env.RESEND_API_KEY && !process.env.MAILPIT_URL) return { off: true };
  const today = dayInSv(Date.now());
  const results = {};
  await remindStudios(today, results);
  await remindStudents(today, results);
  return results;
}
