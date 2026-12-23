import supabase from "@/lib/supabase/client";

// Punch pass QR check-in (migrations 026 and 033). The student's app shows a QR
// holding `ritmopass-checkin:<code>`; staff scan it here, see who it is
// (lookup) and confirm (redeem), which records the punch.

export const CHECKIN_PREFIX = "ritmopass-checkin:";

// Errors are returned as codes; the page shows them via checkin.errors.*.
// These are the RPC's own codes; anything else is "failed".
export const CHECKIN_ERROR_CODES = [
  "invalid_code",
  "code_expired",
  "code_used",
  "no_active_pass",
  "invalid_class",
  "invalid_location",
  "class_full",
  "class_cancelled",
  "not_scheduled",
  "already_checked_in",
  "booked_today",
  "pass_expires_before_class",
];

const checkinErrorCode = (error) =>
  CHECKIN_ERROR_CODES.includes(error?.message) ? error.message : "failed";

// The code inside a scanned QR, or null when it isn't an RitmoPass check-in QR.
export const parseCheckinQr = (text) =>
  text?.startsWith(CHECKIN_PREFIX) ? text.slice(CHECKIN_PREFIX.length).trim() || null : null;

// { student_id, student_name, pass_id, pass_name, total_entries, remaining,
//   expires_on, has_membership, bookings }. The pass fields are null when
// they get in with today's booking or a membership. bookings: today's spots
// still to check in, [{ id, class_id, location_id, class_time, covered_by }].
export const lookupCheckin = async (code) => {
  const { data, error } = await supabase.rpc("lookup_punch_checkin", { p_token: code });
  if (error) {
    console.error("Error looking up check-in code", error);
    return { checkin: null, error: checkinErrorCode(error) };
  }
  return { checkin: data, error: null };
};

// { student_id, student_name, pass_name, total_entries, remaining, entry_id,
//   was_booked, covered_by }
export const redeemCheckin = async (code, { classId, locationId, time } = {}) => {
  const { data, error } = await supabase.rpc("redeem_punch_checkin", {
    p_token: code,
    p_class_id: classId || null,
    p_location_id: locationId || null,
    p_class_time: time || null,
  });
  if (error) {
    console.error("Error redeeming check-in code", error);
    return { result: null, error: checkinErrorCode(error) };
  }
  return { result: data, error: null };
};
