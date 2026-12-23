import { test, expect } from "@playwright/test";
import { adminClient, clientAs, login, makeStudio, makeUser } from "./helpers.mjs";

// Limited classes and booking (migration 033, backlog 010): a maximum per
// date, the pass charged when booking, cancelling, check-in, and schedules
// that can't lose a booked date by accident.
const TIMEZONE = "America/El_Salvador"; // UTC-6 all year
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date());
const iso = (days = 0) =>
  new Date(Date.parse(`${today()}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = (day) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${day}T00:00:00Z`));
const at = (day, time) => new Date(`${day}T${time}:00-06:00`).toISOString();

const insert = async (table, rows) => {
  const { data, error } = await adminClient().from(table).insert(rows).select();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
};

// A studio with a class of `capacity` spots today at 23:59 (never over
// during the test) and in 3 days at 18:00, and an open class with no limit.
async function makeReformer({ capacity = 2, market = "sv" } = {}) {
  // The public directory lists the first 50 by name: Z leaves the seeded
  // studios on it for public-schedules.spec.
  const tenant_id = await makeStudio("Zona Reformer", { market });
  const [admin, staff] = [await makeUser("booking-admin"), await makeUser("booking-staff")];
  await insert("user_tenant", [
    { user_id: admin.id, tenant_id, role: "admin" },
    { user_id: staff.id, tenant_id, role: "staff" },
  ]);
  await adminClient().from("profiles").update({ locale: "en" }).in("id", [admin.id, staff.id]);
  await adminClient().from("settings").upsert({ tenant_id, key: "timezone", value: TIMEZONE }, { onConflict: "tenant_id,key" });
  const [type] = await insert("class_type", { tenant_id, name: "Pilates" });
  const [cls] = await insert("class", { tenant_id, name: "Reformer", level: 1, order: 1, class_type: type.id, capacity });
  const [open] = await insert("class", { tenant_id, name: "Mat", level: 1, order: 2, class_type: type.id });
  const [location] = await insert("location", { tenant_id, name: "Main", address: "1 Street" });
  const [period] = await insert("period", { tenant_id, name: "Now", start_date: iso(-5), end_date: iso(20), prices: [40] });
  const slot = (day, class_time, class_id = cls.id) => ({
    location_id: location.id, class_id, day_of_week: weekday(day), class_time, sort_order: 0,
  });
  const slots = [slot(iso(), "23:59"), slot(iso(3), "18:00"), slot(iso(), "23:58", open.id)];
  await insert("period_location_class", slots.map((s) => ({ ...s, tenant_id, period_id: period.id })));
  const students = await insert("student", ["Ana", "Beto", "Carla"].map((first_name) => ({
    tenant_id, first_name, last_name: "Booker", is_active: true,
  })));
  const [ana, beto, carla] = students;
  return {
    tenant_id, admin, staff, cls, open, location, period, slots, ana, beto, carla,
    soon: at(iso(), "23:59"), later: at(iso(3), "18:00"),
  };
}

const sellPass = async (studio, student, extra = {}) =>
  (await insert("punch_pass", {
    tenant_id: studio.tenant_id, student_id: student.id, name: "Pack", total_entries: 5, price: 50,
    payment_method: "Cash", purchased_on: iso(-10), ...extra,
  }))[0];
const entriesOf = async (pass) =>
  (await adminClient().from("punch_pass_entry").select("id, used_at").eq("punch_pass_id", pass.id)).data;
const bookingOf = async (id) => (await adminClient().from("class_booking").select("*").eq("id", id).single()).data;
const book = (client, studio, student, starts_at = studio.later, cover = null) =>
  client.rpc("book_class", {
    p_student_id: student.id, p_class_id: studio.cls.id, p_location_id: studio.location.id,
    p_starts_at: starts_at, p_cover: cover,
  });

