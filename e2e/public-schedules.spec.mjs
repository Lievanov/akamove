import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

// Public studio directory + schedules for the mobile app (migration 024):
// callable signed out, only schedule data, only studios with a schedule.
const SUPABASE_URL = "http://127.0.0.1:54321";
const anon = () => createClient(SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const admin = () => createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

test.describe("public schedules", () => {
  test("anyone can list studios that have a schedule", async () => {
    const { data, error } = await anon().rpc("public_studios");
    expect(error).toBeNull();
    expect(data.map((s) => s.name)).toEqual(expect.arrayContaining(["Test Pro Studio", "Other Studio"]));
    expect(Object.keys(data[0]).sort()).toEqual(["locations", "name", "period_end", "period_name", "period_start", "studio_id"]);
  });

  test("search matches studio and location names, and treats % as text", async () => {
    const { data: byName } = await anon().rpc("public_studios", { p_search: "other" });
    expect(byName.map((s) => s.name)).toEqual(["Other Studio"]);

    const { data: byLocation } = await anon().rpc("public_studios", { p_search: "Northside" });
    expect(byLocation.length).toBeGreaterThan(1);

    const { data: wildcard } = await anon().rpc("public_studios", { p_search: "%" });
    expect(wildcard).toEqual([]);
  });

  test("a studio without a current schedule isn't listed", async () => {
    const { data: studio } = await admin().from("tenant").insert({ name: "Empty Public Studio", plan: "studio" }).select("id").single();
    const { data: list } = await anon().rpc("public_studios", { p_search: "Empty Public" });
    expect(list).toEqual([]);
    const { data: schedule } = await anon().rpc("public_studio_schedule", { p_studio_id: studio.id });
    expect(schedule).toBeNull();
  });

  test("a schedule has classes, locations and prices, and nothing private", async () => {
    const { data: [studio] } = await anon().rpc("public_studios", { p_search: "Test Pro" });
    const { data, error } = await anon().rpc("public_studio_schedule", { p_studio_id: studio.studio_id });
    expect(error).toBeNull();
    expect(data.studio.name).toBe("Test Pro Studio");
    expect(data.locations.length).toBeGreaterThan(0);
    const [period] = data.periods;
    expect(period.prices.length).toBeGreaterThan(0);
    expect(period.slots[0]).toMatchObject({ day_of_week: expect.any(String), class_time: expect.stringMatching(/^\d\d:\d\d$/), class_name: expect.any(String) });

    const text = JSON.stringify(data);
    for (const field of ["email", "phone", "student", "payment", "tenant_id", "notes", "capacity"]) {
      expect(text).not.toContain(field);
    }
  });

  test("the helper functions aren't callable directly", async () => {
    const { data: [studio] } = await anon().rpc("public_studios");
    for (const fn of ["studio_today", "public_periods"]) {
      const { error } = await anon().rpc(fn, { p_tenant_id: studio.studio_id });
      expect(error, fn).not.toBeNull();
    }
  });
});
