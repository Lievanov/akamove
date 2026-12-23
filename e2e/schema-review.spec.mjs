import { test, expect } from "@playwright/test";
import { adminClient, clientAs, login, makeStudio, makeUser } from "./helpers.mjs";

// Migration 032: lists show one studio at a time, classes with history are
// archived, and a studio can be deleted.
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const insert = async (table, row) => {
  const { data, error } = await adminClient().from(table).insert(row).select().single();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
};

// A studio with one class on this period's schedule and one student who
// paid for it twice.
async function makeSmallStudio(name, userId, role = "admin") {
  const tenant_id = await makeStudio(name);
  await insert("user_tenant", { user_id: userId, tenant_id, role });
  const type = await insert("class_type", { tenant_id, name: "Salsa" });
  const cls = (level) => insert("class", { tenant_id, name: "Salsa", level, order: level, class_type: type.id });
  const [used, unused] = [await cls(1), await cls(2)];
  const location = await insert("location", { tenant_id, name: "Main", address: "1 Street" });
  const period = await insert("period", { tenant_id, name: `${name} now`, start_date: day(-5), end_date: day(20), prices: [40] });
  const old = await insert("period", {
    tenant_id, name: `${name} before`, start_date: day(-40), end_date: day(-10), prices: [40], created_at: `${day(-40)}T00:00:00Z`,
  });
  for (const p of [period, old]) {
    await insert("period_location_class", {
      tenant_id, period_id: p.id, location_id: location.id, class_id: used.id, day_of_week: "Monday", class_time: "18:00",
    });
  }
  const paid = await insert("student", { tenant_id, first_name: "Paid", last_name: name });
  await insert("student", { tenant_id, first_name: "Unpaid", last_name: name });
  for (let i = 0; i < 2; i++) {
    await insert("payment", {
      tenant_id, student_id: paid.id, period_id: period.id, classes: [used.id], payment_amount: 40, payment_method: "Cash",
    });
  }
  return { tenant_id, used, unused, period, old, paid, type };
}

test("someone in two studios sees one studio at a time", async ({ page }) => {
  const user = await makeUser("two-studios");
  await makeSmallStudio("Alfa", user.id);
  // Newer periods than Alfa's: they used to be taken as Alfa's latest.
  await makeSmallStudio("Beta", user.id);
  // And a student somewhere else.
  const gamma = await makeStudio("Gamma");
  await insert("student", { tenant_id: gamma, first_name: "Myself", last_name: "Gamma", profile_id: user.id });

  await login(page, user.email);
  const switcher = page.getByRole("combobox", { name: "Studio" });
  const onlyShows = async (own, other) => {
    await page.goto("/dashboard/students");
    await expect(switcher).toHaveText(own);
    await expect(page.getByRole("row", { name: new RegExp(`\\bPaid ${own}`) })).toContainText("Salsa 1");
    await expect(page.getByRole("row", { name: new RegExp(`\\bUnpaid ${own}`) })).toBeVisible();
    await expect(page.getByText(`Paid ${other}`)).toHaveCount(0);
    await expect(page.getByText("Myself Gamma")).toHaveCount(0);

    await page.goto("/dashboard/payments");
    await expect(page.getByRole("row", { name: new RegExp(`Paid ${own}`) })).toHaveCount(2);
    await expect(page.getByText(`Paid ${other}`)).toHaveCount(0);
  };

  await expect(switcher).toHaveText(/Alfa|Beta/);
  const first = (await switcher.textContent()).trim();
  const second = first === "Alfa" ? "Beta" : "Alfa";
  await onlyShows(first, second);
  await switcher.click();
  await page.getByRole("option", { name: second }).click();
  await expect(switcher).toHaveText(second);
  await onlyShows(second, first);
});

test("a class with payments is archived; one without is deleted", async ({ page }) => {
  const user = await makeUser("archive");
  const studio = await makeSmallStudio("Archivo", user.id);
  const db = adminClient();

  // Not even the server can delete it directly.
  expect((await db.from("class").delete().eq("id", studio.used.id)).error?.message).toBe("class_has_history");

  await login(page, user.email);
  await page.goto("/dashboard/classes/update");
  await page.getByLabel("Class type").click();
  await page.getByRole("option", { name: "Salsa" }).click();
  await page.getByRole("button", { name: "Remove Salsa 1", exact: true }).click();
  await page.getByRole("button", { name: "Remove Salsa 2", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("1 level with payments or attendance was archived", { exact: false })).toBeVisible();

  const { data: left } = await db.from("class").select("id, archived_at").eq("tenant_id", studio.tenant_id);
  expect(left).toHaveLength(1);
  expect(left[0].id).toBe(studio.used.id);
  expect(left[0].archived_at).not.toBeNull();

  // Off this period's schedule, still on the past one.
  const { data: slots } = await db.from("period_location_class").select("period_id").eq("class_id", studio.used.id);
  expect(slots.map((s) => s.period_id)).toEqual([studio.old.id]);

  // Old payments keep its name; new ones can't pick it.
  await page.goto(`/dashboard/payments/${studio.paid.id}`);
  await expect(page.getByText("Salsa 1").first()).toBeVisible();
  await page.getByRole("button", { name: "Select Classes" }).click();
  await expect(page.getByRole("option", { name: /Salsa/ })).toHaveCount(0);
});

test("only the studio's members can remove its classes", async () => {
  const owner = await makeUser("class-owner");
  const stranger = await makeUser("class-stranger");
  const studio = await makeSmallStudio("Cerrado", owner.id);
  const { error } = await (await clientAs(stranger.email)).rpc("remove_class", { p_class_id: studio.unused.id });
  expect(error?.message).toBe("class_not_found");
});

test("credit keeps its cents, and deleting a studio deletes its data", async () => {
  const owner = await makeUser("studio-delete");
  const studio = await makeSmallStudio("Adios", owner.id);
  const db = adminClient();
  const { data } = await db.from("student").update({ credit: 49.99 }).eq("id", studio.paid.id).select("credit").single();
  expect(data.credit).toBe(49.99);

  expect((await db.from("tenant").delete().eq("id", studio.tenant_id)).error).toBeNull();
  for (const table of ["student", "payment", "class", "period"]) {
    const { count } = await db.from(table).select("id", { count: "exact", head: true }).eq("tenant_id", studio.tenant_id);
    expect(count, table).toBe(0);
  }
});