test.describe("booking rules", () => {
  test("booking uses the pass right away; cancelling in time gives it back", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const pass = await sellPass(s, s.ana);

    const { data: booking, error } = await book(staff, s, s.ana);
    expect(error).toBeNull();
    expect(booking).toMatchObject({ status: "booked", covered_by: "pass" });
    const [entry] = await entriesOf(pass);
    expect(new Date(entry.used_at).toISOString()).toBe(s.later);
    expect((await book(staff, s, s.ana)).error.message).toBe("already_booked");

    const { data: status } = await staff.rpc("cancel_booking", { p_booking_id: booking.id });
    expect(status).toBe("cancelled");
    expect(await entriesOf(pass)).toHaveLength(0);
    expect((await book(staff, s, s.ana)).error).toBeNull();
  });

  test("cancelling late keeps the class used, unless staff give it back", async () => {
    const s = await makeReformer();
    // Every date is late with this many hours.
    await insert("settings", { tenant_id: s.tenant_id, key: "booking_rules", value: { cancel_hours: 24 * 5 } });
    const staff = await clientAs(s.staff.email);
    const pass = await sellPass(s, s.ana);
    const { data: first } = await book(staff, s, s.ana);
    expect((await staff.rpc("cancel_booking", { p_booking_id: first.id })).data).toBe("late_cancelled");
    expect(await entriesOf(pass)).toHaveLength(1);
    const { data: second } = await book(staff, s, s.ana);
    expect((await staff.rpc("cancel_booking", { p_booking_id: second.id, p_refund: true })).data).toBe("cancelled");
    expect(await entriesOf(pass)).toHaveLength(1);
  });

  test("two people booking the last spot at once: only one gets it", async () => {
    const s = await makeReformer({ capacity: 1 });
    const [one, two] = [await clientAs(s.staff.email), await clientAs(s.admin.email)];
    const passes = [await sellPass(s, s.ana), await sellPass(s, s.beto)];
    const results = await Promise.all([book(one, s, s.ana), book(two, s, s.beto)]);
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.find((r) => r.error).error.message).toBe("class_full");
    // The one who didn't get in wasn't charged.
    const used = await Promise.all(passes.map(entriesOf));
    expect(used.flat()).toHaveLength(1);

    // An admin raises the maximum, also for dates already booked. Staff can't.
    expect((await one.from("class").update({ capacity: 2 }).eq("id", s.cls.id)).error.message).toBe("capacity_admin_only");
    expect((await two.from("class").update({ capacity: 2 }).eq("id", s.cls.id)).error).toBeNull();
    const loser = results[0].error ? s.ana : s.beto;
    expect((await book(one, s, loser)).error).toBeNull();
  });

  test("a slot's own maximum wins over the class's", async () => {
    const s = await makeReformer({ capacity: 5 });
    const staff = await clientAs(s.staff.email);
    await adminClient().from("period_location_class").update({ capacity: 1 }).eq("class_id", s.cls.id).eq("class_time", "18:00");
    expect((await book(staff, s, s.ana, s.later, "pay_at_studio")).error).toBeNull();
    expect((await book(staff, s, s.beto, s.later, "pay_at_studio")).error.message).toBe("class_full");
  });

  test("what covers a booking: membership, pass valid that day, or paying at the studio", async () => {
    const s = await makeReformer({ capacity: 5 });
    const staff = await clientAs(s.staff.email);
    expect((await book(staff, s, s.ana)).error.message).toBe("no_active_pass");
    expect((await book(staff, s, s.ana, s.later, "pay_at_studio")).data).toMatchObject({
      covered_by: "pay_at_studio", punch_pass_entry_id: null,
    });

    await sellPass(s, s.beto, { expires_on: iso(1) });
    expect((await book(staff, s, s.beto)).error.message).toBe("pass_expires_before_class");

    const pass = await sellPass(s, s.carla);
    await insert("student_membership", {
      tenant_id: s.tenant_id, student_id: s.carla.id, name: "Unlimited", billing_interval: "month",
      started_on: iso(-20), paid_through: iso(10),
    });
    expect((await book(staff, s, s.carla)).data.covered_by).toBe("membership");
    expect(await entriesOf(pass)).toHaveLength(0);
  });

  test("only real dates of limited classes, by this studio's staff", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    await sellPass(s, s.ana);
    expect((await book(staff, s, s.ana, at(iso(3), "19:00"))).error.message).toBe("not_scheduled");
    expect((await book(staff, s, s.ana, at(iso(-4), "18:00"))).error.message).toBe("class_over");
    expect((await book(staff, { ...s, cls: s.open }, s.ana, at(iso(), "23:58"))).error.message).toBe("class_not_limited");
    // Its entries only come from bookings.
    const punch = await staff.rpc("record_punch", { p_student_id: s.ana.id, p_class_id: s.cls.id });
    expect(punch.error.message).toBe("class_needs_booking");

    const { data: booking } = await book(staff, s, s.ana);
    const stranger = await clientAs((await makeReformer()).admin.email);
    expect((await book(stranger, s, s.beto)).error.message).toBe("student_not_found");
    expect((await stranger.rpc("cancel_booking", { p_booking_id: booking.id })).error.message).toBe("booking_not_found");
    expect((await stranger.rpc("class_dates", { p_studio_id: s.tenant_id, p_from: iso(), p_to: iso(5) })).error.message).toBe("studio_not_found");
    expect((await stranger.from("class_booking").select("id")).data).toEqual([]);
    // Not even its own staff write the tables, or call the inner functions.
    expect((await staff.from("class_booking").update({ status: "attended" }).eq("id", booking.id)).error).not.toBeNull();
    for (const fn of ["create_booking", "take_pass_entry", "attend_class", "release_session"]) {
      expect((await staff.rpc(fn, {})).error, fn).not.toBeNull();
    }
  });

  test("undoing the entry of a booking frees its spot", async () => {
    const s = await makeReformer({ capacity: 1 });
    const staff = await clientAs(s.staff.email);
    await sellPass(s, s.ana);
    const { data: booking } = await book(staff, s, s.ana);
    expect((await staff.from("punch_pass_entry").delete().eq("id", booking.punch_pass_entry_id)).error).toBeNull();
    expect((await bookingOf(booking.id)).status).toBe("cancelled");
    expect((await book(staff, s, s.beto, s.later, "pay_at_studio")).error).toBeNull();
  });

  test("cancelling a date gives everyone their class back, and it can be reopened", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const passes = [await sellPass(s, s.ana), await sellPass(s, s.beto)];
    const { data: booking } = await book(staff, s, s.ana);
    await book(staff, s, s.beto);
    const date = { p_class_id: s.cls.id, p_location_id: s.location.id, p_starts_at: s.later };
    expect((await staff.rpc("cancel_class_date", date)).data).toBe(2);
    for (const pass of passes) expect(await entriesOf(pass)).toHaveLength(0);
    expect((await book(staff, s, s.ana)).error.message).toBe("class_cancelled");
    expect((await staff.rpc("restore_class_date", { p_session_id: booking.session_id })).error).toBeNull();
    expect((await book(staff, s, s.ana)).error).toBeNull();
  });

  test("deleting a location, a student or the studio cleans up its bookings", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const pass = await sellPass(s, s.ana);
    await book(staff, s, s.ana);
    await book(staff, s, s.beto, s.later, "pay_at_studio");
    const db = adminClient();
    expect((await db.from("student").delete().eq("id", s.beto.id)).error).toBeNull();
    expect((await db.from("location").delete().eq("id", s.location.id)).error).toBeNull();
    expect(await entriesOf(pass)).toHaveLength(0);
    expect((await db.from("tenant").delete().eq("id", s.tenant_id)).error).toBeNull();
  });
});

