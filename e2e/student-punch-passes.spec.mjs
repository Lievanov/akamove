import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { adminClient, clientAs, makeStudent, makeStudio, makeUser } from "./helpers.mjs";

// Student app: my_punch_passes() (migration 025) — the student's own
// passes with status and punches, and no staff-only fields.
const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);

async function sellPass(tenantId, studentId, { name, total = 5, purchased = -10, expires = null, punches = 0 }) {
  const { data: pass, error } = await adminClient()
    .from("punch_pass")
    .insert({
      tenant_id: tenantId,
      student_id: studentId,
      name,
      total_entries: total,
      price: 50,
      payment_method: "Cash",
      notes: "Staff-only note",
      purchased_on: iso(purchased),
      expires_on: expires === null ? null : iso(expires),
    })
    .select("id")
    .single();
  if (error) throw error;
  if (punches) {
    await adminClient()
      .from("punch_pass_entry")
      .insert(Array.from({ length: punches }, () => ({ tenant_id: tenantId, punch_pass_id: pass.id, notes: "Staff-only note" })));
  }
  return pass.id;
}

test.describe("student punch passes", () => {
  test("a student sees their own passes with status, balance and punches", async () => {
    const user = await makeUser("pass-student");
    const studio = await makeStudio("Pass Studio");
    const me = await makeStudent(studio, user.email);
    const someoneElse = await makeStudent(studio, "someone-else-pass@akamove.test", "Other");

    const inUse = await sellPass(studio, me, { name: "Older pass", purchased: -20, punches: 2 });
    const queued = await sellPass(studio, me, { name: "Newer pass", purchased: -5 });
    // -2, not -1: dates here are UTC, the studio's "today" is in its own
    // timezone, so "yesterday" in UTC can still be today for the studio.
    const expired = await sellPass(studio, me, { name: "Expired pass", purchased: -60, expires: -2, punches: 1 });
    const usedUp = await sellPass(studio, me, { name: "Used pass", total: 2, purchased: -90, punches: 2 });
    await sellPass(studio, someoneElse, { name: "Not mine" });

    const client = await clientAs(user.email);
    await client.rpc("link_student_account");
    const { data, error } = await client.rpc("my_punch_passes");
    expect(error).toBeNull();

    const byId = Object.fromEntries(data.map((p) => [p.id, p]));
    expect(Object.keys(byId).sort()).toEqual([inUse, queued, expired, usedUp].sort());
    expect(byId[inUse]).toMatchObject({ status: "active", in_use: true, used: 2, remaining: 3, studio_name: "Pass Studio" });
    expect(byId[queued]).toMatchObject({ status: "active", in_use: false, remaining: 5 });
    expect(byId[expired]).toMatchObject({ status: "expired", in_use: false, remaining: 4 });
    expect(byId[usedUp]).toMatchObject({ status: "used_up", remaining: 0 });
    expect(byId[inUse].entries).toHaveLength(2);

    // Active passes first, the one in use before the queued one.
    expect(data.slice(0, 2).map((p) => p.status)).toEqual(["active", "active"]);

    const text = JSON.stringify(data);
    for (const field of ["notes", "Staff-only", "payment_method", "created_by", "recorded_by"]) {
      expect(text).not.toContain(field);
    }
  });

  test("an account with no linked student record gets no passes", async () => {
    const user = await makeUser("no-pass");
    const client = await clientAs(user.email);
    const { data } = await client.rpc("my_punch_passes");
    expect(data).toEqual([]);
  });

  test("signed out, it can't be called", async () => {
    const anon = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { error } = await anon.rpc("my_punch_passes");
    expect(error).not.toBeNull();
  });
});
