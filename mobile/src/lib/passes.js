import supabase from "./supabase";

// The signed-in student's punch passes across their studios (migration
// 025): [{ id, studio_id, studio_name, name, total_entries, used,
// remaining, price, purchased_on, expires_on, status, in_use, entries }],
// active passes first. status: "active" | "expired" | "used_up"; in_use
// marks the pass the next punch takes.
export async function fetchMyPasses() {
  const { data, error } = await supabase.rpc("my_punch_passes");
  if (error) throw error;
  return data ?? [];
}

// Labels: pass.status.<key> in i18n.
export const statusKey = (pass) =>
  pass.status === "active" ? (pass.in_use ? "in_use" : "queued") : pass.status;
