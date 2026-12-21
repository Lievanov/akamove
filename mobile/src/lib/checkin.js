import supabase from "./supabase";

// Punch pass QR check-in (migration 026). The QR holds
// `ritmopass-checkin:<code>`; the dashboard's Check-in page scans it.
export const CHECKIN_PREFIX = "ritmopass-checkin:";

const KNOWN_ERRORS = ["no_active_pass", "not_a_student", "too_many_codes"];

// The message key (checkin.errors.*) for an issue_punch_checkin error.
export const checkinErrorKey = (error) =>
  `checkin.errors.${KNOWN_ERRORS.includes(error?.message) ? error.message : "fallback"}`;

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
