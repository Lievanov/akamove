import supabase from "./supabase";

// Punch pass QR check-in (migration 026). The QR holds
// `akamove-checkin:<code>`; the dashboard's Check-in page scans it.
export const CHECKIN_PREFIX = "akamove-checkin:";

const ERROR_MESSAGES = {
  no_active_pass: "You don't have a pass with classes left at this studio. Ask the front desk about a new one.",
  not_a_student: "This studio hasn't linked you as a student yet. Ask them to add you with your email.",
  too_many_codes: "Too many codes in a short time. Wait a few minutes and try again.",
};

export const checkinErrorMessage = (error) =>
  ERROR_MESSAGES[error?.message] ?? "We couldn't create your check-in code. Check your connection and try again.";

// { token, expires_at } — valid for 60 seconds, single use.
export async function issueCheckin(studioId) {
  const { data, error } = await supabase.rpc("issue_punch_checkin", { p_studio_id: studioId });
  if (error) throw error;
  return data[0];
}

// { status: "pending" | "scanned" | "used" | "expired", pass_name, remaining }
export async function checkinStatus(token) {
  const { data, error } = await supabase.rpc("punch_checkin_status", { p_token: token });
  if (error) throw error;
  return data;
}
