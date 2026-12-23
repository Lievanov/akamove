import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { authFile, USERS } from "./fixtures.mjs";
import { clientAs } from "./helpers.mjs";

// Admins manage events; front desk sees them and takes payments; anyone
// can see a studio's upcoming ones in the student app (migration 029).
const anon = () => createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const EVENT = { event_price: 10, date_of_event_price: 15 };

// One event of its own per test, removed afterwards.
async function withEvent(event, run) {
  const admin = await clientAs(USERS.proAdmin.email);
  const { data: [{ tenant_id }] } = await admin.from("events").select("tenant_id").limit(1);
  const { data, error } = await admin.from("events").insert({ ...EVENT, ...event, tenant_id }).select().single();
  expect(error).toBeNull();
  try {
    await run(data, admin);
  } finally {
    await admin.from("event_payment").delete().eq("event_id", data.id);
    await admin.from("events").delete().eq("id", data.id);
  }
}

test.describe("front desk", () => {
  test.use({ storageState: authFile("proStaff") });

  test("sees events and records a payment, but can't add or update one", async ({ page }) => {
    await withEvent({ event_name: "Staff View Night", event_date: "2099-03-01" }, async (event, admin) => {
      await page.goto("/dashboard");
      const nav = page.getByRole("navigation", { name: "Dashboard" });
      await nav.getByRole("link", { name: "Events" }).click();
      await expect(nav.getByText("Admin", { exact: true })).toHaveCount(0);

      const row = page.getByRole("row", { name: /Staff View Night/ });
      await expect(row).toBeVisible();
      await expect(page.getByRole("link", { name: "Add event" })).toHaveCount(0);
      await expect(row.getByRole("link", { name: /Update/ })).toHaveCount(0);
      await row.getByRole("link", { name: "Record payment" }).click();
      await expect(page).toHaveURL(new RegExp(`/dashboard/events/${event.id}/payment`));

      await page.getByLabel("Client's Name").fill("Walk In");
      await page.getByRole("button", { name: "Submit Payment" }).click();
      await expect(page).not.toHaveURL(/\/payment$/);

      const { data: paid } = await admin.from("event_payment").select("client_name, payment_amount").eq("event_id", event.id);
      expect(paid).toEqual([{ client_name: "Walk In", payment_amount: 10 }]);
    });
  });

  for (const path of ["/dashboard/events/new", "/dashboard/events/00000000-0000-0000-0000-000000000000/edit"]) {
    test(`is denied ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard\/access-denied/);
    });
  }

  test("is refused by the database too", async () => {
    await withEvent({ event_name: "Locked Night", event_date: "2099-03-02" }, async (event, admin) => {
      const staff = await clientAs(USERS.proStaff.email);
      const { error } = await staff.from("events").insert({ ...EVENT, event_name: "Nope", event_date: "2099-03-02", tenant_id: event.tenant_id });
      expect(error).not.toBeNull();
      await staff.from("events").update({ event_name: "Changed" }).eq("id", event.id);
      await staff.from("events").delete().eq("id", event.id);
      const { data } = await admin.from("events").select("event_name").eq("id", event.id).single();
      expect(data.event_name).toBe("Locked Night");
    });
  });
});

test.describe("admin", () => {
  test.use({ storageState: authFile("proAdmin") });

  test("has Events under Admin and can add one", async ({ page }) => {
    await page.goto("/dashboard/events");
    const nav = page.getByRole("navigation", { name: "Dashboard" });
    await expect(nav).toContainText(/Notes.*Admin.*Events.*Periods/);
    await page.getByRole("link", { name: "Add event" }).first().click();
    await expect(page).toHaveURL("/dashboard/events/new");
  });
});

test("the student app gets upcoming events only, with no payment data", async () => {
  await withEvent({ event_name: "Public Night", event_date: "2099-03-03" }, () =>
    withEvent({ event_name: "Old Night", event_date: "2020-03-03" }, async () => {
      const { data: [studio] } = await anon().rpc("public_studios", { p_search: "Test Pro" });
      const { data, error } = await anon().rpc("public_studio_schedule", { p_studio_id: studio.studio_id });
      expect(error).toBeNull();
      const shown = data.events.find((e) => e.name === "Public Night");
      expect(shown).toEqual({ id: expect.any(String), name: "Public Night", date: "2099-03-03", advance_price: 10, day_of_price: 15 });
      expect(data.events.map((e) => e.name)).not.toContain("Old Night");
    })
  );
});
