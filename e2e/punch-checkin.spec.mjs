import { test, expect } from "@playwright/test";
import { authFile } from "./fixtures.mjs";
import { adminClient, clientAs, makeStudent, makeStudio, makeUser } from "./helpers.mjs";

// Punch pass QR check-in (migration 026): the student's app issues a
// short-lived code, staff scan it (lookup) and confirm (redeem).
async function setup({ withPass = true } = {}) {
  const studio = await makeStudio("Check-in Studio");
  const studentUser = await makeUser("checkin-student");
  const staffUser = await makeUser("checkin-staff");
  await adminClient().from("user_tenant").insert({ user_id: staffUser.id, tenant_id: studio, role: "staff" });
  const studentId = await makeStudent(studio, studentUser.email, "Quinn");
  if (withPass) {
    await adminClient().from("punch_pass").insert({
      tenant_id: studio, student_id: studentId, name: "5-class pass", total_entries: 5, price: 75,
    });
  }
  const student = await clientAs(studentUser.email);
  await student.rpc("link_student_account");
  const staff = await clientAs(staffUser.email);
  return { studio, studentId, student, staff };
}

const issue = async (client, studio) => {
  const { data, error } = await client.rpc("issue_punch_checkin", { p_studio_id: studio });
  if (error) throw error;
  return data[0].token;
};

test.describe("punch pass QR check-in", () => {
  test("scan, confirm, and the student sees the new balance", async () => {
    const { studio, student, staff } = await setup();
    const token = await issue(student, studio);

    let { data: status } = await student.rpc("punch_checkin_status", { p_token: token });
    expect(status.status).toBe("pending");

    const { data: found, error: lookupError } = await staff.rpc("lookup_punch_checkin", { p_token: token });
    expect(lookupError).toBeNull();
    expect(found).toMatchObject({ student_name: "Quinn Student", pass_name: "5-class pass", remaining: 5 });

    ({ data: status } = await student.rpc("punch_checkin_status", { p_token: token }));
    expect(status.status).toBe("scanned");

    const { data: done, error } = await staff.rpc("redeem_punch_checkin", { p_token: token });
    expect(error).toBeNull();
    expect(done).toMatchObject({ student_name: "Quinn Student", remaining: 4 });

    ({ data: status } = await student.rpc("punch_checkin_status", { p_token: token }));
    expect(status).toMatchObject({ status: "used", remaining: 4, pass_name: "5-class pass" });

    const { error: again } = await staff.rpc("redeem_punch_checkin", { p_token: token });
    expect(again.message).toBe("code_used");
  });

  test("an expired code is refused", async () => {
    const { studio, student, staff } = await setup();
    const token = await issue(student, studio);
    await adminClient().from("punch_checkin").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("token", token);
    const { error } = await staff.rpc("lookup_punch_checkin", { p_token: token });
    expect(error.message).toBe("code_expired");
  });

  test("a new code replaces the previous one", async () => {
    const { studio, student, staff } = await setup();
    const first = await issue(student, studio);
    await issue(student, studio);
    const { error } = await staff.rpc("lookup_punch_checkin", { p_token: first });
    expect(error.message).toBe("invalid_code");
  });

  test("staff of another studio, or the student, can't use the code", async () => {
    const { studio, student } = await setup();
    const token = await issue(student, studio);
    const other = await setup();
    for (const client of [other.staff, student]) {
      const { error } = await client.rpc("redeem_punch_checkin", { p_token: token });
      expect(error.message).toBe("invalid_code");
    }
  });

  test("no code without a usable pass or a linked record", async () => {
    const { studio, student } = await setup({ withPass: false });
    const { error } = await student.rpc("issue_punch_checkin", { p_studio_id: studio });
    expect(error.message).toBe("no_active_pass");

    const stranger = await clientAs((await makeUser("checkin-stranger")).email);
    const { error: notStudent } = await stranger.rpc("issue_punch_checkin", { p_studio_id: studio });
    expect(notStudent.message).toBe("not_a_student");
  });

  test("codes aren't readable from the API", async () => {
    const { studio, student, staff } = await setup();
    await issue(student, studio);
    for (const client of [student, staff]) {
      const { data } = await client.from("punch_checkin").select("*");
      expect(data ?? []).toEqual([]);
    }
  });
});

test.describe("check-in page", () => {
  test.use({ storageState: authFile("proStaff") });

  test("staff can open it from the sidebar", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Check-in" }).first().click();
    await expect(page).toHaveURL(/\/dashboard\/check-in/);
    await expect(page.getByRole("heading", { name: "Check-in" })).toBeVisible();
    await expect(page.getByText("Class", { exact: true })).toBeVisible();
  });
});

