import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";

// Students' memberships (sv studios, migration 031): prepaid by month or
// year. Nothing is charged by itself; each payment moves paid_through (the
// last day covered). Not to be confused with the studio's own RitmoPass
// membership (api/billing/).

// Days a student keeps their membership after paid_through, to renew
// without losing their place. The same 10 as extend_membership().
export const MEMBERSHIP_GRACE_DAYS = 10;
// "Ends soon": the same 5 days as the reminder email.
const ENDING_DAYS = 5;

const addDays = (isoDate, days) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// → "active" | "ending" | "grace" | "ended". `today`: YYYY-MM-DD in the
// studio's timezone. A cancelled one has no grace.
export const membershipStatus = (membership, today) => {
  if (membership.paid_through >= today) {
    return membership.paid_through <= addDays(today, ENDING_DAYS) ? "ending" : "active";
  }
  const graceEnds = addDays(membership.paid_through, MEMBERSHIP_GRACE_DAYS);
  return !membership.cancelled_at && graceEnds >= today ? "grace" : "ended";
};

export const isMembershipUsable = (membership, today) =>
  !!membership && membershipStatus(membership, today) !== "ended";

// → rows | undefined
export async function getMembershipTypes() {
  const { data, error } = await supabase
    .from("membership_type")
    .select("*")
    .eq("tenant_id", getActiveTenantId())
    .order("created_at");
  if (error) {
    console.error("Error loading membership types", error);
    return undefined;
  }
  return data;
}

export async function saveMembershipType({ id, ...values }) {
  const query = id
    ? supabase.from("membership_type").update(values).eq("id", id).eq("tenant_id", getActiveTenantId())
    : supabase.from("membership_type").insert({ ...values, tenant_id: getActiveTenantId() });
  const { error } = await query;
  if (error) console.error("Error saving a membership type", error);
  return !error;
}

// Students already on it keep their membership (it has its own copy of the name).
export async function deleteMembershipType(id) {
  const { error } = await supabase
    .from("membership_type")
    .delete()
    .eq("id", id)
    .eq("tenant_id", getActiveTenantId());
  if (error) console.error("Error deleting a membership type", error);
  return !error;
}

// Everyone with a membership, the ones ending first on top.
// → { rows, count } | undefined
export async function getMemberships(from, to) {
  try {
    const { data, count, error } = await supabase
      .from("student_membership")
      .select("*, student:student_id(first_name, last_name, phone)", { count: "exact" })
      .eq("tenant_id", getActiveTenantId())
      .order("paid_through", { ascending: false })
      .order("id")
      .range(from, to);
    if (error) throw error;
    return { rows: data, count };
  } catch (error) {
    console.error("Error loading memberships", error);
    return undefined;
  }
}

// → the student's membership with its `payments` (newest first), null
// when they have none, undefined on failure.
export async function getStudentMembership(studentId) {
  const { data, error } = await supabase
    .from("student_membership")
    .select("*, payments:membership_payment(*)")
    .eq("tenant_id", getActiveTenantId())
    .eq("student_id", studentId)
    .order("covers_to", { referencedTable: "membership_payment", ascending: false })
    .maybeSingle();
  if (error) {
    console.error("Error loading a student's membership", error);
    return undefined;
  }
  return data;
}

// Errors are the RPC's codes: messages memberships.errors.*.
const RPC_ERRORS = [
  "student_not_found",
  "invalid_membership",
  "invalid_amount",
  "membership_not_found",
  "payment_not_found",
  "not_undoable",
  "studio_read_only",
];

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (!error) return { data, error: null };
  console.error(`Error calling ${name}`, error);
  return { data: null, error: RPC_ERRORS.includes(error.message) ? error.message : "generic" };
}

export const recordMembershipPayment = ({ studentId, typeId, interval, amount, method }) =>
  rpc("record_membership_payment", {
    p_student_id: studentId,
    p_type_id: typeId,
    p_interval: interval,
    p_amount: amount,
    p_method: method,
  });

export const setMembershipCancelled = (membershipId, cancelled) =>
  rpc("set_membership_cancelled", { p_membership_id: membershipId, p_cancelled: cancelled });

export const undoMembershipPayment = (paymentId) =>
  rpc("undo_membership_payment", { p_payment_id: paymentId });

// Revenue of the memberships paid between two dates (inclusive).
export async function getMembershipRevenueInRange(startDate, endDate) {
  const { data, error } = await supabase
    .from("membership_payment")
    .select("amount")
    .eq("tenant_id", getActiveTenantId())
    .gte("paid_on", startDate)
    .lte("paid_on", endDate);
  if (error) {
    console.error("Error loading membership revenue", error);
    return 0;
  }
  return data.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
}
