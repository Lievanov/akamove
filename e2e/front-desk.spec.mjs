import { test, expect } from "@playwright/test";
import { adminClient, login, makeStudio, makeUser } from "./helpers.mjs";
import { authFile } from "./fixtures.mjs";
import { classLabel, tidyClassInfo } from "../lib/classLabel.js";
import { safeReturnPath, withFlash } from "../lib/returnTo.js";

// The front desk's day: check in by name, take a payment from anywhere,
// see who hasn't renewed and what came in today.
const TIMEZONE = "America/El_Salvador";
const iso = (days = 0) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
};

const insert = async (table, rows) => {
  const { data, error } = await adminClient().from(table).insert(rows).select();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
};

// A studio with its own staff, two periods and one student per case.
async function makeDesk() {
  const tenant_id = await makeStudio("Front Desk Studio");
  const staff = await makeUser("desk-staff");
  await insert("user_tenant", { user_id: staff.id, tenant_id, role: "staff" });
  await insert("settings", { tenant_id, key: "timezone", value: TIMEZONE });
  const [type] = await insert("class_type", { tenant_id, name: "Yoga" });
  const [cls] = await insert("class", { tenant_id, name: "Yoga 1", level: 1, order: 0, class_type: type.id });
  const period = (name, start, end) => ({
    tenant_id, name, start_date: iso(start), end_date: iso(end), prices: [40],
  });
  const [before] = await insert("period", period("Last month", -40, -11));
  const [now] = await insert("period", period("This month", -10, 20));

  const names = ["Renewed", "Lapsed", "Switched", "Dropin", "Inactive", "Low", "Expiring", "Ended", "Healthy", "Newcomer"];
  const rows = await insert("student", names.map((first_name) => ({
    tenant_id, first_name, last_name: "Case", is_active: first_name !== "Inactive", phone: "70001234",
  })));
  const id = Object.fromEntries(rows.map((r) => [r.first_name, r.id]));

  const paid = (name, period_id, extra = {}) => ({
    tenant_id, student_id: id[name], period_id, classes: [cls.id], payment_amount: 40,
    payment_method: "Cash", is_dropout: false, created_at: `${iso(-5)}T18:00:00Z`, ...extra,
  });
  await insert("payment", [
    paid("Renewed", before.id), paid("Renewed", now.id),
    paid("Lapsed", before.id),
    paid("Switched", before.id), paid("Switched", now.id, { is_dropout: true }),
    paid("Dropin", before.id, { is_dropout: true }),
    paid("Inactive", before.id),
    paid("Healthy", before.id),
  ]);

  const pass = (name, total_entries, expires_on) => ({
    tenant_id, student_id: id[name], name: "Pack", total_entries, price: 50, payment_method: "Card",
    purchased_on: iso(-20), expires_on,
  });
  await insert("punch_pass", [
    pass("Low", 2, null), pass("Expiring", 10, iso(3)), pass("Ended", 10, iso(-4)), pass("Healthy", 10, iso(60)),
  ]);
  return { tenant_id, staff, id, cls, now };
}