test.describe("saving a schedule", () => {
  test("keeps unchanged slots, and won't drop a booked date without asking", async () => {
    const s = await makeReformer();
    const [admin, staff] = [await clientAs(s.admin.email), await clientAs(s.staff.email)];
    const pass = await sellPass(s, s.ana);
    const { data: booking } = await book(staff, s, s.ana);
    const rows = async () =>
      (await adminClient().from("period_location_class").select("id, class_time, capacity").eq("period_id", s.period.id).order("class_time")).data;
    const before = await rows();
    const save = (slots, extra = {}, client = admin) =>
      client.rpc("save_period_schedule", { p_period_id: s.period.id, p_slots: slots, ...extra });

    expect((await save(s.slots.map((x) => ({ ...x, capacity: 4 })))).error).toBeNull();
    expect((await rows()).map((r) => r.id)).toEqual(before.map((r) => r.id));
    expect((await rows())[0].capacity).toBe(4);

    // Moved an hour: nothing is saved.
    const moved = s.slots.map((x) => (x.class_time === "18:00" ? { ...x, class_time: "19:00" } : x));
    const { error } = await save(moved);
    expect(error.message).toBe("slots_have_bookings");
    expect(JSON.parse(error.details)).toMatchObject([{ day: iso(3), class_time: "18:00", booked: 1 }]);
    expect((await rows()).map((r) => r.id)).toEqual(before.map((r) => r.id));

    // A shorter period takes the date away as well.
    const details = { name: "Now", start_date: iso(-5), end_date: iso(1), prices: [40, 70] };
    expect((await save(s.slots, { p_details: details })).error.message).toBe("slots_have_bookings");

    expect((await save(moved, { p_release: true })).error).toBeNull();
    expect((await bookingOf(booking.id)).status).toBe("cancelled");
    expect(await entriesOf(pass)).toHaveLength(0);
    expect((await save(s.slots, {}, staff)).error.message).toBe("period_not_found");
  });

  test("a class can't be removed while someone has a spot in it", async () => {
    const s = await makeReformer();
    const admin = await clientAs(s.admin.email);
    const { data: booking } = await book(admin, s, s.ana, s.later, "pay_at_studio");
    expect((await admin.rpc("remove_class", { p_class_id: s.cls.id })).error.message).toBe("class_has_bookings");
    await admin.rpc("cancel_booking", { p_booking_id: booking.id });
    expect((await admin.rpc("remove_class", { p_class_id: s.cls.id })).data).toBe("archived");
  });

  test("automatic periods copy a slot's own maximum", async () => {
    const s = await makeReformer();
    const db = adminClient();
    await db.from("period_location_class").update({ capacity: 3 }).eq("period_id", s.period.id).eq("class_id", s.cls.id);
    await insert("settings", { tenant_id: s.tenant_id, key: "period_auto_create", value: { enabled: true, day: 1, name_format: "year_month" } });
    expect((await db.rpc("auto_create_periods")).error).toBeNull();
    const { data } = await db.from("period_location_class").select("period_id, capacity").eq("class_id", s.cls.id).neq("period_id", s.period.id);
    expect(data.map((r) => r.capacity)).toEqual([3, 3]);
  });
});

