import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD, USERS } from "./fixtures.mjs";
import { clientAs, uniqueEmail } from "./helpers.mjs";

// Mobile-app student accounts (migration 023): link_student_account()
// labels and links a login, and nobody can relabel or relink by hand.
// Each test makes its own studio and users with the service role.
const admin = () =>
  createClient("http://127.0.0.1:54321", process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function makeUser(prefix) {
  const email = uniqueEmail(prefix);
  const { data, error } = await admin().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  return { id: data.user.id, email };
}

async function makeStudio(name) {
  const { data, error } = await admin().from("tenant").insert({ name, plan: "studio" }).select("id").single();
  if (error) throw error;
  return data.id;
}

async function makeStudent(tenantId, email, first_name = "Sam") {
  const { data, error } = await admin()
    .from("student")
    .insert({ tenant_id: tenantId, first_name, last_name: "Student", email })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

const roleOf = async (userId) =>
  (await admin().from("profiles").select("role").eq("id", userId).single()).data.role;

test.describe("student accounts", () => {
  test("first sign-in links the studio's records and labels the account student", async () => {
    const user = await makeUser("student");
    const studioA = await makeStudio("Student Studio A");
    const studioB = await makeStudio("Student Studio B");
    const recordA = await makeStudent(studioA, user.email.toUpperCase());
    const recordB = await makeStudent(studioB, ` ${user.email} `);
    await makeStudent(studioA, "someone-else@akamove.test", "Other");

    const client = await clientAs(user.email);
    const { data, error } = await client.rpc("link_student_account");
    expect(error).toBeNull();
    expect(data.map((r) => r.student_id).sort()).toEqual([recordA, recordB].sort());
    expect(await roleOf(user.id)).toBe("student");

    // Reads only its own rows, nothing else of either studio.
    const { data: visible } = await client.from("student").select("id");
    expect(visible.map((r) => r.id).sort()).toEqual([recordA, recordB].sort());

    // Calling again is a no-op.
    const { data: again } = await client.rpc("link_student_account");
    expect(again).toHaveLength(2);
  });

  test("no matching record: still a student, with no studios", async () => {
    const user = await makeUser("nostudio-student");
    const client = await clientAs(user.email);
    const { data } = await client.rpc("link_student_account");
    expect(data).toEqual([]);
    expect(await roleOf(user.id)).toBe("student");
  });

  test("a record already linked to another login stays with it", async () => {
    const first = await makeUser("first-owner");
    const second = await makeUser("second-owner");
    const studio = await makeStudio("Linked Studio");
    const record = await makeStudent(studio, first.email);
    await (await clientAs(first.email)).rpc("link_student_account");

    // Staff change the record's email to the second login's address.
    await admin().from("student").update({ email: second.email }).eq("id", record);
    const { data } = await (await clientAs(second.email)).rpc("link_student_account");
    expect(data).toEqual([]);
  });

  test("staff keep their role when they open the app", async () => {
    const client = await clientAs(USERS.proStaff.email);
    const { data: { user } } = await client.auth.getUser();
    const before = await roleOf(user.id);
    const { error } = await client.rpc("link_student_account");
    expect(error).toBeNull();
    expect(await roleOf(user.id)).toBe(before);
    expect(before).not.toBe("student");
  });

  test("staff can also be a student, at another studio or their own", async () => {
    const staff = await makeUser("staff-student");
    const ownStudio = await makeStudio("Staff Own Studio");
    const otherStudio = await makeStudio("Staff Class Studio");
    await admin().from("user_tenant").insert({ user_id: staff.id, tenant_id: ownStudio, role: "staff" });
    const ownRecord = await makeStudent(ownStudio, staff.email);
    const otherRecord = await makeStudent(otherStudio, staff.email);

    const client = await clientAs(staff.email);
    const { data } = await client.rpc("link_student_account");
    expect(data.map((r) => r.student_id).sort()).toEqual([ownRecord, otherRecord].sort());
    expect(await roleOf(staff.id)).not.toBe("student");

    // The link is a real relationship: the record embeds its profile.
    const { data: linked } = await admin()
      .from("student")
      .select("id, profile:profile_id(id, email)")
      .eq("id", otherRecord)
      .single();
    expect(linked.profile).toEqual({ id: staff.id, email: staff.email });
  });

  test("users can't change their own role", async () => {
    const user = await makeUser("relabel");
    const client = await clientAs(user.email);
    await client.rpc("link_student_account");
    const { error } = await client.from("profiles").update({ role: "admin" }).eq("id", user.id);
    expect(error).not.toBeNull();
    expect(await roleOf(user.id)).toBe("student");
  });

  test("staff can't point a student record at a login", async () => {
    const user = await makeUser("hijack");
    const pro = await clientAs(USERS.proAdmin.email);
    const { data: [student] } = await pro.from("student").select("id").limit(1);
    const { error } = await pro.from("student").update({ profile_id: user.id }).eq("id", student.id);
    expect(error).not.toBeNull();
  });

  test("a student later invited as staff gets dashboard access", async () => {
    const user = await makeUser("student-to-staff");
    const client = await clientAs(user.email);
    await client.rpc("link_student_account");
    expect(await roleOf(user.id)).toBe("student");

    const studio = await makeStudio("Invite Studio");
    await admin().from("tenant_invite").insert({ tenant_id: studio, email: user.email, role: "staff" });
    const { data } = await client.rpc("accept_pending_invites");
    expect(data.map((t) => t.id)).toEqual([studio]);
    expect(await roleOf(user.id)).not.toBe("student");
  });
});
