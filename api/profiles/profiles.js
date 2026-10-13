import supabase from "@/lib/supabase/client";
import { acceptPendingInvites } from "@/api/tenant/tenant";

export const getProfileRole = async (userId) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();
    if (error) throw error;
    return data?.role ?? null;
  } catch (error) {
    console.error("Error retrieving profile role", error);
    return null;
  }
};

// Students use the mobile app only. One who has since been invited as
// staff stops being a student once the invite is accepted (migration 023).
export const isStudentOnly = async (userId) => {
  if ((await getProfileRole(userId)) !== "student") return false;
  const attached = await acceptPendingInvites();
  return attached.length === 0;
};

// Ids of the dashboard page tours this user has finished or skipped
// (migration 012). Returns null when it can't be read, so callers can
// tell "never seen anything" apart from "don't know".
export const getToursSeen = async (userId) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("tours_seen")
      .eq("id", userId)
      .single();
    if (error) throw error;
    return Array.isArray(data?.tours_seen) ? data.tours_seen : [];
  } catch (error) {
    console.error("Error retrieving tours seen", error);
    return null;
  }
};

export const saveToursSeen = async (userId, toursSeen) => {
  try {
    const { error } = await supabase
      .from("profiles")
      .update({ tours_seen: toursSeen })
      .eq("id", userId);
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("Error saving tours seen", error);
    return false;
  }
};
