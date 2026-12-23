import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";

export const getScheduleByPeriod = async (periodId) => {
  try {
    const { data, error } = await supabase
      .from("period_location_class")
      .select("*")
      .eq("period_id", periodId)
      .eq("tenant_id", getActiveTenantId())
      .order("location_id")
      .order("sort_order");
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error retrieving schedule by period from database");
    return [];
  }
};

// Saves a period's schedule, and its details when given, all or nothing
// (migration 033). → { error, lost }: error is null, "has_bookings" or
// "failed". has_bookings: nothing was saved, because `lost` ([{ class_id,
// day, class_time, booked }]) would no longer exist. `release` saves it
// anyway: those bookings are cancelled and everyone gets their class back.
export const savePeriodSchedule = async (periodId, slots, { details = null, release = false } = {}) => {
  const { error } = await supabase.rpc("save_period_schedule", {
    p_period_id: periodId,
    p_slots: slots,
    p_details: details,
    p_release: release,
  });
  if (!error) return { error: null };
  if (error.message === "slots_have_bookings") {
    return { error: "has_bookings", lost: JSON.parse(error.details) };
  }
  console.error("Error saving the schedule of a period", error);
  return { error: "failed" };
};
