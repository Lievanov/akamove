import supabase from "@/lib/supabase/client";

// The route couldn't be reached at all; the UI words it (every other
// error arrives translated from the route).
export const OFFLINE = "offline";

// POSTs to one of our own API routes with the user's Supabase token.
// → { data, error, action }
export async function postJson(path, body) {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const response = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token ?? ""}`,
      },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { data: null, error: json.error ?? OFFLINE, action: json.action ?? null };
    }
    return { data: json, error: null, action: null };
  } catch (error) {
    console.error(`Error calling ${path}`, error);
    return { data: null, error: OFFLINE, action: null };
  }
}