test.describe("check-in", () => {
  const checkIn = (client, studio, student, extra = {}) =>
    client.rpc("check_in_student", {
      p_student_id: student.id, p_class_id: studio.cls.id, p_location_id: studio.location.id, p_class_time: "23:59", ...extra,
    });

  test("a booking isn't charged twice", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const pass = await sellPass(s, s.ana);
    const { data: booking } = await book(staff, s, s.ana, s.soon);
    // Without a class it would take another entry.
    expect((await staff.rpc("check_in_student", { p_student_id: s.ana.id })).error.message).toBe("booked_today");
    const { data } = await checkIn(staff, s, s.ana);
    expect(data).toMatchObject({ was_booked: true, remaining: 4, covered_by: "pass" });
    expect((await bookingOf(booking.id)).status).toBe("attended");
    expect(await entriesOf(pass)).toHaveLength(1);
    expect((await checkIn(staff, s, s.ana)).error.message).toBe("already_checked_in");
    // Coming to a second, open class does use one.
    const second = await checkIn(staff, s, s.ana, { p_class_id: s.open.id, p_class_time: "23:58" });
    expect(second.data).toMatchObject({ was_booked: false, remaining: 3 });
  });

  test("without a booking: takes a free spot, or the class is full", async () => {
    const s = await makeReformer({ capacity: 1 });
    const staff = await clientAs(s.staff.email);
    const passes = [await sellPass(s, s.ana), await sellPass(s, s.beto)];
    expect((await checkIn(staff, s, s.ana)).data).toMatchObject({ was_booked: false, remaining: 4 });
    expect((await checkIn(staff, s, s.beto)).error.message).toBe("class_full");
    expect(await entriesOf(passes[1])).toHaveLength(0);
  });

  test("no-shows only after the class started, attendance only from its day", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const { data: later } = await book(staff, s, s.ana, s.later, "pay_at_studio");
    for (const p_status of ["no_show", "attended"]) {
      expect((await staff.rpc("mark_booking", { p_booking_id: later.id, p_status })).error.message).toBe("too_early");
    }
    await adminClient().from("class_session").update({ starts_at: new Date(Date.now() - 3_600_000).toISOString() }).eq("id", later.session_id);
    expect((await staff.rpc("mark_booking", { p_booking_id: later.id, p_status: "no_show" })).error).toBeNull();
    expect((await bookingOf(later.id)).status).toBe("no_show");
    expect((await staff.rpc("cancel_booking", { p_booking_id: later.id })).error.message).toBe("not_cancellable");
  });

  test("QR: someone who booked with the last class of their pass gets in", async () => {
    const s = await makeReformer();
    const staff = await clientAs(s.staff.email);
    const account = await makeUser("booking-student");
    await adminClient().from("student").update({ profile_id: account.id }).eq("id", s.ana.id);
    const student = await clientAs(account.email);
    const pass = await sellPass(s, s.ana, { total_entries: 1 });
    await book(staff, s, s.ana, s.soon);

    const { data: [{ token }], error } = await student.rpc("issue_punch_checkin", { p_studio_id: s.tenant_id });
    expect(error).toBeNull();
    const { data: found } = await staff.rpc("lookup_punch_checkin", { p_token: token });
    expect(found.pass_id).toBeNull();
    expect(found.bookings).toMatchObject([{ class_id: s.cls.id, class_time: "23:59" }]);
    const { data: done } = await staff.rpc("redeem_punch_checkin", {
      p_token: token, p_class_id: s.cls.id, p_location_id: s.location.id, p_class_time: "23:59",
    });
    expect(done).toMatchObject({ was_booked: true, remaining: 0 });
    expect(await entriesOf(pass)).toHaveLength(1);
  });
});