const personCard = (page, name) => page.getByRole("region", { name });
const payForYoga = async (page) => {
  await page.getByRole("button", { name: "Select Classes" }).click();
  await page.getByRole("option", { name: "Yoga 1" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Submit Payment" }).click();
};
const find = async (page, name) => {
  await page.getByLabel("Find a student").fill(name);
  await page.getByRole("button", { name: new RegExp(name) }).click();
};

test("the To renew list names who to talk to, and why", async ({ page }) => {
  const desk = await makeDesk();
  await login(page, desk.staff.email);
  await page.goto("/dashboard/students/renewals");

  const row = (name) => page.getByRole("row", { name: new RegExp(`${name} Case`) });
  await expect(row("Lapsed")).toContainText("Not renewed");
  // Used to pay the period, now only a single class.
  await expect(row("Switched")).toContainText("Not renewed");
  await expect(row("Low")).toContainText("2 entries left");
  await expect(row("Expiring")).toContainText("Pass expires");
  await expect(row("Ended")).toContainText("Pass ended");
  for (const name of ["Renewed", "Dropin", "Inactive", "Healthy", "Newcomer"]) {
    await expect(row(name)).toHaveCount(0);
  }

  // Paying from the list comes back to it, without that student.
  await row("Lapsed").getByRole("link", { name: "Record payment" }).click();
  await expect(page).toHaveURL(/\/dashboard\/payments\//);
  await payForYoga(page);
  await expect(page).toHaveURL("/dashboard/students/renewals");
  await expect(row("Switched")).toBeVisible();
  await expect(row("Lapsed")).toHaveCount(0);
});

test("check in by name: use an entry, with a warning the second time", async ({ page }) => {
  const desk = await makeDesk();
  await login(page, desk.staff.email);
  await page.goto("/dashboard/check-in");

  await find(page, "Healthy Case");
  const card = personCard(page, "Healthy Case");
  await expect(card).toContainText("Pack · 10 of 10 left");
  await expect(card).toContainText("Active pass");
  await card.getByRole("button", { name: "Use 1 entry" }).click();
  await expect(page.getByText("is checked in — 9 of 10 classes left on Pack.")).toBeVisible();
  await expect(card).toHaveCount(0);

  await find(page, "Healthy Case");
  await expect(card).toContainText("They already used an entry today");
  await expect(card).toContainText("Pack · 9 of 10 left");
});

test("check in by name: period students, and selling a pass on the spot", async ({ page }) => {
  const desk = await makeDesk();
  await login(page, desk.staff.email);
  await page.goto("/dashboard/check-in");

  await find(page, "Renewed Case");
  const paid = personCard(page, "Renewed Case");
  await expect(paid).toContainText("Paid up");
  await expect(paid).toContainText("This month · Yoga 1");
  await expect(paid.getByRole("button", { name: "Use 1 entry" })).toHaveCount(0);

  await find(page, "Switched Case");
  const single = personCard(page, "Switched Case");
  await expect(single).toContainText("Single class");
  await expect(single).toContainText("No payment for This month");

  await find(page, "Newcomer Case");
  const card = personCard(page, "Newcomer Case");
  await expect(card).toContainText("No payment");
  await card.getByRole("link", { name: "Sell pass" }).click();
  await page.getByLabel("Name").fill("Desk pack");
  await page.getByLabel(/Entries|entries/).first().fill("5");
  await page.getByLabel(/Price/).first().fill("30");
  await page.getByRole("button", { name: "Sell pass" }).click();

  // Back at Check-in with the same student, ready to use the new pass.
  await expect(page).toHaveURL("/dashboard/check-in");
  await expect(card).toContainText("Desk pack · 5 of 5 left");
});

test("record a payment from Payments and see it in today's total", async ({ page }) => {
  const desk = await makeDesk();
  await login(page, desk.staff.email);
  await expect(page.getByText("No payments recorded today.")).toBeVisible();

  await page.goto("/dashboard/payments");
  await page.getByRole("button", { name: "Record payment" }).click();
  await page.getByLabel("Who is paying?").fill("newcomer case");
  await page.getByRole("button", { name: /Newcomer Case/ }).click();
  await expect(page.getByRole("heading", { name: /Newcomer Case/ })).toBeVisible();

  await payForYoga(page);
  await expect(page).toHaveURL("/dashboard/payments");
  await expect(page.getByRole("row", { name: /Newcomer Case/ })).toContainText("$40.00");

  // Yesterday's payment must not count.
  await insert("payment", {
    tenant_id: desk.tenant_id, student_id: desk.id.Low, period_id: desk.now.id, classes: [desk.cls.id],
    payment_amount: 99, payment_method: "Cash", created_at: `${iso(-1)}T18:00:00Z`,
  });
  await insert("punch_pass", {
    tenant_id: desk.tenant_id, student_id: desk.id.Low, name: "Pack", total_entries: 5, price: 25,
    payment_method: "Cash", purchased_on: iso(),
  });
  // Private lessons count in their method too.
  const [teacher] = await insert("instructors", { tenant_id: desk.tenant_id, name: "Teacher" });
  await insert("private_lessons", {
    tenant_id: desk.tenant_id, student_id: desk.id.Low, instructor_id: teacher.id, lessons_purchased: 4,
    amount: 100, payment_method: "Cash", date_purchased: iso(),
  });

  // An event paid in cash, recorded through the form.
  const [event] = await insert("events", {
    tenant_id: desk.tenant_id, event_name: "Desk Party", event_date: iso(5), event_price: 12, date_of_event_price: 15,
  });
  await page.goto(`/dashboard/events/${event.id}/payment`);
  await page.getByLabel("Client's Name").fill("Walk In");
  await page.getByLabel("Payment Method").click();
  await page.getByRole("option", { name: "Cash" }).click();
  await page.getByRole("button", { name: "Submit Payment" }).click();
  await expect(page).toHaveURL("/dashboard/events");
  await page.goto(`/dashboard/events/${event.id}`);
  await expect(page.getByRole("row", { name: /Walk In/ })).toContainText("Cash");

  await page.goto("/dashboard");
  const takings = page.getByRole("region", { name: "Taken in today" });
  await expect(takings).toContainText("Card$40.00");
  await expect(takings).toContainText("Cash$137.00");
  await expect(takings).toContainText("Total$177.00");
});

test.describe("menu", () => {
  test.use({ storageState: authFile("proAdmin") });

  test("Instructors and Locations live in Settings; Today's count opens the names", async ({ page }) => {
    await page.goto("/dashboard/locations");
    const menu = page.getByRole("navigation", { name: "Dashboard" });
    await expect(menu.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "Instructors" })).toHaveCount(0);
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Instructors" }).click();
    await expect(page).toHaveURL("/dashboard/instructors");

    await page.goto("/dashboard");
    await page.getByRole("link", { name: /Non-active/ }).click();
    await expect(page).toHaveURL("/dashboard/students?enrolled=no");
    await expect(page.getByRole("row", { name: /Eva Inactive/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Ana Lopez/ })).toHaveCount(0);
    await page.getByRole("button", { name: /Not enrolled this period/ }).click();
    await expect(page.getByRole("row", { name: /Ana Lopez/ })).toBeVisible();
  });
});

test("class names don't repeat themselves", () => {
  expect(classLabel({ type: "Salsa", name: "Salsa 1", level: 1 })).toBe("Salsa 1");
  expect(classLabel({ type: "Salsa", name: "Beginner", level: 2 })).toBe("Salsa Beginner 2");
  expect(classLabel({ type: "Yoga", name: "Yoga", level: 1 })).toBe("Yoga 1");
  expect(classLabel({ name: "Grupo 11", level: 1 })).toBe("Grupo 11 1");
  expect(tidyClassInfo("Salsa 1 1")).toBe("Salsa 1");
  expect(tidyClassInfo("Salsa 11 1")).toBe("Salsa 11 1");
});

test("returnTo only leads to the dashboard", () => {
  expect(safeReturnPath("/dashboard/check-in?student=1")).toBe("/dashboard/check-in?student=1");
  for (const bad of ["https://evil.test", "//evil.test/dashboard", "/\\evil.test", "/dashboard/../login", "/dashboardx", "", null]) {
    expect(safeReturnPath(bad)).toBeNull();
  }
  expect(withFlash("/dashboard/check-in?student=1", "Done")).toBe("/dashboard/check-in?student=1&text=Done&severity=success");
});
