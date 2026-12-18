import supabase from "@/lib/supabase/client";

// Punch pass QR check-in (migration 026). The student's app shows a QR
// holding `akamove-checkin:<code>`; staff scan it here, see who it is
// (lookup) and confirm (redeem), which records the punch.

export const CHECKIN_PREFIX = "akamove-checkin:";

const CHECKIN_ERROR_MESSAGES = {
  invalid_code: "This code isn't valid for your studio. Ask the student to open Check in again.",
  code_expired: "This code has expired. Ask the student to show the new code on their screen.",
  code_used: "This code was already used — the student is checked in.",
  no_active_pass:
    "This student has no pass with entries left. Sell a new pass or extend an expired one from their page.",
  invalid_class: "That class isn't part of this studio.",
  invalid_location: "That location isn't part of this studio.",
};

const checkinErrorMessage = (error) =>
  CHECKIN_ERROR_MESSAGES[error?.message] ??
  "Couldn't check this code. Check your connection and try again.";

// The code inside a scanned QR, or null when it isn't an aka Move check-in QR.
export const parseCheckinQr = (text) =>
  text?.startsWith(CHECKIN_PREFIX) ? text.slice(CHECKIN_PREFIX.length).trim() || null : null;

// { student_id, student_name, pass_id, pass_name, total_entries, remaining, expires_on }
export const lookupCheckin = async (code) => {
  const { data, error } = await supabase.rpc("lookup_punch_checkin", { p_token: code });
  if (error) {
    console.error("Error looking up check-in code", error);
    return { checkin: null, error: checkinErrorMessage(error), code: error.message };
  }
  return { checkin: data, error: null };
};

// { student_id, student_name, pass_name, total_entries, remaining, entry_id }
export const redeemCheckin = async (code, { classId, locationId } = {}) => {
  const { data, error } = await supabase.rpc("redeem_punch_checkin", {
    p_token: code,
    p_class_id: classId || null,
    p_location_id: locationId || null,
  });
  if (error) {
    console.error("Error redeeming check-in code", error);
    return { result: null, error: checkinErrorMessage(error) };
  }
  return { result: data, error: null };
};
