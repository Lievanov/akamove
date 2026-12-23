import supabase from "./supabase";

// Public studio data (migration 024) — works signed in or out.

export async function fetchStudios(search) {
  const { data, error } = await supabase.rpc("public_studios", { p_search: search?.trim() || null });
  if (error) throw error;
  return data ?? [];
}

// { studio, locations, periods: [{ name, start_date, end_date, prices, slots }],
// events: [{ name, date, advance_price, day_of_price }] },
// or null when the studio has no current schedule.
export async function fetchSchedule(studioId) {
  const { data, error } = await supabase.rpc("public_studio_schedule", { p_studio_id: studioId });
  if (error) throw error;
  return data;
}