test.describe("on screen", () => {
  test("an admin sets the maximum", async ({ page }) => {
    const s = await makeReformer();
    await login(page, s.admin.email);
    await page.goto("/dashboard/classes/update");
    const pickType = async () => {
      await page.getByLabel("Class type").click();
      await page.getByRole("option", { name: "Pilates" }).click();
    };
    await pickType();
    await expect(page.getByText("Max. 2")).toBeVisible();
    await page.getByRole("button", { name: "Update class", exact: true }).nth(1).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Maximum students").fill("0");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("The maximum must be a whole number")).toBeVisible();
    await dialog.getByLabel("Maximum students").fill("9");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Max. 9")).toBeVisible();
    const { data } = await adminClient().from("class").select("capacity").eq("id", s.open.id).single();
    expect(data.capacity).toBe(9);
  });

  test("staff can still save the levels, without the maximum field", async ({ page }) => {
    const s = await makeReformer();
    await login(page, s.staff.email);
    await page.goto("/dashboard/classes/update");
    await page.getByLabel("Class type").click();
    await page.getByRole("option", { name: "Pilates" }).click();
    await page.getByRole("button", { name: "Add a Level" }).click();
    await expect(page.getByLabel("Maximum students")).toHaveCount(0);
    await page.getByLabel("Class Name").fill("Barre");
    await page.getByLabel("Level", { exact: false }).last().fill("1");
    await page.getByRole("button", { name: "Add Level", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Classes saved.")).toBeVisible();
    const { data } = await adminClient().from("class").select("name, capacity").eq("tenant_id", s.tenant_id).order("order");
    expect(data).toEqual([{ name: "Reformer", capacity: 2 }, { name: "Mat", capacity: null }, { name: "Barre", capacity: null }]);
  });

  test("book, remove and cancel a date from the class page", async ({ page }) => {
    const s = await makeReformer();
    await sellPass(s, s.ana);
    await login(page, s.staff.email);
    await page.goto(`/dashboard/classes/${s.cls.id}`);
    const dates = page.getByRole("region", { name: "Upcoming dates" });
    const row = dates.getByRole("button", { name: /6:00 PM/ }).first();
    await expect(row).toContainText("0 / 2");
    await row.click();

    const dialog = page.getByRole("dialog");
    const add = async (name) => {
      await dialog.getByLabel("Add a student").fill(name);
      await dialog.getByRole("button", { name: new RegExp(`${name} Booker`) }).click();
    };
    await add("Ana");
    await dialog.getByRole("button", { name: "Book the spot" }).click();
    await expect(dialog.getByText("One class was used from their pass.")).toBeVisible();
    await expect(dialog.getByText("1 of 2 spots taken")).toBeVisible();

    await add("Beto");
    await dialog.getByRole("button", { name: "Book the spot" }).click();
    await expect(dialog.getByText("They have no usable pass or membership.", { exact: false })).toBeVisible();
    await dialog.getByLabel("Covered by").click();
    await page.getByRole("option", { name: "Pays at the studio" }).click();
    await dialog.getByRole("button", { name: "Book the spot" }).click();
    await expect(dialog.getByText("This date is full.", { exact: false })).toBeVisible();
    await expect(dialog.getByLabel("Add a student")).toHaveCount(0);

    const ana = dialog.getByRole("listitem").filter({ hasText: "Ana Booker" });
    await ana.getByRole("button", { name: "Remove" }).click();
    await expect(ana.getByText("The class goes back on their pass.")).toBeVisible();
    await ana.getByRole("button", { name: "Cancel booking" }).click();
    await expect(dialog.getByText("The class is back on their pass.")).toBeVisible();

    await dialog.getByRole("button", { name: "Cancel this date" }).click();
    await expect(dialog.getByText("1 student loses their spot")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel the date" }).click();
    await expect(dialog.getByText("Nobody can book it.", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(row).toContainText("Cancelled");
  });

  test("a student's page shows booked classes apart, and cancelling returns the class", async ({ page }) => {
    const s = await makeReformer();
    await sellPass(s, s.ana);
    await book(await clientAs(s.staff.email), s, s.ana);
    await login(page, s.staff.email);
    await page.goto(`/dashboard/students/${s.ana.id}`);
    const history = page.getByRole("row", { name: /Reformer 1/ });
    await expect(history).toContainText("Booked");
    await expect(history.getByRole("button", { name: "Correct entry" })).toHaveCount(0);
    const bookings = page.getByRole("region", { name: "Bookings" });
    await bookings.getByRole("button", { name: "Cancel booking" }).click();
    await bookings.getByRole("group").getByRole("button", { name: "Cancel booking" }).click();
    await expect(bookings.getByText("Past and cancelled")).toBeVisible();
    await expect(history).toHaveCount(0);
  });

  test("check-in: a booked spot, a walk-in who pays there, and a full class", async ({ page }) => {
    const s = await makeReformer();
    await sellPass(s, s.ana, { total_entries: 1 });
    await book(await clientAs(s.staff.email), s, s.ana, s.soon);
    await login(page, s.staff.email);
    await page.goto("/dashboard/check-in");
    const find = async (name) => {
      await page.getByLabel("Find a student").fill(name);
      await page.getByRole("button", { name: new RegExp(`${name} Booker`) }).click();
      return page.getByRole("region", { name: `${name} Booker` });
    };
    const ana = await find("Ana");
    // Her pass has nothing left: its last class is this booking.
    await expect(ana).toContainText("Booked today");
    await ana.getByRole("button", { name: "Check in to Pilates Reformer 1" }).click();
    await expect(page.getByText("Their spot was already booked, so nothing else was used.")).toBeVisible();

    await page.getByLabel("Class", { exact: true }).click();
    await page.getByRole("option", { name: "11:59 PM · Pilates Reformer 1 · 1 / 2" }).click();
    const beto = await find("Beto");
    await beto.getByRole("button", { name: "Take a spot, pays at the studio" }).click();
    await expect(page.getByText("They pay at the studio.")).toBeVisible();
    const carla = await find("Carla");
    await expect(carla).toContainText("Pilates Reformer 1 is full: 2 of 2.");
    await expect(carla.getByRole("button", { name: /Take a spot/ })).toHaveCount(0);
  });

  test("a period payment can't include a limited class; a single class can", async ({ page }) => {
    const s = await makeReformer();
    await login(page, s.staff.email);
    await page.goto(`/dashboard/payments/${s.beto.id}`);
    const picker = page.getByRole("button", { name: "Select Classes" });
    await picker.click();
    await expect(page.getByRole("option", { name: "Pilates Mat 1" })).toBeVisible();
    await expect(page.getByRole("option", { name: "Pilates Reformer 1" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByLabel("Is Drop-In Student").click();
    await picker.click();
    await page.getByRole("option", { name: "Pilates Reformer 1" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Submit Payment" }).click();
    await expect(page).not.toHaveURL(/\/payments\//);
    const { data } = await adminClient().from("payment").select("classes, is_dropout").eq("student_id", s.beto.id);
    expect(data).toEqual([{ classes: [s.cls.id], is_dropout: true }]);
  });

  test("removing a booked slot from a period asks first", async ({ page }) => {
    const s = await makeReformer();
    const { data: booking } = await book(await clientAs(s.staff.email), s, s.ana, s.later, "pay_at_studio");
    await login(page, s.admin.email);
    await page.goto(`/dashboard/periods/${s.period.id}`);
    const times = page.getByLabel("Time", { exact: true });
    await expect(times).toHaveCount(3);
    const values = await times.evaluateAll((inputs) => inputs.map((i) => i.value));
    await page.getByRole("button", { name: "Remove class from schedule" }).nth(values.indexOf("18:00")).click();
    await page.getByRole("button", { name: "Update Period" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("6:00 PM: 1 student");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await bookingOf(booking.id)).status).toBe("booked");
    await page.getByRole("button", { name: "Update Period" }).click();
    await dialog.getByRole("button", { name: "Save and cancel bookings" }).click();
    await expect(page).toHaveURL(/\/dashboard\/periods(\?|$)/);
    expect((await bookingOf(booking.id)).status).toBe("cancelled");
  });

  test("settings keep the booking rules", async ({ page }) => {
    const s = await makeReformer();
    await login(page, s.admin.email);
    await page.goto("/dashboard/settings");
    const hours = page.getByLabel("Hours before class to cancel for free");
    await expect(hours).toHaveValue("12");
    await hours.fill("24");
    await page.getByRole("button", { name: "Save Settings" }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    const { data } = await adminClient().from("settings").select("value").eq("tenant_id", s.tenant_id).eq("key", "booking_rules").single();
    expect(data.value).toEqual({ cancel_hours: 24, days_ahead: 30 });
  });
});
